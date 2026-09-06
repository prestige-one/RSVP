export default defineNuxtRouteMiddleware(async () => {
  const { profile } = usePlatform();
  try { profile.value = await useRequestFetch()<NonNullable<typeof profile.value>>('/api/auth/me'); }
  catch { return navigateTo('/admin/login'); }
});
