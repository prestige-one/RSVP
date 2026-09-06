<script setup lang="ts">
import { getCountries, getCountryCallingCode } from 'libphonenumber-js/min';
defineProps<{ required?: boolean; disabled?: boolean }>();
const phone = defineModel<string>({ default: '' });
const country = defineModel<string>('country', { default: 'AE' });
const names = new Intl.DisplayNames(['en'], { type: 'region' });
const countries = getCountries().map(code => ({ code, name:names.of(code)||code, callingCode:`+${getCountryCallingCode(code)}` })).sort((a,b) => a.name.localeCompare(b.name));
const selected = computed(() => countries.find(item => item.code === country.value) || countries.find(item => item.code === 'AE')!);
</script>

<template>
  <div class="country-phone-input">
    <div class="country-select-wrap">
      <span :class="['fi', `fi-${selected.code.toLowerCase()}`, 'selected-flag']" aria-hidden="true" />
      <span class="selected-code">{{selected.callingCode}}</span>
      <select v-model="country" aria-label="Country calling code" :disabled="disabled">
        <option v-for="item in countries" :key="item.code" :value="item.code">{{item.code}} — {{item.name}} ({{item.callingCode}})</option>
      </select>
    </div>
    <input v-model="phone" type="tel" inputmode="tel" autocomplete="tel-national" :required="required" :disabled="disabled" maxlength="30">
  </div>
</template>
