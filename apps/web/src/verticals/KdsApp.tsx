import {useCallback,useEffect,useMemo,useState,type FormEvent} from 'react';
import {api,post,ApiError} from '../lib/api';
import './verticals.css';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useI18n } from '../i18n/react';
import { intlLocale } from '../i18n/locale-catalog';

type Branch={id:string;name:string;code:string};
type User={id:string;name:string;email:string;role:'admin'|'manager'|'cashier'};
type Station={id:string;slug:string;name:string;active:boolean};
type Task={id:string;ticket_id:string;item_id:string;station_id:string;phase:number;status:'pending'|'preparing'|'done';version:number;done_at:string|null;started_at:string|null;
  display_no:string;service_type:string;source:'pos'|'kiosk';created_at:string;scheduled_for:string|null;unlocked:boolean;
  name:string;quantity:number;notes:string;modifiers:string[]};
type KioskOrder={id:string;order_no:string;customer_name:string;service_type:string;payment_status:'unpaid'|'paid'|'cancelled';total_cents:number;created_at:string};
type Product={id:string;name:string;category:string;unavailable:boolean};
const age=(date:string)=>Math.max(0,Math.floor((Date.now()-new Date(date).getTime())/60000));

export default function KdsApp(){
 const { locale, t, money: formatMoney } = useI18n();
 const money = (cents:number) => formatMoney(cents, 'AUD');
 const [session,setSession]=useState<{user:User;branches:Branch[]}|null>(null);
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');
 const [branchId,setBranchId]=useState(()=>localStorage.getItem('posau-kds-branch')||'');
 const [stationId,setStationId]=useState(()=>localStorage.getItem('posau-kds-station')||'');
 const [stations,setStations]=useState<Station[]>([]);
 const [tasks,setTasks]=useState<Task[]>([]);
 const [kioskOrders,setKioskOrders]=useState<KioskOrder[]>([]);
 const [cashEnabled,setCashEnabled]=useState(false);
 const [availability,setAvailability]=useState<Product[]>([]);
 const [view,setView]=useState<'current'|'schedule'|'finish'|'soldout'|'counter'|'setup'>('current');
 const [error,setError]=useState('');const [loading,setLoading]=useState(false);
 const [now,setNow]=useState(Date.now());
 const [productId,setProductId]=useState('');const [routeStation,setRouteStation]=useState('');
 const [advancedSecond,setAdvancedSecond]=useState('');const [finishStation,setFinishStation]=useState('');
 const [newStation,setNewStation]=useState('');
 const loadSession=useCallback(async()=>{
  try{const v=await api<{user:User;branches:Branch[]}>('/auth/me');setSession(v);
   if(!v.branches.some(b=>b.id===branchId))setBranchId(v.branches[0]?.id||'');}
  catch{setSession(null);}
 },[branchId]);
 useEffect(()=>{void loadSession();},[loadSession]);
 const loadBranches=useCallback(async()=>{
  if(!branchId)return;
  try{
   const [s,o,p]=await Promise.all([
    api<{stations:Station[]}>(`/ops/stations?branchId=${branchId}`),
    api<{orders:KioskOrder[];cashEnabled:boolean}>(`/ops/kiosk-orders?branchId=${branchId}`),
    api<{products:Product[]}>(`/ops/availability?branchId=${branchId}`),
   ]);
   setStations(s.stations);setKioskOrders(o.orders);setCashEnabled(o.cashEnabled);setAvailability(p.products);
   if(!s.stations.some(x=>x.id===stationId))setStationId(s.stations[0]?.id||'');
  }catch(e){setError((e as Error).message);}
 },[branchId,stationId]);
 useEffect(()=>{if(session&&branchId){localStorage.setItem('posau-kds-branch',branchId);void loadBranches();}},[session,branchId,loadBranches]);
 const refreshTasks=useCallback(async()=>{
  if(!branchId||!stationId)return;
  try{const r=await api<{tasks:Task[]}>(`/kds/tasks?branchId=${branchId}&stationId=${stationId}`);setTasks(r.tasks);setError('');}
  catch(e){setError((e as Error).message);}
 },[branchId,stationId]);
 useEffect(()=>{
  if(!session||!stationId||!branchId)return;
  localStorage.setItem('posau-kds-station',stationId);
  void refreshTasks();
  const poll=setInterval(()=>void refreshTasks(),6000);
  const clock=setInterval(()=>setNow(Date.now()),10_000);
  const stream=new EventSource(`/api/events?branchId=${branchId}`);
  stream.addEventListener('change',()=>{void refreshTasks();void loadBranches();});
  return ()=>{clearInterval(poll);clearInterval(clock);stream.close();};
 },[session,stationId,branchId,refreshTasks,loadBranches]);
 const login=async(e:FormEvent)=>{e.preventDefault();setLoading(true);setError('');
  try{const r=await post<{user:User;branches:Branch[]}>('/auth/login',{email,password});setSession(r);setPassword('');setBranchId(r.branches[0]?.id||'');}
  catch(e){setError((e as Error).message);}finally{setLoading(false);}
 };
 const logout=async()=>{await post('/auth/logout',{}).catch(()=>undefined);setSession(null);setTasks([]);};
 const run=async(task:Task,action:'start'|'done'|'undo')=>{
  setError('');try{await post(`/kds/tasks/${task.id}`,{action,expectedVersion:task.version});await refreshTasks();}
  catch(e){setError((e as Error).message);await refreshTasks();}
 };
 const recordCash=async(order:KioskOrder)=>{
  if(!window.confirm(`Confirm you physically received ${money(Number(order.total_cents))} CASH for ${order.order_no}?`))return;
  try{await post(`/ops/kiosk-orders/${order.id}/record-cash`,{confirmCashReceived:true});await loadBranches();await refreshTasks();}
  catch(e){setError((e as Error).message);}
 };
 const setUnavailable=async(p:Product)=>{try{await api(`/ops/availability/${p.id}`,{method:'PUT',body:JSON.stringify({branchId,unavailable:!p.unavailable})});await loadBranches();}
  catch(e){setError((e as Error).message);}};
 const saveRoute=async()=>{if(!productId||!routeStation)return;
  const phases=advancedSecond&&finishStation?[[routeStation,advancedSecond],[finishStation]]:[[routeStation]];
  try{await api(`/ops/routes/${productId}`,{method:'PUT',body:JSON.stringify({branchId,phases})});setError('Saved route. New orders use this route; existing tickets are unchanged.');}
  catch(e){setError((e as Error).message);}
 };
 const addStation=async()=>{if(!newStation.trim())return;
  const slug=newStation.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  try{await post('/ops/stations',{branchId,slug,name:newStation.trim()});setNewStation('');await loadBranches();}
  catch(e){setError((e as Error).message);}
 };
 const tickets=useMemo(()=>{
  const filtered=tasks.filter(t=>view==='current'? t.status!=='done'&&t.unlocked&&(!t.scheduled_for||new Date(t.scheduled_for).getTime()<=now):
   view==='schedule'?t.status!=='done'&&t.unlocked&&!!t.scheduled_for&&new Date(t.scheduled_for).getTime()>now:
   view==='finish'?t.status==='done':false);
  const groups=new Map<string,Task[]>();
  for(const task of filtered){const list=groups.get(task.ticket_id)||[];list.push(task);groups.set(task.ticket_id,list);}
  return [...groups.entries()];
 },[tasks,view,now]);
 if(!session)return <main className="vertical-shell kds-shell"><section className="kds-login vertical-card"><h1>POS AU · {t("Kitchen Display")}</h1><LanguageSwitcher /><p className="muted">{t("Staff sign-in required. Each branch and station has its own queue.")}</p>
  <form className="vertical-form" onSubmit={e=>void login(e)}><label>{t("Staff email")}<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{t("Password")}<input required type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={loading} className="primary-touch">{t("Sign in")}</button></form>
  {error&&<p role="alert" className="vertical-error">{error}</p>}</section></main>;
 return <main className="vertical-shell kds-shell">
  <div className="pilot-banner">POS AU KDS / KIOSK PILOT — not approved for live restaurant cash reconciliation.</div>
  <header className="vertical-header"><strong className="vertical-brand">POS <span>AU</span> · KDS</strong>
   <label>{t("Branch")} <select value={branchId} onChange={e=>{setBranchId(e.target.value);setTasks([]);}}>{session.branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
   <label>{t("Station")} <select value={stationId} onChange={e=>setStationId(e.target.value)}>{stations.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <span className="kds-now">{new Date(now).toLocaleTimeString(intlLocale(locale),{hour:'2-digit',minute:'2-digit'})}</span>
   <LanguageSwitcher /><button className="subtle-button" onClick={()=>void logout()}>{t("Sign out")}</button>
  </header>
  <nav className="kds-tabs" aria-label="KDS sections">
   {([['current','Current'],['schedule','Schedule'],['finish','Finish'],['soldout','Sold out'],['counter','Cashier Queue'],['setup','Configuration']] as const).map(([k,label])=><button key={k} onClick={()=>setView(k)} className={view===k?'active':''}>{t(label)}{k==='counter'&&<span className="nav-count">{kioskOrders.filter(o=>o.payment_status==='unpaid').length}</span>}</button>)}
  </nav>
  {error&&<p role="alert" className="kds-alert">{error}</p>}
  {['current','schedule','finish'].includes(view)&&<section className="kds-board">
   {tickets.length===0&&<div className="empty-vertical vertical-card"><div className="empty-art">✓</div><h2>{t("No tickets in")} {t(view)}</h2><p>{t("New paid POS/Kiosk tickets will appear here automatically.")}</p></div>}
   {tickets.map(([id,list])=>{
     const first=list[0];const waiting=age(first.created_at);const mood=waiting>=15?'late':waiting>=8?'caution':'normal';
     return <article key={id} className={`kds-ticket vertical-card ${mood}`}>
      <div className="ticket-head"><div><strong>{first.display_no}</strong><small>{first.source.toUpperCase()} · {first.service_type.replace('_',' ')}</small></div><div className="time-pill">{waiting} min</div></div>
      <div className="ticket-items">{list.map(task=><div key={task.id} className={`ticket-item ${task.status==='done'?'done':''}`}>
       <div className="ticket-copy"><b>{task.quantity}× {task.name}</b><small>{task.notes||''}</small>{Array.isArray(task.modifiers)&&task.modifiers.length>0&&<small>{task.modifiers.map(String).join(', ')}</small>}
        <small className="phase">{t('Phase')} {task.phase+1}</small></div>
       {task.status==='done'?<button className="subtle-button" onClick={()=>void run(task,'undo')} disabled={!task.done_at||Date.now()-new Date(task.done_at).getTime()>5000}>{t("Undo")}</button>:
       <div className="ticket-actions">{task.status==='pending'&&<button onClick={()=>void run(task,'start')} className="secondary-touch">{t("Start")}</button>}
        <button onClick={()=>void run(task,'done')} className="success-touch">{t("Done")} ✓</button></div>}
      </div>)}</div>
     </article>;
   })}
  </section>}
  {view==='soldout'&&<section className="vertical-card kds-list-panel"><h2>{t("Manual Sold-out control")}</h2><p className="muted">{t("Products marked sold out are hidden from paired Kiosks at this branch.")}</p><div className="availability-list">{availability.map(p=><div key={p.id} className="availability-row"><span><b>{p.name}</b> <small>{p.category}</small></span>
   <button disabled={!['admin','manager'].includes(session.user.role)} className={p.unavailable?'warning-touch':'secondary-touch'} onClick={()=>void setUnavailable(p)}>{p.unavailable?t('Sold out'):t('Available')}</button></div>)}</div></section>}
  {view==='counter'&&<section className="vertical-card kds-list-panel"><h2>{t("Self-order Kiosk · cashier payments")}</h2><p className="muted">{t("Pilot mode: cashier settlement is disabled by default. Test on staging only after enabling the pilot flag.")}</p>
    {kioskOrders.length===0&&<p>{t("There are no kiosk orders.")}</p>}
    {kioskOrders.map(o=><div key={o.id} className="availability-row"><span><b>{o.order_no}</b> · {o.customer_name||t('Guest')} · {o.service_type}<br/><small>{new Date(o.created_at).toLocaleString()}</small></span>
     <b>{money(Number(o.total_cents))}</b>
     {o.payment_status==='unpaid'?<button className="success-touch" disabled={!cashEnabled} onClick={()=>void recordCash(o)}>{t("Cash received")}</button>:<span className="online-pill">{t(o.payment_status === 'paid' ? 'Paid' : o.payment_status === 'unpaid' ? 'Unpaid' : 'Cancelled')}</span>}
    </div>)}
   </section>}
  {view==='setup'&&<section className="vertical-card kds-config"><h2>{t("Kitchen/Bar configuration")}</h2><p className="muted">{t("Configure routes for future orders. Phases can run in parallel or sequentially.")}</p>
    {!['admin','manager'].includes(session.user.role)?<p>{t("Only a manager can change routing.")}</p>:<>
    <div className="config-row"><label>{t("Add station")}<input placeholder="e.g. Final Assembly" value={newStation} onChange={e=>setNewStation(e.target.value)}/></label><button className="secondary-touch" onClick={()=>void addStation()}>{t("Add")}</button></div>
    <div className="config-grid"><label>{t("Menu item")}<select value={productId} onChange={e=>setProductId(e.target.value)}><option value="">{t("Select a product")}</option>{availability.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
     <label>{t("Phase 1 — Station A")}<select value={routeStation} onChange={e=>setRouteStation(e.target.value)}><option value="">{t("Select")}</option>{stations.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
     <label>{t("Optional parallel Station B")}<select value={advancedSecond} onChange={e=>setAdvancedSecond(e.target.value)}><option value="">{t("None")}</option>{stations.filter(s=>s.id!==routeStation).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
     <label>{t("Optional final Station")}<select value={finishStation} onChange={e=>setFinishStation(e.target.value)}><option value="">{t("None")}</option>{stations.filter(s=>s.id!==routeStation&&s.id!==advancedSecond).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    </div><p className="muted">{t("A + B in parallel, then final assembly when both finish. Leave optional fields empty for one station.")}</p>
    <button className="primary-touch" disabled={!productId||!routeStation||Boolean(advancedSecond)!==Boolean(finishStation)} onClick={()=>void saveRoute()}>{t("Save route")}</button>
    </>}
    <p className="muted">{t("To pair a new kiosk, open /kiosk on the kiosk device and sign in as manager once.")}</p>
  </section>}
 </main>;
}
