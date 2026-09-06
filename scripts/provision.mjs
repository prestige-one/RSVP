import { access, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

const adminUrl = process.env.PGADMIN_URL;
const adminHost = process.env.PGADMIN_HOST || 'localhost';
const adminPort = Number(process.env.PGADMIN_PORT || 5432);
const adminDatabase = process.env.PGADMIN_DATABASE || 'postgres';
const adminUser = process.env.PGADMIN_USER || 'postgres';
const adminPassword = process.env.PGADMIN_PASSWORD;
const databaseName = process.env.DATABASE_NAME || 'po_rsvp_v2';
const databaseUser = process.env.DATABASE_USER || 'po_rsvp_app';
const adminEmail = process.env.ADMIN_EMAIL || 'admin@prestigeone.ae';
const adminName = process.env.ADMIN_NAME || 'Event Administrator';
const identifier = /^[a-z][a-z0-9_]{2,62}$/;
if ((!adminUrl && !adminPassword) || adminUrl?.includes('PASTE_') || adminPassword?.includes('PASTE_')) throw new Error('Set the existing PostgreSQL administrator password in .admin.env.');
if (!Number.isInteger(adminPort) || adminPort < 1 || adminPort > 65535) throw new Error('PGADMIN_PORT is invalid.');
if (!identifier.test(databaseName) || !identifier.test(databaseUser)) throw new Error('Database and user names must be safe lowercase PostgreSQL identifiers.');
try { await access(new URL('../.env', import.meta.url), constants.F_OK); throw new Error('.env already exists. Refusing to replace existing application credentials.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

const appPassword = randomBytes(30).toString('base64url');
const dashboardPassword = randomBytes(24).toString('base64url');
const quotedUser = `"${databaseUser}"`;
const controlConfig = adminUrl
  ? { connectionString:adminUrl, connectionTimeoutMillis:5000 }
  : { host:adminHost, port:adminPort, database:adminDatabase, user:adminUser, password:adminPassword, connectionTimeoutMillis:5000 };
const control = new pg.Client(controlConfig);
await control.connect();
try {
  const role = await control.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [databaseUser]);
  if (role.rowCount) throw new Error(`Role ${databaseUser} already exists. Refusing to change its password.`);
  await control.query(`CREATE ROLE ${quotedUser} LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`);
  const database = await control.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName]);
  if (database.rowCount) await control.query(`ALTER DATABASE "${databaseName}" OWNER TO ${quotedUser}`);
  else await control.query(`CREATE DATABASE "${databaseName}" OWNER ${quotedUser} ENCODING 'UTF8' TEMPLATE template0`);
} finally { await control.end(); }

const parsed = adminUrl ? new URL(adminUrl) : new URL(`postgresql://${adminHost}:${adminPort}/${adminDatabase}`);
const appUrl = new URL(parsed);
appUrl.username = databaseUser;
appUrl.password = appPassword;
appUrl.pathname = `/${databaseName}`;
appUrl.search = '';
const contents = [
  `DATABASE_URL=${appUrl.href}`,
  `ADMIN_EMAIL=${adminEmail}`,
  `ADMIN_PASSWORD=${dashboardPassword}`,
  `ADMIN_NAME=${adminName}`,
  'COMPANIES_FILE=../data/companies.json',
  '',
].join('\n');
await writeFile(new URL('../.env', import.meta.url), contents, { encoding:'utf8', flag:'wx', mode:0o600 });
process.env.DATABASE_URL = appUrl.href;
process.env.ADMIN_EMAIL = adminEmail;
process.env.ADMIN_PASSWORD = dashboardPassword;
process.env.ADMIN_NAME = adminName;
console.log(`Database ${databaseName} and least-privilege role ${databaseUser} created on ${parsed.hostname}. Credentials were saved only in .env.`);
await import('./setup.mjs');
