import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useAuthStore } from '@/stores/authStore';
import { financeApi } from '@/services/api';

export const useFinanceNotices = defineStore('financeNotices', () => {
  const auth = useAuthStore();
  const items = ref([]), seen = ref([]), error = ref(false), ready = ref(false);
  const scope = computed(() => {
    if (!auth.effectiveFarmId || !auth.user?.user_id ||
        !(auth.isFinanceStaff || auth.isFarmAdmin || (auth.isInspecting && auth.inspectionVerified))) return '';
    return 'finance-read:' + auth.user.user_id + ':' + auth.effectiveFarmId;
  });
  const unread = item => item.status === 'PENDING' || !seen.value.includes(item.id);
  const count = computed(() => items.value.filter(unread).length);
  let version = 0;
  async function refresh() {
    if (!scope.value) return;
    const current = ++version;
    try {
      const { data } = await financeApi.notifications();
      if (current !== version) return;
      items.value = data;
      error.value = false;
    } catch {
      if (current === version) error.value = true;
    } finally {
      if (current === version) ready.value = true;
    }
  }
  function read(item) {
    if (!scope.value || item.status === 'PENDING' || !unread(item)) return;
    seen.value.push(item.id);
    try { localStorage.setItem(scope.value, JSON.stringify(seen.value)); } catch { /* session only */ }
  }
  const change = ref(0);
  async function listen(signal) {
    let since, retry = 1000, reconnecting = false;
    while (!signal.aborted) {
      try {
        const { data } = await financeApi.watchNotifications(since, signal);
        if (signal.aborted) return;
        if (!data?.version) throw Error("Missing notification cursor");
        if (since !== data.version || error.value) {
          if (since || reconnecting) change.value++;
          reconnecting = false;
          since = data.version;
          refresh();
        }
        retry = 1000;
      } catch (e) {
        if (signal.aborted || e.response?.status === 401) return;
        if (!reconnecting) refresh();
        await new Promise(resolve => setTimeout(resolve, retry));
        if (signal.aborted) return;
        retry = Math.min(15000, retry * 2);
        reconnecting = true;
        since = undefined;
      }
    }
  }
  watch([scope, () => auth.token], ([key,token], _, cleanup) => {
    version++;
    items.value = [];
    ready.value = error.value = false;
    seen.value = [];
    if (!key || !token) return;
    try {
      const ids = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(ids)) seen.value = ids;
    } catch { /* session only */ }
    const controller = new AbortController();
    cleanup(() => controller.abort());
    listen(controller.signal);
  }, { immediate: true });
  return { change, items, count, unread, read, refresh, error, ready };
});
