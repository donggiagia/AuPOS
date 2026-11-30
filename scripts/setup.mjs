import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const filename = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(filename)) {
  console.log('Đã có .env; giữ nguyên cấu hình và dữ liệu.');
} else {
  const demo = process.argv.includes('--demo');
  const password = randomBytes(20).toString('hex');
  const text = [
    '# POS AU local configuration. Do not commit or share this file.',
    `APP_SECRET=${randomBytes(48).toString('hex')}`,
    `DB_PASSWORD=${password}`,
    `DATABASE_URL=postgresql://pos_au:${password}@localhost:5432/pos_au`,
    'APP_ORIGIN=http://localhost:3100',
    'PORT=3100',
    'APP_PORT=3100',
    'BIND_ADDRESS=127.0.0.1',
    'COOKIE_SECURE=false',
    'TRUST_PROXY_HOPS=0',
    `SEED_DEMO=${demo}`,
    '',
  ].join('\n');
  writeFileSync(filename, text, { mode: 0o600, flag: 'wx' });
  console.log('Đã tạo cấu hình và khóa riêng cho lần cài đặt này.');
  console.log(
    demo
      ? 'Chế độ dữ liệu mẫu được bật. Chỉ sử dụng để chạy thử.'
      : 'Không cài dữ liệu mẫu. Tạo doanh nghiệp và tài khoản bằng CLI trong README.'
  );
}
console.log('Bước tiếp theo: docker compose up -d --build');
