import { createServer } from 'node:http';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { EventHub } from './events.js';
import { createApp } from './app.js';
const config = loadConfig();
const pool = createPool(config.databaseUrl);
await pool.query('SELECT 1');
const hub = new EventHub(config.databaseUrl, pool);
await hub.start();
const server = createServer(createApp(pool, config, hub));
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.listen(config.port, '0.0.0.0', () =>
  console.log(`POS AU running on ${config.origin}; port ${config.port}`)
);
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  const force = setTimeout(() => process.exit(1), 10000);
  force.unref();
  await hub.stop();
  server.close(async () => {
    await pool.end();
    clearTimeout(force);
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.once('SIGTERM', () => {
  void shutdown();
});
process.once('SIGINT', () => {
  void shutdown();
});
