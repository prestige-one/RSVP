import { z } from 'zod';

export const normalizeCompany = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
export const csvCell = (value: unknown) => {
  let text = String(value ?? '');
  if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};
const date = z.string().datetime({ offset: true });
const optionalDate = z.union([date, z.literal(''), z.null()]).optional();
export const eventSchema = z.object({
  title: z.string().trim().min(3).max(150), slug: z.string().min(3).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().max(5000).default(''), venue: z.string().max(200).default(''),
  starts_at: date, ends_at: optionalDate, opens_at: optionalDate, closes_at: optionalDate,
  timezone: z.string().refine(v => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; } }, 'Invalid timezone').default('Asia/Dubai'),
  status: z.enum(['draft','published','closed','archived']).default('draft'),
  capacity: z.number().int().positive().max(1000000).nullable().default(null),
  max_guests: z.number().int().min(1).max(50).default(5), waitlist_enabled: z.boolean().default(false),
  required_fields: z.array(z.enum(['phone','company','sales','bdm','message'])).default(['phone','company']),
}).refine(v => !v.ends_at || new Date(v.ends_at) > new Date(v.starts_at), 'End must be after start')
  .refine(v => !v.opens_at || !v.closes_at || new Date(v.closes_at) > new Date(v.opens_at), 'Registration close must be after open');
export const registrationSchema = z.object({
  name: z.string().trim().min(2).max(150), email: z.email().max(254).transform(v => v.toLowerCase().trim()),
  phone: z.string().trim().max(30).default(''), phone_country_iso:z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('AE'), company: z.string().trim().max(200).default(''),
  attendee_type: z.enum(['Broker','Individual','Client']), guest_count: z.number().int().min(1).max(50),
  sales_id: z.uuid().nullable().default(null), bdm_id: z.uuid().nullable().default(null),
  message: z.string().trim().max(2000).default(''), idempotency_key: z.uuid(),
});
export const adminRegistrationSchema = registrationSchema.omit({ idempotency_key:true }).extend({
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
