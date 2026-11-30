import 'dotenv/config';
process.env.NODE_ENV = 'development';
process.env.PORT = '3100';
process.env.APP_ORIGIN = 'http://localhost:5173';
await import('../apps/api/src/server.ts');
