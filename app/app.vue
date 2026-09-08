<script setup lang="ts">
const route=useRoute();
const site=useState<any>('site-settings',()=>null);
const publicRoute=computed(()=>!route.path.startsWith('/admin'));
const {data,execute}=await useFetch<any>('/api/public/settings',{key:'public-site-settings',immediate:publicRoute.value});
watchEffect(()=>{if(data.value)site.value=data.value;});
watch(publicRoute,value=>{if(value&&!data.value)execute();});
useHead(()=>{
  if(!publicRoute.value) return {};
  const scripts:any[]=[];
  const ga=site.value?.google_analytics_id;
  const gtm=site.value?.google_tag_manager_id;
  const pixel=site.value?.meta_pixel_id;
  if(gtm) scripts.push({key:'po-gtm-lib',src:`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`,async:true});
  if(ga) scripts.push({key:'po-ga-lib',src:`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`,async:true},{key:'po-ga-init',innerHTML:`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}');`});
  if(pixel) scripts.push({key:'po-meta-pixel',innerHTML:`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`});
  return {script:scripts};
});
</script>
<template><NuxtLayout><NuxtPage /></NuxtLayout></template>
