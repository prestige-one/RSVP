import { randomUUID, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { getCountryCallingCode, isSupportedCountry, parsePhoneNumberFromString } from 'libphonenumber-js/min';
import type { CountryCode } from 'libphonenumber-js';
import { eventSchema, registrationSchema, adminRegistrationSchema, reportPageSchema, normalizeCompany, csvCell } from '../../shared/schemas';

const idListSchema = z.object({ ids:z.array(z.uuid()).min(1).max(100) }).transform(value => [...new Set(value.ids)]);

async function removeEvents(ids: string[]) {
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT id,title FROM events WHERE id=ANY($1::uuid[]) FOR UPDATE', [ids]);
    if (existing.rowCount !== ids.length) throw createError({ statusCode:404, statusMessage:'One or more events no longer exist.' });
    const registrations = await client.query('SELECT count(*)::int AS n FROM registrations WHERE event_id=ANY($1::uuid[])', [ids]);
    const reportPages = await client.query('SELECT DISTINCT report_page_id FROM report_page_events WHERE event_id=ANY($1::uuid[])', [ids]);
    await client.query('DELETE FROM audit_log WHERE event_id=ANY($1::uuid[])', [ids]);
    await client.query('DELETE FROM registrations WHERE event_id=ANY($1::uuid[])', [ids]);
    await client.query('DELETE FROM report_page_events WHERE event_id=ANY($1::uuid[])', [ids]);
    await client.query('DELETE FROM event_access WHERE event_id=ANY($1::uuid[])', [ids]);
    await client.query('DELETE FROM events WHERE id=ANY($1::uuid[])', [ids]);
    const reportIds = reportPages.rows.map(row => row.report_page_id);
    if (reportIds.length) await client.query('DELETE FROM report_pages p WHERE p.id=ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM report_page_events x WHERE x.report_page_id=p.id)', [reportIds]);
    await client.query('COMMIT');
    return { ok:true, deleted:ids.length, registrations:registrations.rows[0].n };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export default defineEventHandler(async event => {
  const path = (getRouterParam(event, 'path') || '').split('/');
  const method = event.method;
  const query = getQuery(event);
  const page = Math.max(1, Math.min(100000, Number(query.page) || 1));
  const requestedTake = Number(query.take) || 25;
  const take = [10,25,50,100].includes(requestedTake) ? requestedTake : 25;
  const search = String(query.search || '').slice(0, 100);
  const direction = query.direction === 'asc' ? 'ASC' : 'DESC';
  const parseId = (id: string | undefined) => z.uuid().parse(id);
  try {
    if (path.join('/') === 'auth/me' && method === 'GET') return await user(event);
    if (path.join('/') === 'auth/login' && method === 'POST') {
      await rateLimit(event, 'login', 8);
      const input = z.object({ email: z.email(), password: z.string().min(1).max(200) }).parse(await readBody(event));
      const { rows } = await db().query('SELECT * FROM users WHERE email=$1', [input.email.toLowerCase().trim()]);
      const hash = rows[0]?.password_hash || '00000000000000000000000000000000:' + '00'.repeat(64);
      if (!await verifyPassword(input.password, hash) || !rows[0]) throw createError({ statusCode: 401, statusMessage: 'Email or password is incorrect.' });
      await startSession(event, rows[0].id);
      return { ok: true };
    }
    if (path.join('/') === 'auth/logout' && method === 'POST') {
      const token = getCookie(event, 'prestige_one_session');
      if (token) await db().query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash(token)]);
      deleteCookie(event, 'prestige_one_session', { path: '/' });
      return { ok: true };
    }
    if (path[0] === 'reports' && path[1]) {
      const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).parse(path[1]);
      const pageResult = await db().query('SELECT id,slug,title,active FROM report_pages WHERE slug=$1', [slug]);
      const report = pageResult.rows[0];
      if (!report || !report.active) throw createError({ statusCode:404, statusMessage:'This access page is unavailable.' });
      const reportToken = getCookie(event, 'prestige_one_report');
      const unlocked = reportToken ? Boolean((await db().query('SELECT 1 FROM report_sessions WHERE token_hash=$1 AND report_page_id=$2 AND expires_at>now()', [tokenHash(reportToken),report.id])).rowCount) : false;
      if (path.length === 2 && method === 'GET') return { title:report.title, slug:report.slug, unlocked };
      if (path[2] === 'unlock' && method === 'POST') {
        await rateLimit(event, 'report-unlock', 10);
        const input = z.object({ password:z.string().min(1).max(200) }).parse(await readBody(event));
        const secret = await db().query('SELECT password_hash FROM report_pages WHERE id=$1', [report.id]);
        if (!await verifyPassword(input.password, secret.rows[0].password_hash)) throw createError({ statusCode:401, statusMessage:'The access code is incorrect.' });
        const token = randomBytes(32).toString('hex');
        await db().query("INSERT INTO report_sessions(token_hash,report_page_id,expires_at) VALUES($1,$2,now()+interval '12 hours')", [tokenHash(token),report.id]);
        setCookie(event,'prestige_one_report',token,{httpOnly:true,sameSite:'strict',secure:!import.meta.dev,path:'/',maxAge:43200});
        return { ok:true };
      }
      if (!unlocked) throw createError({ statusCode:401, statusMessage:'Enter the access code to continue.' });
      const eventId = query.event ? parseId(String(query.event)) : '';
      const status = z.enum(['confirmed','waitlisted','attended','cancelled']).or(z.literal('')).parse(String(query.status || ''));
      const attendeeType = z.enum(['Broker','Individual','Client']).or(z.literal('')).parse(String(query.type || ''));
      const params = [report.id,`%${search}%`,eventId,status,attendeeType];
      const where = `r.event_id IN (SELECT event_id FROM report_page_events WHERE report_page_id=$1)
        AND (r.name ILIKE $2 OR r.email ILIKE $2 OR r.company_name ILIKE $2 OR r.reference ILIKE $2 OR e.title ILIKE $2 OR COALESCE(s.name,'') ILIKE $2 OR COALESCE(b.name,'') ILIKE $2)
        AND ($3='' OR r.event_id=NULLIF($3,'')::uuid) AND ($4='' OR r.status=$4) AND ($5='' OR r.attendee_type=$5)`;
      const reportSorts:Record<string,string> = { guest:'r.name',event:'e.title',company:'r.company_name',places:'r.guest_count',status:'r.status',registered:'r.created_at' };
      const order = reportSorts[String(query.sort)] || 'r.created_at';
      if (path[2] === 'entries' && method === 'GET') {
        const [entries,total,stats,events] = await Promise.all([
          db().query(`SELECT r.reference,r.name,r.email,r.phone,r.phone_country_iso,r.phone_country_code,r.company_name,r.attendee_type,r.guest_count,r.status,r.created_at,e.id AS event_id,e.title AS event_title,s.name AS sales_name,b.name AS bdm_name FROM registrations r JOIN events e ON e.id=r.event_id LEFT JOIN staff s ON s.id=r.sales_id LEFT JOIN staff b ON b.id=r.bdm_id WHERE ${where} ORDER BY ${order} ${direction},r.id DESC LIMIT $6 OFFSET $7`, [...params,take,(page-1)*take]),
          db().query(`SELECT count(*)::int AS n FROM registrations r JOIN events e ON e.id=r.event_id LEFT JOIN staff s ON s.id=r.sales_id LEFT JOIN staff b ON b.id=r.bdm_id WHERE ${where}`, params),
          db().query(`SELECT count(*)::int AS registrations,COALESCE(sum(r.guest_count) FILTER(WHERE r.status IN ('confirmed','attended')),0)::int AS seats,count(*) FILTER(WHERE r.status='confirmed')::int AS confirmed,count(*) FILTER(WHERE r.status='waitlisted')::int AS waitlisted FROM registrations r JOIN events e ON e.id=r.event_id LEFT JOIN staff s ON s.id=r.sales_id LEFT JOIN staff b ON b.id=r.bdm_id WHERE ${where}`, params),
          db().query('SELECT e.id,e.title,e.starts_at,e.timezone FROM events e JOIN report_page_events x ON x.event_id=e.id WHERE x.report_page_id=$1 ORDER BY e.starts_at DESC', [report.id]),
        ]);
        return { entries:entries.rows,total:total.rows[0].n,page,take,stats:stats.rows[0],events:events.rows };
      }
      if (path[2] === 'export' && method === 'GET') {
        const {rows} = await db().query(`SELECT r.reference,e.title AS event,r.name,r.email,r.phone_country_iso,r.phone_country_code,r.phone,r.company_name,r.attendee_type,s.name AS sales,b.name AS bdm,r.guest_count,r.status,r.created_at FROM registrations r JOIN events e ON e.id=r.event_id LEFT JOIN staff s ON s.id=r.sales_id LEFT JOIN staff b ON b.id=r.bdm_id WHERE ${where} ORDER BY ${order} ${direction},r.id DESC LIMIT 10001`, params);
        if (rows.length > 10000) throw createError({statusCode:413,statusMessage:'Export exceeds 10,000 entries. Narrow the filters and try again.'});
        const keys=['reference','event','name','email','phone_country_iso','phone_country_code','phone','company_name','attendee_type','sales','bdm','guest_count','status','created_at'];
        setHeader(event,'Content-Type','text/csv; charset=utf-8');
        setHeader(event,'Content-Disposition',`attachment; filename="${slug}-registrations.csv"`);
        return '\uFEFF'+[keys.map(csvCell).join(','),...rows.map(r=>keys.map(k=>csvCell(r[k])).join(','))].join('\r\n');
      }
    }
    if (path.join('/') === 'public/companies' && method === 'GET') {
      await rateLimit(event, 'search', 120);
      const term = normalizeCompany(search);
      if (term.length < 2) return [];
      // Prefix index keeps the most common autocomplete query inexpensive.
      const escaped = term.replace(/[\\%_]/g, '\\$&');
      const { rows } = await db().query("SELECT id,name FROM companies WHERE status='approved' AND normalized_name LIKE $1 ESCAPE '\\' ORDER BY CASE WHEN normalized_name LIKE $2 ESCAPE '\\' THEN 0 ELSE 1 END,similarity(normalized_name,$3) DESC,normalized_name LIMIT 20", [`%${escaped}%`,`${escaped}%`,term]);
      return rows;
    }
    if (path[0] === 'public' && path[1] === 'events' && path[2]) {
      const { rows } = await db().query("SELECT * FROM events WHERE slug=$1 AND status IN ('published','closed')", [path[2]]);
      const current = rows[0];
      if (!current) throw createError({ statusCode: 404, statusMessage: 'This event is unavailable.' });
      if (path.length === 3 && method === 'GET') {
        const [{ rows: count }, { rows: staff }] = await Promise.all([
          db().query("SELECT COALESCE(SUM(guest_count),0)::int AS seats FROM registrations WHERE event_id=$1 AND status IN ('confirmed','attended')", [current.id]),
          db().query('SELECT id,name,kind,team FROM staff WHERE active=true AND is_team_lead=false ORDER BY team,name'),
        ]);
        return { ...current, seats: count[0].seats, staff };
      }
      if (path[3] === 'register' && method === 'POST') {
        await rateLimit(event, 'register', 10);
        const input = registrationSchema.parse(await readBody(event));
        const client = await db().connect();
        try {
          await client.query('BEGIN');
          const { rows: locked } = await client.query('SELECT * FROM events WHERE id=$1 FOR UPDATE', [current.id]);
          const e = locked[0];
          const previous = await client.query('SELECT reference,status FROM registrations WHERE event_id=$1 AND idempotency_key=$2', [e.id,input.idempotency_key]);
          if (previous.rows[0]) { await client.query('COMMIT'); return previous.rows[0]; }
          const now = Date.now();
          if (e.status !== 'published' || (e.opens_at && +new Date(e.opens_at)>now) || (e.closes_at && +new Date(e.closes_at)<now) || +new Date(e.ends_at || e.starts_at)<now) throw createError({ statusCode: 409, statusMessage: 'Registration is currently closed.' });
          for (const field of e.required_fields) {
            const val = field === 'sales' ? input.sales_id : field === 'bdm' ? input.bdm_id : input[field as keyof typeof input];
            if (!val) throw createError({ statusCode: 400, statusMessage: `Please complete ${field}.` });
          }
          const requestedCountry=input.phone_country_iso as CountryCode;
          if(!isSupportedCountry(requestedCountry)) throw createError({statusCode:400,statusMessage:'Select a valid phone country.'});
          const parsedPhone=input.phone ? (input.phone.startsWith('+')?parsePhoneNumberFromString(input.phone):parsePhoneNumberFromString(input.phone,requestedCountry)) : undefined;
          if(input.phone&&(!parsedPhone||!parsedPhone.isValid())) throw createError({statusCode:400,statusMessage:'Enter a valid phone number for the selected country.'});
          const phoneCountryIso=(parsedPhone?.country||requestedCountry) as CountryCode;
          const phoneCountryCode=`+${parsedPhone?.countryCallingCode||getCountryCallingCode(phoneCountryIso)}`;
          const normalizedPhone=parsedPhone?.number||'';
          if (input.guest_count > e.max_guests) throw createError({ statusCode: 400, statusMessage: `Maximum ${e.max_guests} attendees per registration.` });
          for (const kind of ['sales','bdm'] as const) {
            if (input[`${kind}_id`]) {
              const match = await client.query('SELECT 1 FROM staff WHERE id=$1 AND kind=$2 AND active=true', [input[`${kind}_id`],kind]);
              if (!match.rowCount) throw createError({ statusCode: 400, statusMessage: 'Please select an active team member.' });
            }
          }
          const { rows: used } = await client.query("SELECT COALESCE(SUM(guest_count),0)::int AS n FROM registrations WHERE event_id=$1 AND status IN ('confirmed','attended')", [e.id]);
          const full = e.capacity && used[0].n + input.guest_count > e.capacity;
          if (full && !e.waitlist_enabled) throw createError({ statusCode: 409, statusMessage: 'There are not enough places available for your group.' });
          let companyId = null;
          if (input.company) {
            const company = await client.query("INSERT INTO companies(id,name,normalized_name) VALUES($1,$2,$3) ON CONFLICT(normalized_name) DO UPDATE SET normalized_name=EXCLUDED.normalized_name RETURNING id", [randomUUID(),input.company,normalizeCompany(input.company)]);
            companyId = company.rows[0].id;
          }
          const reference = 'PA-' + randomBytes(6).toString('hex').toUpperCase();
          const status = full ? 'waitlisted' : 'confirmed';
          await client.query('INSERT INTO registrations(id,reference,event_id,company_id,company_name,name,email,phone,phone_country_iso,phone_country_code,attendee_type,sales_id,bdm_id,guest_count,message,status,idempotency_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)', [randomUUID(),reference,e.id,companyId,input.company,input.name,input.email,normalizedPhone,phoneCountryIso,phoneCountryCode,input.attendee_type,input.sales_id,input.bdm_id,input.guest_count,input.message,status,input.idempotency_key]);
          await client.query('COMMIT');
          return { reference, status };
        } catch (err) { await client.query('ROLLBACK'); throw err; }
        finally { client.release(); }
      }
    }
    if (path[0] === 'admin') {
      const actor = await user(event);
      if (path[1] === 'reports') {
        await admin(event);
        if (path.length === 2 && method === 'GET') {
          const {rows}=await db().query(`SELECT p.id,p.slug,p.title,p.active,p.created_at,p.updated_at,COALESCE(json_agg(json_build_object('id',e.id,'title',e.title) ORDER BY e.starts_at DESC) FILTER(WHERE e.id IS NOT NULL),'[]') AS events FROM report_pages p LEFT JOIN report_page_events x ON x.report_page_id=p.id LEFT JOIN events e ON e.id=x.event_id GROUP BY p.id ORDER BY p.created_at DESC`);
          return rows;
        }
        if (path.length === 2 && method === 'POST') {
          const input=reportPageSchema.parse(await readBody(event));
          const id=randomUUID();
          const passwordHash=await hashPassword(input.password);
          const client=await db().connect();
          try {
            await client.query('BEGIN');
            const valid=await client.query('SELECT count(*)::int AS n FROM events WHERE id=ANY($1::uuid[])',[input.event_ids]);
            if(valid.rows[0].n!==new Set(input.event_ids).size) throw createError({statusCode:400,statusMessage:'Select valid events for this access page.'});
            await client.query('INSERT INTO report_pages(id,slug,title,password_hash,active,created_by) VALUES($1,$2,$3,$4,$5,$6)',[id,input.slug,input.title,passwordHash,input.active,actor.id]);
            for(const eventId of new Set(input.event_ids)) await client.query('INSERT INTO report_page_events(report_page_id,event_id) VALUES($1,$2)',[id,eventId]);
            await client.query('COMMIT');
            return {id,slug:input.slug};
          } catch(err){await client.query('ROLLBACK');throw err;} finally{client.release();}
        }
        if (path.length === 3 && method === 'PATCH') {
          const id=parseId(path[2]);
          const input=z.object({title:z.string().trim().min(3).max(150),slug:z.string().trim().min(3).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),password:z.string().max(200).optional(),event_ids:z.array(z.uuid()).min(1).max(100),active:z.boolean()}).parse(await readBody(event));
          const client=await db().connect();
          try {
            await client.query('BEGIN');
            const valid=await client.query('SELECT count(*)::int AS n FROM events WHERE id=ANY($1::uuid[])',[input.event_ids]);
            if(valid.rows[0].n!==new Set(input.event_ids).size) throw createError({statusCode:400,statusMessage:'Select valid events for this access page.'});
            const passwordHash=input.password?await hashPassword(input.password):null;
            const updated=await client.query('UPDATE report_pages SET slug=$2,title=$3,active=$4,password_hash=COALESCE($5,password_hash),updated_at=now() WHERE id=$1 RETURNING id',[id,input.slug,input.title,input.active,passwordHash]);
            if(!updated.rowCount) throw createError({statusCode:404,statusMessage:'Access page not found.'});
            await client.query('DELETE FROM report_page_events WHERE report_page_id=$1',[id]);
            for(const eventId of new Set(input.event_ids)) await client.query('INSERT INTO report_page_events(report_page_id,event_id) VALUES($1,$2)',[id,eventId]);
            if(input.password) await client.query('DELETE FROM report_sessions WHERE report_page_id=$1',[id]);
            await client.query('COMMIT');return {ok:true};
          } catch(err){await client.query('ROLLBACK');throw err;} finally{client.release();}
        }
        if (path.length === 3 && method === 'DELETE') {
          const removed=await db().query('DELETE FROM report_pages WHERE id=$1 RETURNING id',[parseId(path[2])]);
          if(!removed.rowCount) throw createError({statusCode:404,statusMessage:'Access page not found.'});
          return {ok:true};
        }
      }
      if (path[1] === 'events') {
        if (path.length === 2 && method === 'GET') {
          const { rows } = await db().query(`SELECT e.*,count(r.id)::int AS registrations,COALESCE(sum(r.guest_count) FILTER(WHERE r.status IN ('confirmed','attended')),0)::int AS seats FROM events e LEFT JOIN registrations r ON r.event_id=e.id WHERE ($1='admin' OR EXISTS(SELECT 1 FROM event_access a WHERE a.event_id=e.id AND a.user_id=$2)) GROUP BY e.id ORDER BY e.created_at DESC LIMIT 200`, [actor.role,actor.id]);
          return rows;
        }
        if (path.length === 2 && method === 'POST') {
          await admin(event);
          const body=await readBody(event);
          const input = eventSchema.parse(body);
          const id = randomUUID();
          const reportInput=body?.report_page?.enabled?z.object({enabled:z.literal(true),title:z.string().trim().min(3).max(150),slug:z.string().trim().min(3).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),password:z.string().min(8).max(200)}).parse(body.report_page):null;
          const client=await db().connect();
          try {
            await client.query('BEGIN');
            await client.query('INSERT INTO events(id,slug,title,description,venue,starts_at,ends_at,opens_at,closes_at,timezone,status,capacity,max_guests,waitlist_enabled,required_fields) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)', [id,input.slug,input.title,input.description,input.venue,input.starts_at,input.ends_at || null,input.opens_at || null,input.closes_at || null,input.timezone,input.status,input.capacity,input.max_guests,input.waitlist_enabled,JSON.stringify(input.required_fields)]);
            if(reportInput){const reportId=randomUUID();await client.query('INSERT INTO report_pages(id,slug,title,password_hash,created_by) VALUES($1,$2,$3,$4,$5)',[reportId,reportInput.slug,reportInput.title,await hashPassword(reportInput.password),actor.id]);await client.query('INSERT INTO report_page_events(report_page_id,event_id) VALUES($1,$2)',[reportId,id]);}
            await client.query('COMMIT');return { id,report_slug:reportInput?.slug||null };
          } catch(err){await client.query('ROLLBACK');throw err;} finally{client.release();}
        }
        if (path.length === 2 && method === 'DELETE') {
          await admin(event);
          return await removeEvents(idListSchema.parse(await readBody(event)));
        }
        const id = parseId(path[2]);
        await eventAccess(event, id, method !== 'GET');
        if (path.length === 3 && method === 'GET') {
          const [eventResult,staffResult] = await Promise.all([
            db().query("SELECT e.*,COALESCE((SELECT json_agg(json_build_object('id',p.id,'slug',p.slug,'title',p.title,'active',p.active) ORDER BY p.created_at DESC) FROM report_pages p JOIN report_page_events x ON x.report_page_id=p.id WHERE x.event_id=e.id),'[]') AS report_pages FROM events e WHERE e.id=$1", [id]),
            db().query('SELECT id,name,kind,team FROM staff WHERE active=true AND is_team_lead=false ORDER BY kind,team,name'),
          ]);
          if (!eventResult.rows[0]) throw createError({ statusCode: 404, statusMessage: 'Event not found.' });
          return { ...eventResult.rows[0], staff:staffResult.rows };
        }
        if (path.length === 3 && method === 'DELETE') {
          await admin(event);
          return await removeEvents([id]);
        }
        if (path.length === 3 && method === 'PUT') {
          const input = eventSchema.parse(await readBody(event));
          await db().query('UPDATE events SET slug=$2,title=$3,description=$4,venue=$5,starts_at=$6,ends_at=$7,opens_at=$8,closes_at=$9,timezone=$10,status=$11,capacity=$12,max_guests=$13,waitlist_enabled=$14,required_fields=$15,updated_at=now() WHERE id=$1', [id,input.slug,input.title,input.description,input.venue,input.starts_at,input.ends_at || null,input.opens_at || null,input.closes_at || null,input.timezone,input.status,input.capacity,input.max_guests,input.waitlist_enabled,JSON.stringify(input.required_fields)]);
          await db().query('INSERT INTO audit_log(user_id,event_id,action) VALUES($1,$2,$3)', [actor.id,id,'Event settings updated']);
          return { ok:true };
        }
        if (path[3] === 'entries' && method === 'GET') {
          const status = String(query.status || '');
          const params = [id,`%${search}%`, status];
          const where = "event_id=$1 AND (name ILIKE $2 OR email ILIKE $2 OR company_name ILIKE $2 OR reference ILIKE $2) AND ($3='' OR status=$3)";
          const [entries, total, stats] = await Promise.all([
            db().query(`SELECT * FROM registrations WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT $4 OFFSET $5`, [...params,take,(page-1)*take]),
            db().query(`SELECT count(*)::int AS n FROM registrations WHERE ${where}`, params),
            db().query("SELECT count(*)::int AS registrations,COALESCE(sum(guest_count) FILTER(WHERE status IN ('confirmed','attended')),0)::int AS seats,count(*) FILTER(WHERE status='waitlisted')::int AS waitlisted,count(*) FILTER(WHERE status='attended')::int AS attended FROM registrations WHERE event_id=$1", [id]),
          ]);
          return { entries:entries.rows, total:total.rows[0].n, page, stats:stats.rows[0] };
        }
        if (path[3] === 'export' && method === 'GET') {
          const { rows } = await db().query('SELECT reference,name,email,phone_country_iso,phone_country_code,phone,company_name,attendee_type,guest_count,status,created_at FROM registrations WHERE event_id=$1 ORDER BY created_at DESC LIMIT 10001', [id]);
          if (rows.length > 10000) throw createError({ statusCode: 413, statusMessage: 'Export exceeds 10,000 entries. Contact an administrator for a database export.' });
          setHeader(event,'Content-Type','text/csv; charset=utf-8');
          setHeader(event,'Content-Disposition','attachment; filename="registrations.csv"');
          const keys = ['reference','name','email','phone_country_iso','phone_country_code','phone','company_name','attendee_type','guest_count','status','created_at'];
          return '\uFEFF' + [keys.map(csvCell).join(','),...rows.map(r => keys.map(k=>csvCell(r[k])).join(','))].join('\r\n');
        }
        if (path[3] === 'activity' && method === 'GET') return (await db().query('SELECT a.action,a.details,a.created_at,u.name FROM audit_log a LEFT JOIN users u ON a.user_id=u.id WHERE a.event_id=$1 ORDER BY a.id DESC LIMIT 100',[id])).rows;
      }
      if (path[1] === 'entries' && method === 'DELETE') {
        const ids = path[2] ? [parseId(path[2])] : idListSchema.parse(await readBody(event));
        const found = await db().query('SELECT id,event_id,reference FROM registrations WHERE id=ANY($1::uuid[])', [ids]);
        if (found.rowCount !== ids.length) throw createError({statusCode:404,statusMessage:'One or more registrations no longer exist.'});
        const eventIds = [...new Set<string>(found.rows.map(row => row.event_id))];
        for (const eventId of eventIds) await eventAccess(event,eventId,true);
        const client = await db().connect();
        try {
          await client.query('BEGIN');
          const removed = await client.query('DELETE FROM registrations WHERE id=ANY($1::uuid[]) RETURNING event_id,reference', [ids]);
          for (const eventId of eventIds) {
            const references = removed.rows.filter(row => row.event_id === eventId).map(row => row.reference);
            await client.query('INSERT INTO audit_log(user_id,event_id,action,details) VALUES($1,$2,$3,$4)', [actor.id,eventId,references.length === 1 ? 'Registration deleted' : 'Registrations deleted',JSON.stringify({ count:references.length, references })]);
          }
          await client.query('COMMIT');
          return {ok:true,deleted:removed.rowCount};
        } catch(err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
      }
      if (path[1] === 'entries' && method === 'PATCH') {
        const id = parseId(path[2]);
        const input = adminRegistrationSchema.parse(await readBody(event));
        const found = await db().query('SELECT event_id FROM registrations WHERE id=$1',[id]);
        if (!found.rows[0]) throw createError({statusCode:404,statusMessage:'Entry not found.'});
        const eventId = found.rows[0].event_id;
        await eventAccess(event,eventId,true);
        const client = await db().connect();
        try {
          await client.query('BEGIN');
          const {rows: events} = await client.query('SELECT capacity,max_guests,required_fields FROM events WHERE id=$1 FOR UPDATE',[eventId]);
          const {rows: entries} = await client.query('SELECT * FROM registrations WHERE id=$1 FOR UPDATE',[id]);
          if (input.guest_count > events[0].max_guests) throw createError({statusCode:400,statusMessage:`Maximum ${events[0].max_guests} attendees per registration.`});
          for (const field of events[0].required_fields) {
            const value = field === 'company' ? input.company : field === 'sales' ? input.sales_id : field === 'bdm' ? input.bdm_id : input[field as keyof typeof input];
            if (!value) throw createError({statusCode:400,statusMessage:`Please complete ${field}.`});
          }
          const requestedCountry=input.phone_country_iso as CountryCode;
          if(!isSupportedCountry(requestedCountry)) throw createError({statusCode:400,statusMessage:'Select a valid phone country.'});
          const parsedPhone=input.phone ? (input.phone.startsWith('+')?parsePhoneNumberFromString(input.phone):parsePhoneNumberFromString(input.phone,requestedCountry)) : undefined;
          if(input.phone&&(!parsedPhone||!parsedPhone.isValid())) throw createError({statusCode:400,statusMessage:'Enter a valid phone number for the selected country.'});
          const phoneCountryIso=(parsedPhone?.country||requestedCountry) as CountryCode;
          const phoneCountryCode=`+${parsedPhone?.countryCallingCode||getCountryCallingCode(phoneCountryIso)}`;
          for (const kind of ['sales','bdm'] as const) {
            const staffId=input[`${kind}_id`];
            if (staffId) {
              const match=await client.query('SELECT 1 FROM staff WHERE id=$1 AND kind=$2 AND active=true AND is_team_lead=false',[staffId,kind]);
              if(!match.rowCount) throw createError({statusCode:400,statusMessage:`Select an active ${kind.toUpperCase()} representative.`});
            }
          }
          if (['confirmed','attended'].includes(input.status)) {
            const {rows: seats} = await client.query("SELECT COALESCE(sum(guest_count),0)::int AS n FROM registrations WHERE event_id=$1 AND id<>$2 AND status IN ('confirmed','attended')",[eventId,id]);
            if (events[0].capacity && seats[0].n + input.guest_count > events[0].capacity) throw createError({statusCode:409,statusMessage:'This change would exceed event capacity.'});
          }
          let companyId=null;
          if(input.company){const company=await client.query('INSERT INTO companies(id,name,normalized_name) VALUES($1,$2,$3) ON CONFLICT(normalized_name) DO UPDATE SET normalized_name=EXCLUDED.normalized_name RETURNING id',[randomUUID(),input.company,normalizeCompany(input.company)]);companyId=company.rows[0].id;}
          await client.query('UPDATE registrations SET name=$2,email=$3,phone=$4,phone_country_iso=$5,phone_country_code=$6,company_id=$7,company_name=$8,attendee_type=$9,sales_id=$10,bdm_id=$11,guest_count=$12,message=$13,status=$14,notes=$15,updated_at=now() WHERE id=$1',[id,input.name,input.email,parsedPhone?.number||'',phoneCountryIso,phoneCountryCode,companyId,input.company,input.attendee_type,input.sales_id,input.bdm_id,input.guest_count,input.message,input.status,input.notes]);
          await client.query('INSERT INTO audit_log(user_id,event_id,action,details) VALUES($1,$2,$3,$4)',[actor.id,eventId,'Registration updated',JSON.stringify({reference:entries[0].reference,from:entries[0].status,to:input.status})]);
          await client.query('COMMIT'); return {ok:true};
        } catch(err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
      }
      if (path[1] === 'companies') {
        await admin(event);
        if (method === 'GET') {
          const status = z.enum(['approved','pending','archived']).or(z.literal('')).parse(String(query.status || ''));
          const params = [`%${search}%`,status];
          const where = "name ILIKE $1 AND ($2='' OR status=$2)";
          const companySorts:Record<string,string>={name:'name',status:'status',created:'created_at'};
          const order=companySorts[String(query.sort)]||'created_at';
          const [list,total] = await Promise.all([db().query(`SELECT * FROM companies WHERE ${where} ORDER BY ${order} ${direction},id ${direction} LIMIT $3 OFFSET $4`,[...params,take,(page-1)*take]),db().query(`SELECT count(*)::int AS n FROM companies WHERE ${where}`,params)]);
          return {entries:list.rows,total:total.rows[0].n,page,take};
        }
        if (method === 'PATCH') {
          const id = parseId(path[2]);
          const input = z.object({status:z.enum(['approved','pending','archived'])}).parse(await readBody(event));
          await db().query('UPDATE companies SET status=$2 WHERE id=$1',[id,input.status]); return {ok:true};
        }
        if (method === 'POST') {
          const input = z.object({name:z.string().trim().min(2).max(200)}).parse(await readBody(event));
          await db().query("INSERT INTO companies(id,name,normalized_name,status) VALUES($1,$2,$3,'approved')",[randomUUID(),input.name,normalizeCompany(input.name)]); return {ok:true};
        }
      }
      if (path[1] === 'staff') {
        await admin(event);
        if (method === 'GET') {
          const kind=z.enum(['sales','bdm']).or(z.literal('')).parse(String(query.kind||''));
          const active=z.enum(['active','inactive']).or(z.literal('')).parse(String(query.active||''));
          const team=String(query.team||'').slice(0,100);
          const params=[`%${search}%`,kind,active,team];
          const where="(name ILIKE $1 OR team ILIKE $1) AND ($2='' OR kind=$2) AND ($3='' OR active=($3='active')) AND ($4='' OR team=$4)";
          const staffSorts:Record<string,string>={name:'name',kind:'kind',team:'team',status:'active'};
          const order=staffSorts[String(query.sort)]||'kind';
          const [list,total,teams]=await Promise.all([
            db().query(`SELECT * FROM staff WHERE ${where} ORDER BY ${order} ${direction},team,name LIMIT $5 OFFSET $6`,[...params,take,(page-1)*take]),
            db().query(`SELECT count(*)::int AS n FROM staff WHERE ${where}`,params),
            db().query("SELECT DISTINCT team FROM staff WHERE team<>'' ORDER BY team"),
          ]);
          return {entries:list.rows,total:total.rows[0].n,page,take,teams:teams.rows.map(row=>row.team)};
        }
        if (method === 'POST') {
          const input = z.object({name:z.string().trim().min(2).max(150),kind:z.enum(['sales','bdm']),team:z.string().max(100).default('')}).parse(await readBody(event));
          await db().query('INSERT INTO staff(id,name,kind,team) VALUES($1,$2,$3,$4)',[randomUUID(),input.name,input.kind,input.team]); return {ok:true};
        }
        if (method === 'PATCH') { const input=z.object({active:z.boolean()}).parse(await readBody(event)); await db().query('UPDATE staff SET active=$2 WHERE id=$1',[parseId(path[2]),input.active]); return {ok:true}; }
      }
    }
    throw createError({ statusCode: 404, statusMessage: 'Endpoint not found.' });
  } catch (err: any) {
    if (err instanceof z.ZodError) throw createError({ statusCode:400, statusMessage:'Please check the form fields.', data:err.issues.map(i=>({field:i.path.join('.'),message:i.message})) });
    if (err.code === '23505') throw createError({ statusCode:409, statusMessage: err.constraint === 'registration_active_email_idx' ? 'This email is already registered for this event.' : 'This record already exists. Please use a different value.' });
    if (err.statusCode) throw err;
    console.error('API operation failed', { code:err.code || 'unknown', method, path:path.slice(0,2).join('/') });
    throw createError({ statusCode:503, statusMessage:'Unable to complete this request. Please try again shortly.' });
  }
});
