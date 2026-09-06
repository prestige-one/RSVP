import { describe,it,expect } from 'vitest';
import { normalizeCompany,csvCell,eventSchema,registrationSchema,adminRegistrationSchema,reportPageSchema } from '../../shared/schemas';
describe('Registration safeguards',()=>{
  it('normalizes companies without erasing their display name',()=>expect(normalizeCompany('  Acme   REALTY ')).toBe('acme realty'));
  it('protects exported spreadsheet cells against formulas',()=>{expect(csvCell('=SUM(A1)')).toBe('"\'=SUM(A1)"');expect(csvCell('A "name"')).toBe('"A ""name"""');});
  it('rejects invalid guest counts and unrecognized attendee types',()=>{const input={name:'Test Guest',email:'guest@example.com',guest_count:0,attendee_type:'Admin',idempotency_key:'ab'};expect(registrationSchema.safeParse(input).success).toBe(false);});
  it('rejects unsafe slugs and backwards event dates',()=>{expect(eventSchema.safeParse({title:'Event',slug:'../private',starts_at:'2026-10-01T10:00:00Z'}).success).toBe(false);expect(eventSchema.safeParse({title:'Event',slug:'event',starts_at:'2026-10-01T10:00:00Z',ends_at:'2026-10-01T09:00:00Z'}).success).toBe(false);});
  it('accepts valid registration and keeps custom companies',()=>{const r=registrationSchema.parse({name:'Test Guest',email:'guest@example.com',company:'New Company',guest_count:2,attendee_type:'Broker',idempotency_key:'f71a3aa4-cc35-45e2-99c9-6f1e26af809e'});expect(r.company).toBe('New Company');});
  it('validates complete admin registration edits',()=>{expect(adminRegistrationSchema.safeParse({name:'Updated Guest',email:'guest@example.com',phone:'',phone_country_iso:'AE',company:'Updated Realty',attendee_type:'Broker',guest_count:2,sales_id:null,bdm_id:null,message:'Dietary note',status:'confirmed',notes:'Checked by admin'}).success).toBe(true);expect(adminRegistrationSchema.safeParse({name:'X',email:'invalid',guest_count:0,status:'unknown'}).success).toBe(false);});
  it('requires safe report slugs, strong access codes and at least one event',()=>{expect(reportPageSchema.safeParse({title:'Team report',slug:'../report',password:'short',event_ids:[],active:true}).success).toBe(false);});
  it('accepts a valid protected report page',()=>{expect(reportPageSchema.safeParse({title:'Team report',slug:'team-report',password:'secure-code',event_ids:['f71a3aa4-cc35-45e2-99c9-6f1e26af809e'],active:true}).success).toBe(true);});
});
