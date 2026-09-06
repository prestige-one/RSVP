import pg from 'pg';
let pool: pg.Pool | undefined;
export function db() {
  if (!pool) {
    const connectionString = useRuntimeConfig().databaseUrl;
    if (!connectionString) throw createError({ statusCode: 503, statusMessage: 'Database connection is not configured.' });
    pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 10000 });
    pool.on('error', () => console.error('Database connection interrupted.'));
  }
  return pool;
}
