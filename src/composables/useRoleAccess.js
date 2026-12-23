import { computed } from 'vue';
import { useAuthStore } from '@/stores/authStore';

export function useRoleAccess() {
  const auth = useAuthStore();

  const canViewSummary = computed(() => auth.isSuperAdmin || auth.isFarmAdmin);

  const canManageUser = computed(() => auth.isSuperAdmin || auth.isFarmAdmin);

  const canManageHouse = computed(() => auth.isSuperAdmin || auth.isFarmAdmin);

  const canCreateHouse = computed(() => canManageHouse.value || auth.isFarmStaff);

  const hasRole = (...roles) => roles.includes(auth.userRole);

  return { canViewSummary, canManageUser, canManageHouse, canCreateHouse, hasRole };
}