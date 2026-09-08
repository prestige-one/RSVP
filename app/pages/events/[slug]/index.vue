<script setup lang="ts">
import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import type { CountryCode } from 'libphonenumber-js';
const route=useRoute();
const {data:event,error:loadError}=await useFetch<any>(`/api/public/events/${route.params.slug}`);
const {dateLabel,errorText}=usePlatform();
useHead({title:()=>event.value?`${event.value.title} · Prestige One`:'Event · Prestige One'});
const form=reactive<any>({name:'',email:'',phone:'',phone_country_iso:'AE',company:'',attendee_type:'Broker',guest_count:1,sales_id:null,bdm_id:null,message:'',custom_fields:{},website:''});
const busy=ref(false),error=ref(''),result=ref<any>(null);let idempotencyKey='';
const fields=computed<any[]>(()=>Array.isArray(event.value?.form_schema)?event.value.form_schema.filter((field:any)=>field.enabled):[]);
const closed=computed(()=>{const e=event.value;if(!e)return true;const now=Date.now();return e.status!=='published'||(e.opens_at&&new Date(e.opens_at).getTime()>now)||(e.closes_at&&new Date(e.closes_at).getTime()<now)||new Date(e.ends_at||e.starts_at).getTime()<now;});
const full=computed(()=>event.value?.capacity&&event.value.seats>=event.value.capacity);
const teamOrder=['HUSSEIN TEAM','SALAH TEAM','NURULLAH TEAM','ANDREEA PESCARUS'];
const salesGroups=computed(()=>{const members=(event.value?.staff||[]).filter((member:any)=>member.kind==='sales');return [...new Set<string>(members.map((member:any)=>String(member.team||'OTHER')))].sort((a,b)=>{const ai=teamOrder.indexOf(String(a)),bi=teamOrder.indexOf(String(b));return (ai<0?999:ai)-(bi<0?999:bi)||String(a).localeCompare(String(b));}).map(team=>({team,members:members.filter((member:any)=>(member.team||'OTHER')===team)}));});
function validate(){const phoneField=fields.value.find(field=>field.key==='phone');const phone=form.phone?(form.phone.startsWith('+')?parsePhoneNumberFromString(form.phone):parsePhoneNumberFromString(form.phone,form.phone_country_iso as CountryCode)):undefined;if(phoneField?.required&&(!phone||!phone.isValid())){error.value='Enter a valid phone number for the selected country.';return false;}return true;}
async function submit(){error.value='';if(!validate())return;busy.value=true;try{if(!idempotencyKey)idempotencyKey=crypto.randomUUID();result.value=await $fetch(`/api/public/events/${route.params.slug}/register`,{method:'POST',body:{...form,guest_count:Number(form.guest_count),idempotency_key:idempotencyKey,form_token:event.value.form_token}});}catch(cause){error.value=errorText(cause);}finally{busy.value=false;}}
const hero=computed(()=>event.value?.hero_image_url||'');
</script>

<template>
  <main class="public-page">
    <header class="public-header"><a class="brand" href="/" :style="{backgroundImage:`url('${event?.site?.logo_dark_url||'/images/prestigeone_logo_oneline_dark-hr.svg'}')`}" aria-label="Home"></a><span class="public-header-label">{{event?.site?.header_label||'EVENT REGISTRATION'}}</span></header>
    <div v-if="loadError" class="public-unavailable panel"><h1>Event unavailable</h1><p>This link may be incorrect or the event may not be published.</p></div>
    <div v-else-if="event" class="registration-layout">
      <section class="event-story" :style="{'--event-hero':`url('${hero}')`}">
        <p class="eyebrow">{{event.page_content?.invite_label||'YOU’RE INVITED'}}</p><h1>{{event.title}}</h1><div class="gold-rule"></div>
        <p class="event-description">{{event.description||'Join us for a Prestige One event. Reserve your place using the registration form.'}}</p>
        <div class="event-facts"><div class="event-fact"><span>◷</span><div><small>WHEN</small><strong>{{dateLabel(event.starts_at,event.timezone)}}</strong><small>{{event.timezone}}</small></div></div><div class="event-fact"><span>⌖</span><div><small>WHERE</small><strong>{{event.venue||'Venue to be announced'}}</strong></div></div><div class="event-fact"><span>♙</span><div><small>YOUR GROUP</small><strong>Up to {{event.max_guests}} {{event.max_guests===1?'attendee':'attendees'}}</strong></div></div></div>
        <div class="story-footer">{{event.site?.site_name||'PRESTIGE ONE'}}</div>
      </section>
      <section class="registration-panel">
        <div v-if="result" class="confirmation" role="status"><span class="success-mark">✓</span><p class="eyebrow">{{result.status==='waitlisted'?'ON THE WAITLIST':'REGISTRATION COMPLETE'}}</p><h2>{{result.status==='waitlisted'?(event.page_content?.waitlist_title||'You’re on the list.'):(event.page_content?.confirmation_title||'Your place is reserved.')}}</h2><p>{{result.status==='waitlisted'?(event.page_content?.waitlist_message||'Your request is saved on the waitlist.'):(event.page_content?.confirmation_message||'We look forward to welcoming you.')}}</p><div class="reference"><small>YOUR REFERENCE</small><strong>{{result.reference}}</strong></div><p v-if="result.email_status==='sent'" class="email-confirmed">Confirmation sent to {{form.email}}.</p><p v-else-if="event.confirmation_email_enabled" class="subtle">Your registration is saved. If the email does not arrive, contact the event team with your reference.</p></div>
        <div v-else-if="closed||(full&&!event.waitlist_enabled)" class="confirmation"><p class="eyebrow">{{full?'AT CAPACITY':'REGISTRATION UNAVAILABLE'}}</p><h2>{{full?'This event is full.':'Registration is closed.'}}</h2></div>
        <form v-else @submit.prevent="submit">
          <div class="form-heading"><p class="eyebrow">{{full?'JOIN THE WAITLIST':'RESERVE YOUR PLACE'}}</p><h2>{{event.page_content?.form_title||'Let’s get you registered.'}}</h2><p v-if="event.page_content?.form_intro" class="subtle">{{event.page_content.form_intro}}</p></div>
          <div class="honeypot" aria-hidden="true"><label>Leave this field empty<input v-model="form.website" name="rsvp-middle-name" tabindex="-1" autocomplete="one-time-code" data-1p-ignore="true" data-lpignore="true" maxlength="200"></label></div>
          <div class="dynamic-form-grid"><RegistrationDynamicField v-for="field in fields" :key="field.key" v-model:form="form" :field="field" :event="event" :sales-groups="salesGroups" /></div>
          <p v-if="error" class="alert" role="alert">{{error}}</p><button class="btn primary full submit-btn" :disabled="busy">{{busy?'Saving your registration…':full?'Join waitlist →':'Confirm registration →'}}</button>
        </form>
      </section>
    </div>
    <footer class="public-footer">© {{new Date().getFullYear()}} {{event?.site?.footer_text||'Prestige One'}}</footer>
  </main>
</template>
