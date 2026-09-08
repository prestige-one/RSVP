import { z } from 'zod';

export const normalizeCompany = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
export const csvCell = (value: unknown) => {
  let text = String(value ?? '');
  if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};
const date = z.string().datetime({ offset: true });
const optionalDate = z.union([date, z.literal(''), z.null()]).optional();
const eventImageUrl = z.string().trim().min(1,'Add a background image for this event.').max(2000).refine(value => {
  if (/[\r\n"'()]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
},'Use an HTTPS image URL or a site path beginning with /.');
export const formFieldSchema = z.object({
  key: z.string().trim().min(1).max(60).regex(/^[a-z][a-z0-9_]*$/),
  type: z.enum(['text','email','phone','company','attendee_type','sales','bdm','guest_count','textarea','select','checkbox']),
  label: z.string().trim().min(1).max(120),
  enabled: z.boolean().default(true),
  required: z.boolean().default(false),
  placeholder: z.string().trim().max(160).default(''),
  help: z.string().trim().max(300).default(''),
  width: z.enum(['full','half']).default('full'),
  options: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
});
export const defaultFormSchema = [
  {key:'name',type:'text',label:'Full name',enabled:true,required:true,placeholder:'',help:'',width:'half',options:[]},
  {key:'email',type:'email',label:'Email address',enabled:true,required:true,placeholder:'',help:'',width:'half',options:[]},
  {key:'phone',type:'phone',label:'Phone number',enabled:true,required:true,placeholder:'',help:'',width:'full',options:[]},
  {key:'company',type:'company',label:'Company',enabled:true,required:true,placeholder:'',help:'',width:'full',options:[]},
  {key:'attendee_type',type:'attendee_type',label:'I’m registering as',enabled:true,required:true,placeholder:'',help:'',width:'full',options:[]},
  {key:'sales',type:'sales',label:'Sales representative',enabled:false,required:false,placeholder:'',help:'',width:'half',options:[]},
  {key:'bdm',type:'bdm',label:'BDM representative',enabled:false,required:false,placeholder:'',help:'',width:'half',options:[]},
  {key:'guest_count',type:'guest_count',label:'Number of attendees',enabled:true,required:true,placeholder:'',help:'Include yourself in the total.',width:'full',options:[]},
  {key:'message',type:'textarea',label:'Anything we should know?',enabled:false,required:false,placeholder:'',help:'',width:'full',options:[]},
] as const;
const defaultPageContent={invite_label:'YOU’RE INVITED',form_title:'Let’s get you registered.',form_intro:'',confirmation_title:'Your place is reserved.',confirmation_message:'We look forward to welcoming you.',waitlist_title:'You’re on the list.',waitlist_message:'Your request is saved on the waitlist.'};
export const pageContentSchema = z.object({
  invite_label: z.string().trim().max(80).default('YOU’RE INVITED'),
  form_title: z.string().trim().max(150).default('Let’s get you registered.'),
  form_intro: z.string().trim().max(500).default(''),
  confirmation_title: z.string().trim().max(150).default('Your place is reserved.'),
  confirmation_message: z.string().trim().max(1000).default('We look forward to welcoming you.'),
  waitlist_title: z.string().trim().max(150).default('You’re on the list.'),
  waitlist_message: z.string().trim().max(1000).default('Your request is saved on the waitlist.'),
}).default(defaultPageContent);
export const eventSchema = z.object({
  title: z.string().trim().min(3).max(150), slug: z.string().min(3).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().max(5000).default(''), venue: z.string().max(200).default(''),
  starts_at: date, ends_at: optionalDate, opens_at: optionalDate, closes_at: optionalDate,
  timezone: z.string().refine(v => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; } }, 'Invalid timezone').default('Asia/Dubai'),
  status: z.enum(['draft','published','closed','archived']).default('draft'),
  capacity: z.number().int().positive().max(1000000).nullable().default(null),
  max_guests: z.number().int().min(1).max(50).default(5), waitlist_enabled: z.boolean().default(false),
  required_fields: z.array(z.enum(['phone','company','sales','bdm','message'])).default(['phone','company']),
  qr_enabled: z.boolean().default(false), confirmation_email_enabled: z.boolean().default(true),
  hero_image_url: eventImageUrl, page_content: pageContentSchema,
  form_schema: z.array(formFieldSchema).min(2).max(30).superRefine((fields,ctx) => {
    const keys = fields.map(field => field.key);
    if (new Set(keys).size !== keys.length) ctx.addIssue({code:'custom',message:'Form field keys must be unique.'});
    for (const requiredKey of ['name','email']) {
      const field=fields.find(entry=>entry.key===requiredKey);
      if(!field?.enabled||!field.required) ctx.addIssue({code:'custom',message:`${requiredKey} must remain enabled and required.`});
    }
    fields.forEach((field,index)=>{
      if(field.type==='select'&&field.options.length<2) ctx.addIssue({code:'custom',path:[index,'options'],message:'Select fields need at least two options.'});
      if(field.key.startsWith('custom_')&&!['text','textarea','select','checkbox'].includes(field.type)) ctx.addIssue({code:'custom',path:[index,'type'],message:'Unsupported custom field type.'});
    });
  }).default(defaultFormSchema.map(field=>({...field,options:[...field.options]}))),
}).refine(v => !v.ends_at || new Date(v.ends_at) > new Date(v.starts_at), 'End must be after start')
  .refine(v => !v.opens_at || !v.closes_at || new Date(v.closes_at) > new Date(v.opens_at), 'Registration close must be after open');
export const registrationSchema = z.object({
  name: z.string().trim().min(2).max(150), email: z.email().max(254).transform(v => v.toLowerCase().trim()),
  phone: z.string().trim().max(30).default(''), phone_country_iso:z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('AE'), company: z.string().trim().max(200).default(''),
  attendee_type: z.enum(['Broker','Individual','Client']), guest_count: z.number().int().min(1).max(50),
  sales_id: z.uuid().nullable().default(null), bdm_id: z.uuid().nullable().default(null),
  message: z.string().trim().max(2000).default(''), idempotency_key: z.uuid(),
  custom_fields: z.record(z.string(),z.union([z.string().max(2000),z.boolean()])).default({}),
  form_token: z.string().min(20).max(2000), website: z.string().max(0).default(''),
});
export const adminRegistrationSchema = registrationSchema.omit({ idempotency_key:true,form_token:true,website:true }).extend({
  status: z.enum(['confirmed','waitlisted','cancelled','attended']),
  notes: z.string().trim().max(3000).default(''),
});
export const reportPageSchema = z.object({
  title: z.string().trim().min(3).max(150),
  slug: z.string().trim().min(3).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  password: z.string().min(8).max(200),
  event_ids: z.array(z.uuid()).min(1).max(100),
  active: z.boolean().default(true),
});
export const appSettingsSchema = z.object({
  site_name:z.string().trim().min(2).max(120), header_label:z.string().trim().max(80), footer_text:z.string().trim().max(200),
  default_hero_image_url:z.string().trim().max(2000), logo_dark_url:z.string().trim().max(2000), logo_light_url:z.string().trim().max(2000),
  email_from_name:z.string().trim().min(2).max(120), email_from_address:z.union([z.literal(''),z.email().max(254)]),
  google_tag_manager_id:z.union([z.literal(''),z.string().trim().regex(/^GTM-[A-Z0-9]+$/)]),
  google_analytics_id:z.union([z.literal(''),z.string().trim().regex(/^G-[A-Z0-9]+$/)]),
  meta_pixel_id:z.union([z.literal(''),z.string().trim().regex(/^\d{5,30}$/)]),
  spam_min_seconds:z.number().int().min(1).max(30),
});
