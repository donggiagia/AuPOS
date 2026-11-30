import './config.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createPool, transaction, type Db } from './db.js';
import { hashPassword } from './security.js';

const TENANT = '11111111-1111-4111-8111-111111111111';
const BRANCHES = [
  {
    id: '22222222-2222-4222-8222-222222222221',
    code: 'NH',
    name: 'Nguyễn Huệ',
    address: '123 Nguyễn Huệ, TP. Hồ Chí Minh (dữ liệu mẫu)',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    code: 'TD',
    name: 'Thảo Điền',
    address: '45 Thảo Điền, TP. Hồ Chí Minh (dữ liệu mẫu)',
  },
];
const USERS = [
  {
    id: '33333333-3333-4333-8333-333333333331',
    email: 'admin@posau.local',
    name: 'Quản trị POS AU',
    role: 'admin',
    password: process.env.DEMO_ADMIN_PASSWORD ?? 'PosAuDemo!2026',
  },
  {
    id: '33333333-3333-4333-8333-333333333332',
    email: 'cashier@posau.local',
    name: 'Thu ngân Minh Anh',
    role: 'cashier',
    password: process.env.DEMO_CASHIER_PASSWORD ?? 'CashierDemo!2026',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    email: 'manager@posau.local',
    name: 'Quản lý chi nhánh',
    role: 'manager',
    password: process.env.DEMO_MANAGER_PASSWORD ?? 'ManagerDemo!2026',
  },
];
const MENU = [
  ['CF01', 'Cà phê sữa đá', 'Cà phê', 35000, '☕', '#efe0c9'],
  ['CF02', 'Cà phê đen đá', 'Cà phê', 29000, '☕', '#e4d4bd'],
  ['CF03', 'Bạc xỉu', 'Cà phê', 39000, '🥛', '#f3e9d8'],
  ['CF04', 'Latte nóng', 'Cà phê', 49000, '☕', '#eedecb'],
  ['TR01', 'Trà đào cam sả', 'Trà & trái cây', 45000, '🍑', '#fbe4ce'],
  ['TR02', 'Trà vải hoa hồng', 'Trà & trái cây', 45000, '🌹', '#f8e1e5'],
  ['TR03', 'Matcha latte', 'Trà & trái cây', 55000, '🍵', '#e3ebd6'],
  ['TR04', 'Nước cam tươi', 'Trà & trái cây', 45000, '🍊', '#ffead0'],
  ['BN01', 'Croissant bơ', 'Bánh ngọt', 35000, '🥐', '#f5e6ce'],
  ['BN02', 'Bánh tiramisu', 'Bánh ngọt', 55000, '🍰', '#efddd4'],
  ['DA01', 'Bánh mì gà xé', 'Đồ ăn', 49000, '🥖', '#f5e1c6'],
  ['DA02', 'Sandwich trứng', 'Đồ ăn', 45000, '🥪', '#e9ead5'],
] as const;
export async function seedDemo(pool: Db) {
  const passwords = await Promise.all(USERS.map((u) => hashPassword(u.password)));
  await transaction(pool, async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(752491107)');
    await tx.query('INSERT INTO tenants(id,name) VALUES($1,$2) ON CONFLICT DO NOTHING', [
      TENANT,
      'POS AU · Cà phê & hơn thế nữa',
    ]);
    const tenant = await tx.query('SELECT currency FROM tenants WHERE id=$1', [TENANT]);
    const currency = tenant.rows[0].currency;
    for (const branch of BRANCHES)
      await tx.query(
        'INSERT INTO branches(id,tenant_id,name,code,address) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [branch.id, TENANT, branch.name, branch.code, branch.address]
      );
    for (let i = 0; i < USERS.length; i++) {
      const u = USERS[i];
      await tx.query(
        'INSERT INTO users(id,tenant_id,email,name,password_hash,role) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
        [u.id, TENANT, u.email, u.name, passwords[i], u.role]
      );
      for (const branch of u.role === 'cashier' ? [BRANCHES[0]] : BRANCHES)
        await tx.query(
          'INSERT INTO memberships(user_id,branch_id,tenant_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
          [u.id, branch.id, TENANT]
        );
    }
    for (let i = 0; i < MENU.length; i++) {
      const [sku, name, category, price, emoji, color] = MENU[i];
      const id = `44444444-4444-4444-8444-${String(i + 1).padStart(12, '0')}`;
      await tx.query(
        'INSERT INTO products(id,tenant_id,sku,name,category,price,emoji,color) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING',
        [id, TENANT, sku, name, category, currency === 'AUD' ? Math.round(price / 100) : price, emoji, color]
      );
      for (const branch of BRANCHES) {
        const qty = i === 9 ? 4 : 60;
        const result = await tx.query(
          'INSERT INTO inventory(branch_id,product_id,tenant_id,quantity) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING quantity',
          [branch.id, id, TENANT, qty]
        );
        if (result.rowCount)
          await tx.query(
            'INSERT INTO stock_movements(id,tenant_id,branch_id,product_id,user_id,delta,balance_after,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
            [randomUUID(), TENANT, branch.id, id, USERS[0].id, qty, qty, 'Opening demo balance']
          );
      }
    }
    for (let b = 0; b < BRANCHES.length; b++)
      for (let i = 1; i <= 8; i++) {
        const id = `55555555-5555-4555-8555-${String(b * 100 + i).padStart(12, '0')}`;
        await tx.query(
          'INSERT INTO dining_tables(id,branch_id,tenant_id,name,seats) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
          [id, BRANCHES[b].id, TENANT, `Bàn ${String(i).padStart(2, '0')}`, i <= 4 ? 2 : 4]
        );
      }
  });
  console.log('Demo seeded: 2 branches, 12 products, 16 tables. Existing data is preserved.');
  console.log(
    'Demo users: admin@posau.local; manager@posau.local; cashier@posau.local. Replace demo accounts before production.'
  );
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const pool = createPool(process.env.DATABASE_URL);
  try {
    await seedDemo(pool);
  } finally {
    await pool.end();
  }
}
