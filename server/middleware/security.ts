export default defineEventHandler(event => {
  setHeader(event, 'X-Content-Type-Options', 'nosniff');
  setHeader(event, 'Referrer-Policy', 'strict-origin-when-cross-origin');
  setHeader(event, 'X-Frame-Options', 'DENY');
  if (event.path.startsWith('/api/') && !['GET','HEAD','OPTIONS'].includes(event.method)) {
    const origin = getHeader(event, 'origin');
    if (!origin || origin !== getRequestURL(event).origin) throw createError({ statusCode: 403, statusMessage: 'Invalid request origin.' });
    if (!(getHeader(event, 'content-type') || '').startsWith('application/json')) throw createError({ statusCode: 415, statusMessage: 'JSON request required.' });
    const requestPath=getRequestURL(event).pathname;
    const bodyLimit=requestPath==='/api/admin/companies/import'?2_000_000:65_536;
    if (Number(getHeader(event, 'content-length') || 0) > bodyLimit) throw createError({ statusCode:413,statusMessage:'Request too large.' });
  }
});
