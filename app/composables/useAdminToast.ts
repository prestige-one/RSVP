export type RsvpAdminToastKind = 'success' | 'error' | 'info';

type RsvpAdminToast = {
  id: number;
  message: string;
  kind: RsvpAdminToastKind;
};

let rsvpToastSequence = 0;

export function useAdminToast() {
  const toasts = useState<RsvpAdminToast[]>('rsvp-admin-toasts', () => []);

  function dismissToast(id: number) {
    toasts.value = toasts.value.filter(toast => toast.id !== id);
  }

  function showToast(message: string, kind: RsvpAdminToastKind = 'success', duration = 4200) {
    const id = ++rsvpToastSequence;
    toasts.value = [...toasts.value, { id, message, kind }].slice(-4);
    if (import.meta.client && duration > 0) window.setTimeout(() => dismissToast(id), duration);
    return id;
  }

  return { toasts, showToast, dismissToast };
}
