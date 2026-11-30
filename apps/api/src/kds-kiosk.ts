import { randomBytes, randomUUID } from 'node:crypto';
import type { Express, Request, Response, NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Db } from './db.js';
import { transaction, notify } from './db.js';
import { requireBranch, manager, type Auth } from './auth.js';
import { AppError } from './errors.js';
import { canonical, digest } from './security.js';
import { addTicket, ensureStations, gstIncludedCents, validateRoute } from './kitchen-core.js';

const uuid = z.uuid();
const authOf = (req: Request) => req.auth as Auth;
const kioskToken = (req:Request) => req.get('X-Kiosk-Token') || '';

async function authenticatedKiosk(pool:Db, req:Request) {
  const raw = kioskToken(req);
  if (!raw || raw.length > 160 || !/^[A-Za-z0-9_-]{40,160}$/.test(raw))
    throw new AppError(401,'KIOSK_NOT_PAIRED','Kiosk device must be paired by a manager.');
  const result = await pool.query(
    `SELECT d.*,b.name AS branch_name,t.currency FROM kiosk_devices d
     JOIN branches b ON b.id=d.branch_id JOIN tenants t ON t.id=d.tenant_id
     WHERE d.token_sha256=$1 AND d.active=true AND d.expires_at>now()`, [digest(raw)]);
  if (!result.rowCount) throw new AppError(401,'KIOSK_TOKEN_EXPIRED','This kiosk is not active. Ask the manager to pair it again.');
  const device = result.rows[0];
  if (device.currency !== 'AUD') throw new AppError(409,'CURRENCY','This POS AU kiosk pilot accepts AUD branches only.');
  return device;
}

const kioskOrderSchema = z.object({
  clientRequestId: uuid,
  serviceType: z.enum(['dine_in','takeaway']),
  customerName: z.string().trim().max(80).default(''),
  note: z.string().trim().max(300).default(''),
  pickupAt: z.iso.datetime({ offset:true }).nullable().default(null),
  items: z.array(z.object({productId:uuid,quantity:z.number().int().min(1).max(20)}).strict()).min(1).max(30),
}).strict();

/** Public kiosk endpoints; valid, expiring, revocable DEVICE token only. No staff privileges. */
export function mountKioskRoutes(app:Express, pool:Db) {
  const limiter = rateLimit({windowMs:10*60_000, limit:60, standardHeaders:'draft-8', legacyHeaders:false});
  const checkoutLimiter = rateLimit({windowMs:10*60_000, limit:12, standardHeaders:'draft-8', legacyHeaders:false});
  app.get('/api/kiosk/menu', limiter, async (req,res) => {
    const d=await authenticatedKiosk(pool,req);
    const products=await pool.query(
      `SELECT id,name,sku,category,price,emoji,active,tax_policy,tax_bps
       FROM products WHERE tenant_id=$1 AND active=true AND NOT EXISTS
       (SELECT 1 FROM branch_item_unavailable a WHERE a.branch_id=$2 AND a.product_id=products.id AND a.unavailable=true)
       ORDER BY category,name LIMIT 1000`,[d.tenant_id,d.branch_id]);
    res.json({deviceId:d.id, branchId:d.branch_id,branchName:d.branch_name,deviceName:d.name,currency:'AUD',
      paymentMode:'pay_at_counter_only', products:products.rows.map(p=>({
        id:p.id,name:p.name,sku:p.sku,category:p.category,price:Number(p.price),emoji:p.emoji,
        taxPolicy:p.tax_policy,taxBps:p.tax_bps}))});
  });
  app.get('/api/kiosk/orders/:id', limiter, async (req,res) => {
    const d=await authenticatedKiosk(pool,req);
    const id=uuid.parse(req.params.id);
    const row=await pool.query(`SELECT id,order_no,payment_status,total_cents,created_at,service_type
      FROM kiosk_orders WHERE id=$1 AND device_id=$2`,[id,d.id]);
    if (!row.rowCount) throw new AppError(404,'NOT_FOUND','Order not found for this kiosk.');
    res.json(row.rows[0]);
  });
  app.post('/api/kiosk/orders', checkoutLimiter, async (req,res) => {
    const d=await authenticatedKiosk(pool,req);
    const body=kioskOrderSchema.parse(req.body);
    const normalized = [...body.items].sort((a,b)=>a.productId.localeCompare(b.productId));
    const hash=digest(canonical({deviceId:d.id,serviceType:body.serviceType,customerName:body.customerName,note:body.note,pickupAt:body.pickupAt,items:normalized}));
    if(body.pickupAt){
      const ts=new Date(body.pickupAt).getTime();
      if(ts < Date.now()+15*60_000 || ts>Date.now()+48*60*60_000)
        throw new AppError(422,'PICKUP_TIME','Pickup time must be between 15 minutes and 48 hours from now.');
    }
    const created=await transaction(pool,async tx=>{
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[d.id+body.clientRequestId]);
      const prior=await tx.query('SELECT * FROM kiosk_orders WHERE device_id=$1 AND client_request_id=$2',[d.id,body.clientRequestId]);
      if(prior.rowCount){
        if(prior.rows[0].payload_hash!==hash) throw new AppError(409,'IDEMPOTENCY_CONFLICT','Request ID was reused for different items.');
        return {row:prior.rows[0],duplicate:true};
      }
      const unique=[...new Set(body.items.map(i=>i.productId))];
      const products=await tx.query(
        `SELECT id,name,price,active,tax_policy,tax_bps FROM products WHERE tenant_id=$1 AND id=ANY($2::uuid[]) FOR SHARE`,
        [d.tenant_id,unique]);
      const byId=new Map(products.rows.map(p=>[p.id,p]));
      const soldOut=await tx.query('SELECT product_id FROM branch_item_unavailable WHERE branch_id=$1 AND product_id=ANY($2::uuid[]) AND unavailable=true',[d.branch_id,unique]);
      if(soldOut.rowCount) throw new AppError(409,'SOLD_OUT','A menu item is sold out. Please refresh the menu.');
      let total=0, gst=0;
      const lines=body.items.map(item=>{
        const p=byId.get(item.productId);
        if(!p || !p.active) throw new AppError(409,'UNAVAILABLE','A menu item is no longer available. Refresh the menu.');
        const unit=Number(p.price);
        if(!Number.isSafeInteger(unit) || unit<0) throw new AppError(409,'INVALID_PRICE','Invalid menu price.');
        const amount=unit*item.quantity;
        const bps=p.tax_policy==='gst_free'?0:p.tax_policy==='custom'?Number(p.tax_bps):1000;
        const included=gstIncludedCents(amount,bps);
        total+=amount;gst+=included;
        return {productId:item.productId,name:p.name,quantity:item.quantity,price:unit,amount,included};
      });
      if(!Number.isSafeInteger(total)||total>5_000_000) throw new AppError(422,'TOTAL_LIMIT','Total exceeds the kiosk pilot limit.');
      const number=await tx.query("SELECT nextval('kiosk_order_numbers') AS seq");
      const orderId=randomUUID(), orderNo='K'+String(number.rows[0].seq).padStart(7,'0');
      const saved=await tx.query(`INSERT INTO kiosk_orders
        (id,tenant_id,branch_id,device_id,client_request_id,payload_hash,order_no,customer_name,service_type,note,total_cents,gst_included_cents,pickup_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [orderId,d.tenant_id,d.branch_id,d.id,body.clientRequestId,hash,orderNo,body.customerName,body.serviceType,body.note,total,gst,body.pickupAt]);
      for(const l of lines) await tx.query(`INSERT INTO kiosk_order_lines
        (id,kiosk_order_id,product_id,name,quantity,unit_price_cents,line_total_cents,tax_included_cents)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [randomUUID(),orderId,l.productId,l.name,l.quantity,l.price,l.amount,l.included]);
      await notify(tx,d.tenant_id,d.branch_id,'kiosk.order.created');
      return {row:saved.rows[0],duplicate:false};
    });
    res.status(created.duplicate?200:201).json({id:created.row.id,orderNo:created.row.order_no,
      totalCents:Number(created.row.total_cents),gstIncludedCents:Number(created.row.gst_included_cents),
      paymentStatus:created.row.payment_status,paid:created.row.payment_status==='paid',duplicate:created.duplicate,
      instruction:'Present your order number to the cashier and pay there. No online card charge has occurred.'});
  });
}

/** Staff routes: session cookie, branch membership, manager actions and audit trail. */
export function mountKdsStaffRoutes(app:Express,pool:Db) {
  app.get('/api/ops/stations',async(req,res)=>{
    const auth=authOf(req),branchId=uuid.parse(req.query.branchId);
    await requireBranch(pool,auth,branchId);
    await ensureStations(pool,auth.user.tenantId,branchId);
    const rows=await pool.query('SELECT id,slug,name,active FROM kds_stations WHERE tenant_id=$1 AND branch_id=$2 ORDER BY slug',
      [auth.user.tenantId,branchId]);
    res.json({stations:rows.rows});
  });
  app.post('/api/ops/stations',manager,async(req,res)=>{
    const auth=authOf(req);
    const body=z.object({branchId:uuid,slug:z.string().regex(/^[a-z0-9_-]{1,32}$/),name:z.string().trim().min(1).max(100)}).strict().parse(req.body);
    await requireBranch(pool,auth,body.branchId);
    const id=randomUUID();
    const rows=await pool.query(`INSERT INTO kds_stations(id,tenant_id,branch_id,slug,name) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(tenant_id,branch_id,slug) DO UPDATE SET name=EXCLUDED.name RETURNING id,name,slug`,
      [id,auth.user.tenantId,body.branchId,body.slug,body.name]);
    res.status(201).json(rows.rows[0]);
  });
  app.put('/api/ops/routes/:productId',manager,async(req,res)=>{
    const auth=authOf(req),productId=uuid.parse(req.params.productId);
    const body=z.object({branchId:uuid,phases:z.array(z.array(uuid))}).strict().parse(req.body);
    await requireBranch(pool,auth,body.branchId);
    const rows=await pool.query('SELECT id FROM kds_stations WHERE branch_id=$1 AND tenant_id=$2 AND active=true',
      [body.branchId,auth.user.tenantId]);
    const phases=validateRoute(body.phases,new Set(rows.rows.map(r=>r.id)));
    const p=await pool.query('SELECT id FROM products WHERE id=$1 AND tenant_id=$2',[productId,auth.user.tenantId]);
    if(!p.rowCount) throw new AppError(404,'PRODUCT_NOT_FOUND','Product not found.');
    await pool.query(`INSERT INTO kds_product_routes(branch_id,tenant_id,product_id,phases) VALUES($1,$2,$3,$4)
      ON CONFLICT(branch_id,product_id) DO UPDATE SET phases=excluded.phases,updated_at=now()`,
      [body.branchId,auth.user.tenantId,productId,JSON.stringify(phases)]);
    res.json({productId,phases});
  });
  app.get('/api/ops/routes',async(req,res)=>{
    const auth=authOf(req),branchId=uuid.parse(req.query.branchId);
    await requireBranch(pool,auth,branchId);
    const rows=await pool.query('SELECT product_id,phases FROM kds_product_routes WHERE branch_id=$1 AND tenant_id=$2',
      [branchId,auth.user.tenantId]);
    res.json({routes:rows.rows});
  });
  app.get('/api/kds/tasks',async(req,res)=>{
    const auth=authOf(req),branchId=uuid.parse(req.query.branchId),stationId=uuid.parse(req.query.stationId);
    await requireBranch(pool,auth,branchId);
    const station=await pool.query('SELECT 1 FROM kds_stations WHERE id=$1 AND branch_id=$2 AND active=true',[stationId,branchId]);
    if(!station.rowCount) throw new AppError(404,'STATION_NOT_FOUND','Unknown kitchen station.');
    const rows=await pool.query(`SELECT task.id,task.status,task.version,task.phase,task.done_at,task.started_at,
       task.station_id,t.id AS ticket_id,t.source,t.display_no,t.service_type,t.created_at,t.scheduled_for,
       i.id AS item_id,i.product_id,i.name,i.quantity,i.notes,i.modifiers,
       NOT EXISTS(SELECT 1 FROM kds_tasks prev WHERE prev.item_id=i.id AND prev.phase<task.phase AND prev.status <> 'done') AS unlocked
       FROM kds_tasks task JOIN kds_ticket_items i ON i.id=task.item_id
       JOIN kds_tickets t ON t.id=i.ticket_id
       WHERE t.tenant_id=$1 AND t.branch_id=$2 AND task.station_id=$3
       AND t.cancelled_at IS NULL AND t.created_at > now() - interval '3 days'
       ORDER BY t.created_at ASC,task.created_at ASC LIMIT 300`,
      [auth.user.tenantId,branchId,stationId]);
    res.json({tasks:rows.rows});
  });
  app.post('/api/kds/tasks/:id',async(req,res)=>{
    const auth=authOf(req),taskId=uuid.parse(req.params.id);
    const body=z.object({action:z.enum(['start','done','undo']),expectedVersion:z.number().int().positive()}).strict().parse(req.body);
    const result=await transaction(pool,async tx=>{
      const task=await tx.query(`SELECT a.*,t.branch_id,t.tenant_id
        FROM kds_tasks a JOIN kds_ticket_items i ON i.id=a.item_id JOIN kds_tickets t ON t.id=i.ticket_id
        WHERE a.id=$1 FOR UPDATE OF a`,[taskId]);
      const row=task.rows[0];
      if(!row || row.tenant_id!==auth.user.tenantId) throw new AppError(404,'NOT_FOUND','Task not found.');
      await requireBranch(tx,auth,row.branch_id);
      // Serialize all tasks belonging to the same item across parallel stations.
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[row.item_id]);
      if(row.version!==body.expectedVersion) throw new AppError(409,'VERSION_CONFLICT','Task was updated by another station.');
      if(body.action==='undo'){
        if(row.status!=='done'||!row.done_at||Date.now()-new Date(row.done_at).getTime()>5000)
          throw new AppError(409,'UNDO_EXPIRED','Undo is available within 5 seconds of completion.');
        const next=await tx.query(`SELECT 1 FROM kds_tasks WHERE item_id=$1 AND phase>$2 AND status<>'pending' LIMIT 1`,[row.item_id,row.phase]);
        if(next.rowCount) throw new AppError(409,'NEXT_STAGE_STARTED','Cannot undo after a later station has started.');
      }else{
        if(row.status==='done') throw new AppError(409,'ALREADY_DONE','Task is already finished.');
        const before=await tx.query(`SELECT 1 FROM kds_tasks WHERE item_id=$1 AND phase<$2 AND status<>'done' LIMIT 1`,[row.item_id,row.phase]);
        if(before.rowCount) throw new AppError(409,'PREVIOUS_STAGE','Waiting for preceding stations.');
        if(body.action==='start'&&row.status!=='pending') throw new AppError(409,'ALREADY_STARTED','Task already started.');
      }
      const state=body.action==='undo'?'pending':body.action==='start'?'preparing':'done';
      const changed=await tx.query(`UPDATE kds_tasks SET status=$2,version=version+1,
        started_at=CASE WHEN $2='preparing' THEN now() WHEN $2='pending' THEN NULL ELSE started_at END,
        done_at=CASE WHEN $2='done' THEN now() ELSE NULL END WHERE id=$1 RETURNING id,status,version`,[taskId,state]);
      await tx.query('INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
        [auth.user.tenantId,auth.user.id,'kds.task.'+body.action,taskId,JSON.stringify({from:row.status,to:state})]);
      await notify(tx,auth.user.tenantId,row.branch_id,'kds.task.changed');
      return changed.rows[0];
    });
    res.json(result);
  });
  app.post('/api/ops/kiosk-devices',manager,async(req,res)=>{
    const auth=authOf(req);
    const body=z.object({branchId:uuid,name:z.string().trim().min(1).max(100)}).strict().parse(req.body);
    await requireBranch(pool,auth,body.branchId);
    const raw=randomBytes(40).toString('base64url'),id=randomUUID();
    await pool.query(`INSERT INTO kiosk_devices(id,tenant_id,branch_id,name,token_sha256,expires_at)
      VALUES($1,$2,$3,$4,$5,now()+interval '30 days')`,
      [id,auth.user.tenantId,body.branchId,body.name,digest(raw)]);
    res.status(201).json({id,deviceToken:raw,expiresInDays:30,branchId:body.branchId});
  });
  app.get('/api/ops/availability',async(req,res)=>{
    const auth=authOf(req),branchId=uuid.parse(req.query.branchId);
    await requireBranch(pool,auth,branchId);
    const rows=await pool.query(`SELECT p.id,p.name,p.category,COALESCE(a.unavailable,false) AS unavailable
      FROM products p LEFT JOIN branch_item_unavailable a ON a.product_id=p.id AND a.branch_id=$1
      WHERE p.tenant_id=$2 AND p.active=true ORDER BY p.category,p.name`,[branchId,auth.user.tenantId]);
    res.json({products:rows.rows});
  });
  app.put('/api/ops/availability/:productId',manager,async(req,res)=>{
    const auth=authOf(req),productId=uuid.parse(req.params.productId);
    const body=z.object({branchId:uuid,unavailable:z.boolean()}).strict().parse(req.body);
    await requireBranch(pool,auth,body.branchId);
    const prod=await pool.query('SELECT 1 FROM products WHERE id=$1 AND tenant_id=$2',[productId,auth.user.tenantId]);
    if(!prod.rowCount) throw new AppError(404,'NOT_FOUND','Product not found.');
    await pool.query(`INSERT INTO branch_item_unavailable(tenant_id,branch_id,product_id,unavailable)
      VALUES($1,$2,$3,$4) ON CONFLICT(branch_id,product_id) DO UPDATE SET unavailable=EXCLUDED.unavailable,updated_at=now()`,
      [auth.user.tenantId,body.branchId,productId,body.unavailable]);
    res.json({productId,unavailable:body.unavailable});
  });
  app.get('/api/ops/kiosk-devices',manager,async(req,res)=>{
    const auth=authOf(req),branchId=uuid.parse(req.query.branchId);
    await requireBranch(pool,auth,branchId);
    const rows=await pool.query('SELECT id,name,active,expires_at,created_at FROM kiosk_devices WHERE branch_id=$1 AND tenant_id=$2 ORDER BY created_at DESC',
      [branchId,auth.user.tenantId]);
    res.json({devices:rows.rows});
  });
  app.post('/api/ops/kiosk-devices/:id/revoke',manager,async(req,res)=>{
    const auth=authOf(req),id=uuid.parse(req.params.id);
    const changed=await pool.query(`UPDATE kiosk_devices d SET active=false WHERE id=$1 AND tenant_id=$2 AND
      EXISTS (SELECT 1 FROM memberships m WHERE m.branch_id=d.branch_id AND m.user_id=$3) RETURNING id`,
      [id,auth.user.tenantId,auth.user.id]);
    if(!changed.rowCount) throw new AppError(404,'NOT_FOUND','Kiosk device not found.');
    res.json({id,revoked:true});
  });
  app.get('/api/ops/kiosk-orders',async(req,res)=>{
    const auth=authOf(req),branchId=uuid.parse(req.query.branchId);
    await requireBranch(pool,auth,branchId);
    const r=await pool.query(`SELECT id,order_no,customer_name,service_type,total_cents,gst_included_cents,payment_status,created_at
      FROM kiosk_orders WHERE tenant_id=$1 AND branch_id=$2 ORDER BY created_at DESC LIMIT 100`,
      [auth.user.tenantId,branchId]);
    res.json({orders:r.rows,cashEnabled:process.env.ENABLE_KIOSK_PILOT_CASH==='true'});
  });
  // CASH ONLY: cashier must actually receive money before pressing the action. No mock payment provider.
  app.post('/api/ops/kiosk-orders/:id/record-cash',async(req,res)=>{
    const auth=authOf(req),id=uuid.parse(req.params.id);
    z.object({confirmCashReceived:z.literal(true)}).strict().parse(req.body);
    if(process.env.ENABLE_KIOSK_PILOT_CASH!=='true') throw new AppError(403,'PILOT_CASH_DISABLED','Pilot cash settlement is disabled. Do not use before financial integration and reconciliation.');
    const paid=await transaction(pool,async tx=>{
      const result=await tx.query('SELECT * FROM kiosk_orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[id,auth.user.tenantId]);
      const order=result.rows[0];
      if(!order) throw new AppError(404,'NOT_FOUND','Kiosk order not found.');
      await requireBranch(tx,auth,order.branch_id);
      if(order.payment_status==='paid') return {alreadyPaid:true,orderNo:order.order_no};
      if(order.payment_status!=='unpaid') throw new AppError(409,'PAYMENT_STATE','Order cannot be settled.');
      const lines=await tx.query('SELECT * FROM kiosk_order_lines WHERE kiosk_order_id=$1',[id]);
      await tx.query("UPDATE kiosk_orders SET payment_status='paid',payment_method='cash',paid_at=now() WHERE id=$1",[id]);
      await addTicket(tx,{tenantId:auth.user.tenantId,branchId:order.branch_id,source:'kiosk',sourceId:id,
        displayNo:order.order_no,serviceType:order.service_type,
        scheduledFor:order.pickup_at?new Date(new Date(order.pickup_at).getTime()-30*60_000).toISOString():null,
        items:lines.rows.map(l=>({productId:l.product_id,name:l.name,quantity:l.quantity,modifiers:l.modifiers,notes:l.notes}))});
      await tx.query('INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
        [auth.user.tenantId,auth.user.id,'kiosk.cash.received',id,JSON.stringify({totalCents:Number(order.total_cents)})]);
      await notify(tx,auth.user.tenantId,order.branch_id,'kiosk.order.paid');
      return {alreadyPaid:false,orderNo:order.order_no};
    });
    res.json(paid);
  });
  app.post('/api/ops/kds/backfill',manager,async(req,res)=>{
    const auth=authOf(req),body=z.object({branchId:uuid,limit:z.number().int().min(1).max(100).default(30)}).strict().parse(req.body);
    await requireBranch(pool,auth,body.branchId);
    const result=await transaction(pool,async tx=>{
      const orders=await tx.query(`SELECT o.id,o.receipt_no,o.service_type,o.branch_id FROM orders o
        WHERE o.branch_id=$1 AND o.tenant_id=$2 AND o.status='paid' AND
        NOT EXISTS(SELECT 1 FROM kds_tickets t WHERE t.source='pos' AND t.source_id=o.id)
        ORDER BY o.received_at DESC LIMIT $3 FOR UPDATE OF o SKIP LOCKED`,
        [body.branchId,auth.user.tenantId,body.limit]);
      let count=0;
      for(const order of orders.rows){
        const items=await tx.query('SELECT product_id,name,quantity FROM order_items WHERE order_id=$1',[order.id]);
        if(await addTicket(tx,{tenantId:auth.user.tenantId,branchId:body.branchId,source:'pos',sourceId:order.id,
          displayNo:order.receipt_no,serviceType:order.service_type,
          items:items.rows.map(x=>({productId:x.product_id,name:x.name,quantity:x.quantity}))}))count++;
      }
      if(count) await notify(tx,auth.user.tenantId,body.branchId,'kds.backfill');
      return {created:count};
    });
    res.json(result);
  });
}
