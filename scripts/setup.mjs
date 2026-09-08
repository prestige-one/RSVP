import { readFile, readdir } from 'node:fs/promises';
import { randomUUID, randomBytes, scryptSync } from 'node:crypto';
import { resolve } from 'node:path';
import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env first.');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(73490211)');
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const migrationsDirectory = new URL('../database/migrations/', import.meta.url);
  const migrations = (await readdir(migrationsDirectory)).filter(name => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort();
  for (const migration of migrations) {
    const version = migration.replace(/\.sql$/, '');
    const applied = await client.query('SELECT 1 FROM schema_migrations WHERE version=$1', [version]);
    if (applied.rowCount) continue;
    await client.query(await readFile(new URL(migration, migrationsDirectory), 'utf8'));
    await client.query('INSERT INTO schema_migrations(version) VALUES($1)', [version]);
  }
  const count = await client.query('SELECT count(*) FROM users');
  if (Number(count.rows[0].count) === 0) {
    const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
    if (!email || !password || password.length < 14 || password.includes('REPLACE')) throw new Error('Provide ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 14 characters in .env.');
    const salt = randomBytes(16).toString('hex');
    const hash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
    await client.query('INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,$3,$4)', [randomUUID(), email.trim().toLowerCase(), process.env.ADMIN_NAME || 'Administrator', hash]);
  }
  const companiesFile = process.env.COMPANIES_FILE ? resolve(process.env.COMPANIES_FILE) : new URL('../data/companies.json', import.meta.url);
  const companies = JSON.parse(await readFile(companiesFile, 'utf8'));
  if (!Array.isArray(companies) || companies.some(x => typeof x !== 'string')) throw new Error('Companies file must be an array of names.');
  for (let i = 0; i < companies.length; i += 500) {
    const batch = companies.slice(i, i + 500).map(name => ({id: randomUUID(), name: name.trim(), normalized: name.trim().toLowerCase().replace(/\s+/g, ' ')})).filter(x => x.name);
    await client.query(`INSERT INTO companies(id,name,normalized_name,status) SELECT x.id::uuid,x.name,x.normalized,'approved' FROM jsonb_to_recordset($1::jsonb) AS x(id text,name text,normalized text) ON CONFLICT(normalized_name) DO NOTHING`, [JSON.stringify(batch)]);
  }
  const staff = [
    ['Lynn Dayekh','sales','HUSSEIN TEAM'],['Rouida Achbas','sales','HUSSEIN TEAM'],['Kamila Khayd','sales','HUSSEIN TEAM'],['Kareem','sales','HUSSEIN TEAM'],['Tatiana Gorbacheva','sales','HUSSEIN TEAM'],['Aleksandra Ziemnicka','sales','HUSSEIN TEAM'],['Floriana Vidal','sales','HUSSEIN TEAM'],['Martin Braunhuber','sales','HUSSEIN TEAM'],['Sameh Boshra','sales','HUSSEIN TEAM'],
    ['Salah Saoula','sales','SALAH TEAM'],['Mounir Souissi','sales','SALAH TEAM'],['Ayman Belcaid','sales','SALAH TEAM'],['Ed Eshragian','sales','SALAH TEAM'],['Selamawit Abebe','sales','SALAH TEAM'],['Iness Kpudiyi','sales','SALAH TEAM'],['Emovon Efosa Ihama','sales','SALAH TEAM'],['Sara Elsokkary','sales','SALAH TEAM'],
    ['Nurullah Sacli','sales','NURULLAH TEAM'],['Tugce Cebeci','sales','NURULLAH TEAM'],['Maedeh Javani','sales','NURULLAH TEAM'],['Katerina Ozen','sales','NURULLAH TEAM'],['Adel Ibrahim','sales','NURULLAH TEAM'],['Amina Aslam','sales','NURULLAH TEAM'],['Imane Houhou','sales','NURULLAH TEAM'],['Sameh Khaled','sales','NURULLAH TEAM'],['ANDREEA PESCARUS','sales','ANDREEA PESCARUS'],['Agam Agarwal','sales','ANDREEA PESCARUS'],['Benjamin Cinca','sales','ANDREEA PESCARUS'],['Charbel Samia','sales','ANDREEA PESCARUS'],['Magda El Mokadem','sales','ANDREEA PESCARUS'],['No Sales Person','sales',''],
    ['Nick Young','bdm',''],['Olena Moskalenko','bdm',''],['Mervat Tourfa','bdm',''],['Muhamed Usman','bdm',''],['Emelyn G. Mesias','bdm',''],['Sayyed Mousa','bdm',''],['NO BDM Person','bdm',''],
  ];
  for (const [name, kind, team] of staff) {
    await client.query('INSERT INTO staff(id,name,kind,team) VALUES($1,$2,$3,$4) ON CONFLICT(name,kind) DO NOTHING', [randomUUID(), name, kind, team]);
  }
  await client.query("UPDATE staff SET is_team_lead=true,team='ANDREEA PESCARUS' WHERE kind='sales' AND name='ANDREEA PESCARUS'");
  await client.query('COMMIT');
  console.log('Database migrations, administrator and company import completed.');
} catch (error) {
  await client.query('ROLLBACK');
  console.error('Setup rolled back:', error.message);
  process.exitCode = 1;
} finally { client.release(); await pool.end(); }
