/** Environment-driven application configuration (loaded via @nestjs/config). */
export default () => ({
  port: parseInt(process.env.PORT ?? '8080', 10),
  database: {
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5433', 10),
    name: process.env.DB_NAME ?? 'modern_ledger',
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'postgres',
  },
  jwt: {
    secret:
      process.env.JWT_SECRET ??
      '9a8f3b2c1e4d5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
    accessTtlSeconds: 86_400,
    refreshTtlSeconds: 604_800,
  },
  corsOrigins: (
    process.env.CORS_ORIGINS ??
    'http://localhost:3000,http://localhost:5173'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
});
