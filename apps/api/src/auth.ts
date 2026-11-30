import { randomBytes } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { User, Branch, Session } from '@pos/shared';
import type { Db, Tx } from './db.js';
import type { Config } from './config.js';
import { digest, verifyPassword } from './security.js';
import { AppError, forbidden } from './errors.js';

export interface Auth {
  user: User;
  sessionHash: string;
  expiresAt: number;
}
declare global {
  namespace Express {
    interface Request {
      auth?: Auth;
    }
  }
}
export function tokenFrom(req: Request): string | undefined {
  const cookie = req.headers.cookie
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith('pos_session='));
  return cookie?.slice('pos_session='.length);
}
export function mapUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role as User['role'],
    tenantId: String(row.tenant_id),
  };
}
export async function sessionFor(pool: Db | Tx, user: User): Promise<Session> {
  const result = await pool.query(
    'SELECT b.id,b.name,b.code,b.address FROM branches b JOIN memberships m ON m.branch_id=b.id WHERE m.user_id=$1 AND b.tenant_id=$2 ORDER BY b.code',
    [user.id, user.tenantId]
  );
  return { user, branches: result.rows as Branch[] };
}
export async function login(pool: Db, email: string, password: string, res: Response, config: Config) {
  const found = await pool.query('SELECT * FROM users WHERE email=$1 AND active=true', [email.toLowerCase()]);
  // A fixed hash still runs scrypt for unknown accounts to avoid an obvious timing oracle.
  const fallback = 'scrypt:00000000000000000000000000000000:' + '0'.repeat(128);
  const okay = await verifyPassword(password, found.rows[0]?.password_hash ?? fallback);
  if (!found.rows[0] || !okay)
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + config.sessionHours * 3600000);
  await pool.query('DELETE FROM sessions WHERE expires_at < now()');
  await pool.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)', [
    digest(token),
    found.rows[0].id,
    expires,
  ]);
  res.cookie('pos_session', token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.secureCookies,
    path: '/',
    expires,
  });
  return sessionFor(pool, mapUser(found.rows[0]));
}
export function authenticate(pool: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const token = tokenFrom(req);
    if (!token || token.length > 200)
      throw new AppError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập để đồng bộ dữ liệu.');
    const hash = digest(token);
    const result = await pool.query(
      'SELECT u.*,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active=true',
      [hash]
    );
    if (!result.rows[0])
      throw new AppError(
        401,
        'UNAUTHENTICATED',
        'Phiên đăng nhập đã hết hạn. Đơn chưa đồng bộ vẫn được giữ trên máy.'
      );
    req.auth = {
      user: mapUser(result.rows[0]),
      sessionHash: hash,
      expiresAt: new Date(result.rows[0].expires_at).getTime(),
    };
    next();
  };
}
export function manager(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth || !['admin', 'manager'].includes(req.auth.user.role)) throw forbidden();
  next();
}
export async function requireBranch(pool: Db | Tx, auth: Auth, branchId: string): Promise<Branch> {
  const r = await pool.query(
    'SELECT b.id,b.name,b.code,b.address FROM branches b JOIN memberships m ON m.branch_id=b.id WHERE b.id=$1 AND b.tenant_id=$2 AND m.user_id=$3',
    [branchId, auth.user.tenantId, auth.user.id]
  );
  if (!r.rows[0]) throw forbidden();
  return r.rows[0] as Branch;
}
