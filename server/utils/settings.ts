import type { H3Event } from 'h3';
import { appSettingsSchema } from '../../shared/schemas';

export type AppSettings = ReturnType<typeof appSettingsSchema.parse>;
let settingsCache: { value:AppSettings; expires:number } | null = null;

export async function getAppSettings():Promise<AppSettings> {
  if(settingsCache&&settingsCache.expires>Date.now()) return settingsCache.value;
  const {rows}=await db().query('SELECT site_name,header_label,footer_text,default_hero_image_url,logo_dark_url,logo_light_url,email_from_name,email_from_address,google_tag_manager_id,google_analytics_id,meta_pixel_id,spam_min_seconds FROM app_settings WHERE singleton=true');
  const value=appSettingsSchema.parse(rows[0]||{
    site_name:'Prestige One',header_label:'EVENT REGISTRATION',footer_text:'Prestige One',default_hero_image_url:'/images/sanct-foot.webp',logo_dark_url:'/images/prestigeone_logo_oneline_dark-hr.svg',logo_light_url:'/images/prestigeone_logo_oneline_white.svg',email_from_name:'Prestige One Events',email_from_address:'',google_tag_manager_id:'',google_analytics_id:'',meta_pixel_id:'',spam_min_seconds:3,
  });
  settingsCache={value,expires:Date.now()+60_000};
  return value;
}

export function publicSettings(settings:AppSettings) {
  const {email_from_name:_,email_from_address:__,spam_min_seconds:___,default_hero_image_url:____,...safe}=settings;
  return safe;
}

export async function updateAppSettings(event:H3Event,input:unknown) {
  const actor=await admin(event);
  const value=appSettingsSchema.parse(input);
  await db().query(`UPDATE app_settings SET site_name=$1,header_label=$2,footer_text=$3,default_hero_image_url=$4,logo_dark_url=$5,logo_light_url=$6,email_from_name=$7,email_from_address=$8,google_tag_manager_id=$9,google_analytics_id=$10,meta_pixel_id=$11,spam_min_seconds=$12,updated_at=now(),updated_by=$13 WHERE singleton=true`,[
    value.site_name,value.header_label,value.footer_text,value.default_hero_image_url,value.logo_dark_url,value.logo_light_url,value.email_from_name,value.email_from_address,value.google_tag_manager_id,value.google_analytics_id,value.meta_pixel_id,value.spam_min_seconds,actor.id,
  ]);
  settingsCache=null;
  return value;
}

export function smtpStatus() {
  return {
    configured:Boolean(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS),
    host:process.env.SMTP_HOST||'smtp-relay.brevo.com',
    port:Number(process.env.SMTP_PORT||587),
    userConfigured:Boolean(process.env.SMTP_USER),
    passwordConfigured:Boolean(process.env.SMTP_PASS),
    baseUrlConfigured:Boolean(process.env.APP_BASE_URL),
  };
}
