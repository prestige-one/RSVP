import { createHmac,timingSafeEqual } from 'node:crypto';

function formSecret() {
  return process.env.FORM_SIGNING_SECRET||process.env.NUXT_SESSION_PASSWORD||process.env.SMTP_PASS||'development-only-form-secret';
}
export function createFormToken(eventId:string) {
  const payload=Buffer.from(JSON.stringify({eventId,issuedAt:Date.now()})).toString('base64url');
  const signature=createHmac('sha256',formSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}
export function verifyFormToken(token:string,eventId:string,minSeconds:number) {
  const [payload,signature]=token.split('.');
  if(!payload||!signature) return false;
  const expected=createHmac('sha256',formSecret()).update(payload).digest();
  const supplied=Buffer.from(signature,'base64url');
  if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied)) return false;
  try {
    const parsed=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
    const age=Date.now()-Number(parsed.issuedAt);
    return parsed.eventId===eventId&&age>=minSeconds*1000&&age<=2*60*60*1000;
  } catch { return false; }
}
