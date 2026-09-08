<script setup lang="ts">
defineProps<{field:any;event:any;salesGroups:any[]}>();
const form=defineModel<any>('form',{required:true});
</script>
<template>
  <div :class="['dynamic-field',`width-${field.width}`]">
    <fieldset v-if="field.type==='attendee_type'" class="type-options">
      <legend>{{field.label}}</legend>
      <label v-for="type in ['Broker','Individual','Client']" :key="type" :class="{selected:form.attendee_type===type}"><input v-model="form.attendee_type" type="radio" :value="type">{{type}}</label>
    </fieldset>
    <label v-else-if="field.type==='phone'">{{field.label}} <span v-if="field.required" class="required">*</span><RegistrationCountryPhoneInput v-model="form.phone" v-model:country="form.phone_country_iso" :required="field.required" /><small v-if="field.help" class="hint">{{field.help}}</small></label>
    <template v-else-if="field.type==='company'"><label>{{field.label}} <span v-if="field.required" class="required">*</span></label><RegistrationCompanyInput v-model="form.company" :required="field.required" /></template>
    <label v-else-if="field.type==='sales'">{{field.label}} <span v-if="field.required" class="required">*</span><select v-model="form.sales_id" :required="field.required"><option :value="null">Select</option><optgroup v-for="group in salesGroups" :key="group.team" :label="String(group.team)"><option v-for="member in group.members" :key="member.id" :value="member.id">{{member.name}}</option></optgroup></select></label>
    <label v-else-if="field.type==='bdm'">{{field.label}} <span v-if="field.required" class="required">*</span><select v-model="form.bdm_id" :required="field.required"><option :value="null">Select</option><option v-for="member in event.staff.filter((item:any)=>item.kind==='bdm')" :key="member.id" :value="member.id">{{member.name}}</option></select></label>
    <div v-else-if="field.type==='guest_count'" class="guest-field"><div><label for="guests">{{field.label}}</label><small v-if="field.help" class="hint">{{field.help}}</small></div><div class="stepper"><button type="button" :disabled="form.guest_count<=1" @click="form.guest_count--">−</button><input id="guests" v-model="form.guest_count" type="number" min="1" :max="event.max_guests" required><button type="button" :disabled="form.guest_count>=event.max_guests" @click="form.guest_count++">＋</button></div></div>
    <label v-else-if="field.key==='name'||field.key==='email'">{{field.label}} <span v-if="field.required" class="required">*</span><input v-model="form[field.key]" :type="field.type" :required="field.required" :placeholder="field.placeholder" :autocomplete="field.key==='name'?'name':'email'" maxlength="254"><small v-if="field.help" class="hint">{{field.help}}</small></label>
    <label v-else-if="field.key==='message'">{{field.label}} <span v-if="field.required" class="required">*</span><textarea v-model="form.message" :required="field.required" :placeholder="field.placeholder" rows="3" maxlength="2000"></textarea><small v-if="field.help" class="hint">{{field.help}}</small></label>
    <label v-else-if="field.type==='select'">{{field.label}} <span v-if="field.required" class="required">*</span><select v-model="form.custom_fields[field.key]" :required="field.required"><option value="">Select</option><option v-for="option in field.options" :key="option">{{option}}</option></select><small v-if="field.help" class="hint">{{field.help}}</small></label>
    <label v-else-if="field.type==='checkbox'" class="check custom-check"><input v-model="form.custom_fields[field.key]" type="checkbox" :required="field.required">{{field.label}} <span v-if="field.required" class="required">*</span></label>
    <label v-else>{{field.label}} <span v-if="field.required" class="required">*</span><textarea v-if="field.type==='textarea'" v-model="form.custom_fields[field.key]" :required="field.required" :placeholder="field.placeholder" rows="3" maxlength="2000"></textarea><input v-else v-model="form.custom_fields[field.key]" type="text" :required="field.required" :placeholder="field.placeholder" maxlength="2000"><small v-if="field.help" class="hint">{{field.help}}</small></label>
  </div>
</template>
