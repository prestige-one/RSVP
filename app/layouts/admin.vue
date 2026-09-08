<script setup lang="ts">
const {profile}=usePlatform();
async function logout(){ await $fetch('/api/auth/logout',{method:'POST',body:{}});profile.value=null;await navigateTo('/admin/login'); }
</script>
<template>
  <div class="workspace">
    <aside class="sidebar">
      <NuxtLink to="/admin" class="brand brand-image-link" aria-label="Prestige One events dashboard"><img class="brand-logo admin-brand-logo" src="/images/prestigeone_logo_oneline_white.svg" alt="" width="317" height="102"></NuxtLink>
      <p class="nav-caption">WORKSPACE</p>
      <nav aria-label="Main navigation">
        <NuxtLink to="/admin" class="nav-link">◫ <span>Events</span></NuxtLink>
        <NuxtLink to="/admin/check-in" class="nav-link">⌗ <span>Check-in</span></NuxtLink>
        <NuxtLink v-if="profile?.role==='admin'" to="/admin/companies" class="nav-link">▦ <span>Companies</span></NuxtLink>
        <NuxtLink v-if="profile?.role==='admin'" to="/admin/team" class="nav-link">♙ <span>Sales & BDM</span></NuxtLink>
        <NuxtLink v-if="profile?.role==='admin'" to="/admin/reports" class="nav-link">▤ <span>Team access</span></NuxtLink>
        <NuxtLink v-if="profile?.role==='admin'" to="/admin/settings" class="nav-link">⚙ <span>Settings</span></NuxtLink>
      </nav>
      <button class="icon-btn mobile-logout" aria-label="Sign out" title="Sign out" @click="logout">↗</button>
      <div class="sidebar-bottom"><span class="avatar">{{profile?.name?.slice(0,1)}}</span><div>{{profile?.name}}<small>{{profile?.role}}</small></div><button class="icon-btn" aria-label="Sign out" @click="logout">↗</button></div>
    </aside>
    <main class="main"><div class="workspace-top"><span>Prestige One</span><span class="subtle">Event workspace</span></div><slot /></main>
    <AdminToastViewport />
  </div>
</template>
