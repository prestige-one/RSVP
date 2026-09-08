<script setup lang="ts">
const { toasts, dismissToast } = useAdminToast();
</script>

<template>
  <Teleport to="body">
    <div id="rsvp-admin-toast-region" class="rsvp-admin-toast-region" aria-live="polite" aria-atomic="false">
      <TransitionGroup name="rsvp-admin-toast">
        <div v-for="toast in toasts" :key="toast.id" :class="['rsvp-admin-toast-item', `rsvp-admin-toast-${toast.kind}`]" role="status">
          <span class="rsvp-admin-toast-mark" aria-hidden="true">{{ toast.kind === 'success' ? '✓' : toast.kind === 'error' ? '!' : 'i' }}</span>
          <p>{{ toast.message }}</p>
          <button type="button" aria-label="Dismiss notification" @click="dismissToast(toast.id)">×</button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
