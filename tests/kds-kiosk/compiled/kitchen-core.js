import { randomUUID } from 'node:crypto';
import { AppError } from './errors.js';
export function validateRoute(raw, validIds) {
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > 5)
        throw new AppError(400, 'INVALID_ROUTE', 'Workflow must contain 1 to 5 phases.');
    const phases = [];
    for (const phase of raw) {
        if (!Array.isArray(phase) || phase.length < 1 || phase.length > 4)
            throw new AppError(400, 'INVALID_ROUTE', 'Each phase needs 1 to 4 stations.');
        const ids = phase.map(String);
        if (ids.some((id) => !validIds.has(id)) || new Set(ids).size !== ids.length)
            throw new AppError(400, 'INVALID_ROUTE', 'Station is unknown or repeated within a phase.');
        phases.push(ids);
    }
    return phases;
}
export function gstIncludedCents(grossCents, taxBps) {
    // For 10% included GST: gross / 11; integer cents, deterministic per line.
    if (!Number.isSafeInteger(grossCents) || grossCents < 0 || !Number.isInteger(taxBps) || taxBps < 0 || taxBps > 10000)
        throw new Error('Invalid tax calculation input');
    return Math.round(grossCents * taxBps / (10000 + taxBps));
}
export async function ensureStations(db, tenantId, branchId) {
    for (const [slug, name] of [['kitchen', 'Kitchen'], ['bar', 'Bar']]) {
        await db.query(`INSERT INTO kds_stations(id,tenant_id,branch_id,slug,name)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT(tenant_id,branch_id,slug) DO NOTHING`, [randomUUID(), tenantId, branchId, slug, name]);
    }
}
export async function addTicket(tx, args) {
    await ensureStations(tx, args.tenantId, args.branchId);
    const ticketId = randomUUID();
    const inserted = await tx.query(`INSERT INTO kds_tickets(id,tenant_id,branch_id,source,source_id,display_no,service_type,scheduled_for)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (source,source_id) DO NOTHING RETURNING id`, [ticketId, args.tenantId, args.branchId, args.source, args.sourceId, args.displayNo, args.serviceType, args.scheduledFor ?? null]);
    if (!inserted.rowCount)
        return false;
    const stations = await tx.query('SELECT id,slug FROM kds_stations WHERE tenant_id=$1 AND branch_id=$2 AND active=true', [args.tenantId, args.branchId]);
    const kitchen = stations.rows.find(s => s.slug === 'kitchen')?.id;
    if (!kitchen)
        throw new AppError(409, 'NO_STATION', 'No active kitchen station is configured.');
    const valid = new Set(stations.rows.map(s => s.id));
    for (const item of args.items) {
        const route = await tx.query('SELECT phases FROM kds_product_routes WHERE branch_id=$1 AND product_id=$2', [args.branchId, item.productId]);
        const phases = route.rowCount ? validateRoute(route.rows[0].phases, valid) : [[kitchen]];
        const itemId = randomUUID();
        await tx.query('INSERT INTO kds_ticket_items(id,ticket_id,product_id,name,quantity,notes,modifiers) VALUES($1,$2,$3,$4,$5,$6,$7)', [itemId, ticketId, item.productId, item.name, item.quantity, item.notes ?? '', JSON.stringify(item.modifiers ?? [])]);
        for (let p = 0; p < phases.length; p++) {
            for (const stationId of phases[p]) {
                await tx.query('INSERT INTO kds_tasks(id,item_id,station_id,phase) VALUES($1,$2,$3,$4)', [randomUUID(), itemId, stationId, p]);
            }
        }
    }
    return true;
}
