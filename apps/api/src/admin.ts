import './config.js';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { createPool, transaction } from './db.js';
import { hashPassword } from './security.js';

const parsed = parseArgs({
  allowPositionals: true,
  options: {
    'tenant-id': { type: 'string' },
    'user-id': { type: 'string' },
    'branch-id': { type: 'string' },
    'branch-ids': { type: 'string' },
    name: { type: 'string' },
    code: { type: 'string' },
    address: { type: 'string' },
    tables: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string' },
    currency: { type: 'string' },
    'admin-email': { type: 'string' },
    'admin-name': { type: 'string' },
  },
});
const action = parsed.positionals[0],
  v = parsed.values;
const required = (key: keyof typeof v) => z.string().trim().min(1).max(200).parse(v[key]);
const id = (key: keyof typeof v) => z.uuid().parse(v[key]);
const password = () => z.string().min(12).max(200).parse(process.env.USER_PASSWORD);
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = createPool(process.env.DATABASE_URL);
try {
  await transaction(pool, async (tx) => {
    if (action === 'create-tenant') {
      const tenantId = randomUUID(),
        userId = randomUUID(),
        email = z.email().parse(required('admin-email')).toLowerCase();
      const currency = z.enum(['AUD', 'VND']).parse(v.currency ?? 'AUD');
      await tx.query('INSERT INTO tenants(id,name,currency) VALUES($1,$2,$3)', [
        tenantId,
        required('name'),
        currency,
      ]);
      await tx.query(
        "INSERT INTO users(id,tenant_id,name,email,role,password_hash) VALUES($1,$2,$3,$4,'admin',$5)",
        [userId, tenantId, required('admin-name'), email, await hashPassword(password())]
      );
      console.log(JSON.stringify({ tenantId, adminUserId: userId, email, currency }));
    } else if (action === 'add-branch') {
      const tenantId = id('tenant-id'),
        branchId = randomUUID(),
        code = z
          .string()
          .regex(/^[A-Z0-9_-]{1,16}$/)
          .parse(required('code'));
      const tables = z.coerce
        .number()
        .int()
        .min(0)
        .max(200)
        .parse(v.tables ?? '8');
      await tx.query('INSERT INTO branches(id,tenant_id,name,code,address) VALUES($1,$2,$3,$4,$5)', [
        branchId,
        tenantId,
        required('name'),
        code,
        v.address ?? '',
      ]);
      await tx.query(
        'INSERT INTO inventory(branch_id,product_id,tenant_id) SELECT $1,id,tenant_id FROM products WHERE tenant_id=$2',
        [branchId, tenantId]
      );
      for (let i = 1; i <= tables; i++)
        await tx.query('INSERT INTO dining_tables(id,branch_id,tenant_id,name,seats) VALUES($1,$2,$3,$4,4)', [
          randomUUID(),
          branchId,
          tenantId,
          `Bàn ${String(i).padStart(2, '0')}`,
        ]);
      // Tenant administrators receive the new branch; other users require explicit grants.
      await tx.query(
        "INSERT INTO memberships(user_id,branch_id,tenant_id) SELECT id,$1,tenant_id FROM users WHERE tenant_id=$2 AND role='admin' ON CONFLICT DO NOTHING",
        [branchId, tenantId]
      );
      console.log(JSON.stringify({ tenantId, branchId, code, tables }));
    } else if (action === 'add-user') {
      const tenantId = id('tenant-id'),
        userId = randomUUID(),
        email = z.email().parse(required('email')).toLowerCase(),
        role = z.enum(['admin', 'manager', 'cashier']).parse(v.role ?? 'cashier');
      await tx.query(
        'INSERT INTO users(id,tenant_id,email,name,password_hash,role) VALUES($1,$2,$3,$4,$5,$6)',
        [userId, tenantId, email, required('name'), await hashPassword(password()), role]
      );
      const branchIds = z.array(z.uuid()).parse((v['branch-ids'] ?? '').split(',').filter(Boolean));
      for (const branchId of branchIds)
        await tx.query('INSERT INTO memberships(user_id,branch_id,tenant_id) VALUES($1,$2,$3)', [
          userId,
          branchId,
          tenantId,
        ]);
      console.log(JSON.stringify({ userId, email, role, branchIds }));
    } else if (action === 'grant-branch') {
      const userId = id('user-id'),
        branchId = id('branch-id');
      const user = await tx.query('SELECT tenant_id FROM users WHERE id=$1', [userId]);
      if (!user.rows[0]) throw new Error('User not found');
      await tx.query(
        'INSERT INTO memberships(user_id,branch_id,tenant_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
        [userId, branchId, user.rows[0].tenant_id]
      );
      console.log(JSON.stringify({ userId, branchId, granted: true }));
    } else if (action === 'set-password') {
      const userId = id('user-id');
      const updated = await tx.query('UPDATE users SET password_hash=$2 WHERE id=$1 RETURNING id', [
        userId,
        await hashPassword(password()),
      ]);
      if (!updated.rowCount) throw new Error('User not found');
      await tx.query('DELETE FROM sessions WHERE user_id=$1', [userId]);
      console.log(JSON.stringify({ userId, passwordChanged: true, sessionsRevoked: true }));
    } else if (action === 'disable-user') {
      const userId = id('user-id');
      const updated = await tx.query('UPDATE users SET active=false WHERE id=$1 RETURNING id', [userId]);
      if (!updated.rowCount) throw new Error('User not found');
      await tx.query('DELETE FROM sessions WHERE user_id=$1', [userId]);
      console.log(JSON.stringify({ userId, disabled: true }));
    } else
      throw new Error(
        'Usage: npm run admin -w @pos/api -- create-tenant|add-branch|add-user|grant-branch|set-password|disable-user [--options]. Password input comes only from USER_PASSWORD environment variable (12+ characters).'
      );
  });
} finally {
  await pool.end();
}
