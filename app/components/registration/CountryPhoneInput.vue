<script setup lang="ts">
import { getCountries, getCountryCallingCode } from 'libphonenumber-js/min';
defineProps<{ required?: boolean; disabled?: boolean }>();
const phone = defineModel<string>({ default: '' });
const country = defineModel<string>('country', { default: 'AE' });
const hydrated=ref(false);
const names=import.meta.client?new Intl.DisplayNames(['en'],{type:'region'}):null;
const countryFlag=(code:string)=>code.toUpperCase().replace(/[A-Z]/g,letter=>String.fromCodePoint(letter.charCodeAt(0)+127397));
const countries=getCountries().map(code=>({code,callingCode:`+${getCountryCallingCode(code)}`,flag:countryFlag(code)})).sort((a,b)=>a.code.localeCompare(b.code));
const countryName=(code:string)=>hydrated.value?(names?.of(code)||code):code;
const selected = computed(() => countries.find(item => item.code === country.value) || countries.find(item => item.code === 'AE')!);
onMounted(()=>{hydrated.value=true;});
</script>

<template>
  <div class="country-phone-input">
    <div class="country-select-wrap">
      <span :class="['fi', `fi-${selected.code.toLowerCase()}`, 'selected-flag']" aria-hidden="true" />
      <span class="selected-code">{{selected.callingCode}}</span>
      <select v-model="country" aria-label="Country calling code" :disabled="disabled">
        <option v-for="item in countries" :key="item.code" :value="item.code">{{item.flag}} {{countryName(item.code)}} · {{item.callingCode}}</option>
      </select>
    </div>
    <input v-model="phone" type="tel" inputmode="tel" autocomplete="tel-national" :required="required" :disabled="disabled" maxlength="30">
  </div>
</template>
