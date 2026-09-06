export default defineNuxtConfig({
  compatibilityDate: '2026-09-06',
  modules: ['@nuxt/eslint'],
  css: ['flag-icons/css/flag-icons.min.css', '~/assets/css/main.css'],
  devtools: { enabled: false },
  runtimeConfig: { databaseUrl: process.env.DATABASE_URL || '', public: {} },
  app: { head: { title: 'Prestige One · Events', meta: [{ name: 'description', content: 'Prestige One event registration and guest management.' }], link: [{ rel: 'icon', type: 'image/png', href: '/images/fav-black-v3.png' }] } },
  routeRules: { '/admin/**': { headers: { 'Cache-Control': 'no-store' } }, '/reports/**': { headers: { 'Cache-Control': 'no-store' } }, '/api/**': { headers: { 'Cache-Control': 'no-store' } } },
});
