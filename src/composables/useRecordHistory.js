import { reactive, watch, onBeforeUnmount } from 'vue';
import { historyApi } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';

const defaults = { search: '', from: '', to: '', houseId: '' };

export function useRecordHistory(type, { extraFilters, getParams, getErrorMessage, getRefreshError } = {}) {
  const auth = useAuthStore();
  const initial = { ...defaults, ...extraFilters };
  const filters = reactive({ ...initial });
  const state = reactive({
    filters, ready: false, data: null, error: '', refreshError: '', loading: false, load,
    refresh() { return load(state.data?.page || 1, true); },
    clear() { Object.assign(filters, initial); return load(); },
  });
  let pending, timer;
  function cancel() {
    clearTimeout(timer);
    pending?.abort();
  }
  async function load(page = 1, preserve = false) {
    cancel();
    const retained = preserve && state.data;
    if (!retained) state.data = null;
    state.refreshError = '';
    state.error = '';
    state.loading = false;
    if (!auth.effectiveFarmId || !auth.isAuthenticated) return;
    if (filters.from && filters.to && filters.from > filters.to) {
      state.error = 'วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด';
      return;
    }
    const params = { page, size: 10, ...getParams?.() };
    for (const [key, value] of Object.entries(filters)) if (value) params[key] = value;
    pending = new AbortController();
    const { signal } = pending;
    state.loading = !retained;
    try {
      const { data } = await historyApi.list(type, params, signal);
      if (signal.aborted) return;
      if (retained) state.refreshError = getRefreshError?.(data, retained) || '';
      if (state.refreshError) {
        return;
      }
      if (page > 1 && page > data.totalPages) return load(Math.max(1, data.totalPages), preserve);
      state.data = data;
      state.ready = Array.isArray(data?.items);
    } catch (err) {
      if (signal.aborted) return;
      state.ready = false;
      const message = getErrorMessage?.(err) || err.response?.data?.message || 'โหลดประวัติไม่สำเร็จ';
      if (retained && ![401, 403].includes(err.response?.status)) {
        state.refreshError = message;
        return;
      }
      state.data = null;
      state.error = message;
    } finally {
      if (!signal.aborted) state.loading = false;
    }
  }
  watch(filters, () => {
    cancel();
    state.refreshError = '';
    state.data = null;
    state.error = '';
    state.loading = true;
    timer = setTimeout(() => load(), 250);
  }, { flush: 'sync' });
  watch(() => [auth.effectiveFarmId, auth.isAuthenticated], () => {
    state.ready = false;
    state.clear();
  }, { immediate: true, flush: 'sync' });
  onBeforeUnmount(cancel);
  return state;
}
