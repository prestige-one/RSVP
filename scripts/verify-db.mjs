import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured.');
const client = new pg.Client({ connectionString:process.env.DATABASE_URL, connectionTimeoutMillis:5000 });
await client.connect();
try {
  const result = await client.query(`
    SELECT current_database() AS database,
           current_user AS app_user,
           (SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public') AS tables,
           (SELECT count(*)::int FROM companies) AS companies,
           (SELECT count(*)::int FROM staff) AS staff,
           (SELECT count(*)::int FROM users) AS users,
           (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) AS superuser
  `);
  console.log(result.rows[0]);
} finally {
  await client.end();
}
