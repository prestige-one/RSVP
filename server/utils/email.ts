import nodemailer from 'nodemailer';
import QRCode from 'qrcode';

type ConfirmationInput={
  registrationId:string;email:string;name:string;reference:string;status:string;guestCount:number;
  eventTitle:string;startsAt:string;venue:string;timezone:string;qrEnabled:boolean;ticketToken:string;manageToken:string;
};
let transporter:ReturnType<typeof nodemailer.createTransport>|null=null;
const escapeHtml=(value:unknown)=>String(value??'').replace(/[&<>"']/g,char=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[char]!));

function mailer(){
  if(transporter) return transporter;
  if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS) return null;
  transporter=nodemailer.createTransport({
    host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==='true',
    auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},pool:true,maxConnections:3,maxMessages:100,
  });
  return transporter;
}

export async function sendSmtpTest(recipient:string) {
  const settings=await getAppSettings();
  const client=mailer();
  if(!client) return {status:'not-configured' as const};
  const fromAddress=settings.email_from_address||process.env.SMTP_FROM_EMAIL||process.env.SMTP_USER!;
  try {
    await client.sendMail({
      from:{name:settings.email_from_name||process.env.SMTP_FROM_NAME||settings.site_name,address:fromAddress},
      to:recipient,
      subject:`${settings.site_name} SMTP test`,
      html:`<div style="font-family:Arial,sans-serif;color:#142638"><h2>SMTP is working</h2><p>This test email was sent from the RSVP platform settings page.</p></div>`,
    });
    return {status:'sent' as const};
  } catch(error) {
    const message=error instanceof Error?error.message:'Email delivery failed';
    console.error('SMTP test failed:',message);
    return {status:'failed' as const,error:message.slice(0,300)};
  }
}

export async function sendRegistrationConfirmation(input:ConfirmationInput) {
  const settings=await getAppSettings();
  const client=mailer();
  if(!client){
    await db().query("UPDATE registrations SET email_status='skipped' WHERE id=$1",[input.registrationId]);
    await db().query("INSERT INTO email_log(registration_id,kind,recipient,status,error_message) VALUES($1,'confirmation',$2,'skipped','SMTP is not configured')",[input.registrationId,input.email]);
    return {status:'skipped'};
  }
  const baseUrl=(process.env.APP_BASE_URL||'').replace(/\/$/,'');
  const manageUrl=baseUrl?`${baseUrl}/registration/${encodeURIComponent(input.manageToken)}`:'';
  const ticketUrl=baseUrl?`${baseUrl}/tickets/${encodeURIComponent(input.ticketToken)}`:input.ticketToken;
  const includeQr=input.qrEnabled&&input.status==='confirmed';
  const qr=includeQr?await QRCode.toBuffer(ticketUrl,{type:'png',width:520,margin:2,errorCorrectionLevel:'M'}):null;
  const when=new Intl.DateTimeFormat('en-GB',{dateStyle:'full',timeStyle:'short',timeZone:input.timezone}).format(new Date(input.startsAt));
  const statusTitle=input.status==='waitlisted'?'You are on the waitlist':'Your registration is confirmed';
  const html=`<!doctype html><html><body style="margin:0;background:#f3f5f6;font-family:Arial,sans-serif;color:#142638"><table role="presentation" width="100%"><tr><td align="center" style="padding:30px 14px"><table role="presentation" width="100%" style="max-width:600px;background:#fff;border-radius:12px;overflow:hidden"><tr><td style="background:#0d2132;color:#fff;padding:30px"><div style="color:#c9a969;font-size:12px;letter-spacing:2px">${escapeHtml(settings.site_name).toUpperCase()}</div><h1 style="margin:12px 0 0;font-size:28px">${escapeHtml(input.eventTitle)}</h1></td></tr><tr><td style="padding:34px"><p style="color:#977230;font-size:12px;letter-spacing:1px">${statusTitle.toUpperCase()}</p><h2 style="font-size:24px">Hello ${escapeHtml(input.name)},</h2><p>Your reference is <strong>${escapeHtml(input.reference)}</strong>.</p><p><strong>${escapeHtml(when)}</strong><br>${escapeHtml(input.venue||'Venue to be announced')}<br>${input.guestCount} attendee${input.guestCount===1?'':'s'}</p>${qr?'<p style="text-align:center;margin:30px 0"><img src="cid:prestige-ticket-qr" width="240" height="240" alt="Registration QR code"></p><p style="text-align:center">Present this QR code at the entrance.</p>':''}${manageUrl?`<p style="text-align:center;margin-top:28px"><a href="${escapeHtml(manageUrl)}" style="display:inline-block;background:#0d2132;color:#fff;padding:13px 22px;border-radius:6px;text-decoration:none">View or cancel registration</a></p>`:''}</td></tr></table></td></tr></table></body></html>`;
  const fromAddress=settings.email_from_address||process.env.SMTP_FROM_EMAIL||process.env.SMTP_USER!;
  try{
    await client.sendMail({from:{name:settings.email_from_name||process.env.SMTP_FROM_NAME||settings.site_name,address:fromAddress},to:input.email,subject:`${statusTitle} — ${input.eventTitle}`,html,attachments:qr?[{filename:'registration-qr.png',content:qr,cid:'prestige-ticket-qr'}]:[]});
    await db().query("UPDATE registrations SET email_status='sent',email_sent_at=now() WHERE id=$1",[input.registrationId]);
    await db().query("INSERT INTO email_log(registration_id,kind,recipient,status) VALUES($1,'confirmation',$2,'sent')",[input.registrationId,input.email]);
    return {status:'sent'};
  }catch(error){
    const message=error instanceof Error?error.message:'Email delivery failed';
    await db().query("UPDATE registrations SET email_status='failed' WHERE id=$1",[input.registrationId]);
    await db().query("INSERT INTO email_log(registration_id,kind,recipient,status,error_message) VALUES($1,'confirmation',$2,'failed',$3)",[input.registrationId,input.email,message.slice(0,1000)]);
    console.error('Registration email failed:',message);
    return {status:'failed'};
  }
}
