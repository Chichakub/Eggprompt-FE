import axios from "axios";
import { useAuthStore } from "@/stores/authStore";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || import.meta.env.BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const publicAuthPaths = [
    "/auth/login",
    "/auth/register",
    "/auth/forgot-password",
    "/auth/reset-password",
    "/auth/verify-email",
    "/auth/resend-verification",
  ];

  if (publicAuthPaths.some((path) => config.url?.endsWith(path))) {
    return config;
  }
  const auth = useAuthStore();
  if (auth.isInspecting && (!config.method || config.method.toLowerCase() === 'get')
      && /(?:admin\/users|v1\/houses|v1\/flocks|v1\/egg-production)(?:[/?]|$)/.test(config.url || '')) {
    config.params = { ...config.params, farmId: auth.effectiveFarmId };
  }
  const token =
    auth.token ||
    localStorage.getItem("token") ||
    sessionStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    if (auth.inspectionVerified && auth.currentFarmId) {
      config.headers.set('X-Farm-Id', auth.currentFarmId);
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    const isPublicAuthCall =
      url.includes("/auth/login") ||
      url.includes("/auth/register") ||
      url.includes("/auth/forgot-password") ||
      url.includes("/auth/reset-password");

    const auth = useAuthStore();
    const requestAuthorization = error.config?.headers?.Authorization;
    // A response from a previous session must not invalidate a newer login.
    if (status === 401 && !isPublicAuthCall && auth.token
        && requestAuthorization === `Bearer ${auth.token}`) {
      auth.clearLoginSession();
      const loginPath = `${import.meta.env.BASE_URL}login`;
      if (window.location.pathname !== loginPath) {
        window.location.href = loginPath;
      }
    }
    return Promise.reject(error);
  },
);

export const authApi = {
  setupStatus: () => api.get("api/v1/farm-setup"),
  myFarm: () => api.get("api/v1/farms/me"),
  login: (payload) => api.post("api/v1/auth/login", payload),
  register: (payload) =>
    api.post("api/v1/auth/register", payload, {
      timeout: 15000,
    }),
  verifyEmail: (payload) => api.post("api/v1/auth/verify-email", payload, { timeout: 15000 }),
  resendVerification: (payload) => api.post("api/v1/auth/resend-verification", payload, { timeout: 15000 }),
  me: () => api.get("api/v1/auth/me"),
  logout: () => api.post("api/v1/auth/logout"),

  forgotPassword: (payload) =>
    api.post("api/v1/auth/forgot-password", payload, {
      timeout: 30000,
    }),

  resetPassword: (payload) =>
    api.post("api/v1/auth/reset-password", payload, {
      timeout: 15000,
    }),

  // PUT /v1/users/me — แก้ไขข้อมูลส่วนตัว
  updateMe: (payload) =>
    api.put("api/v1/users/me", payload, {
      timeout: 15000,
    }),

  changePassword: (payload) =>
    api.post("api/v1/auth/change-password", payload, {
    timeout: 15000,
  }),
};
export const userManagementApi = {
  reissueTemporaryPassword: (id) => api.post(`api/v1/admin/users/${id}/temporary-password`),
  list: (params) => api.get('api/v1/admin/users', { params }),
  create: (payload) => api.post('api/v1/admin/users', payload),
  update: (id, payload) => api.put(`api/v1/admin/users/${id}`, payload),
  remove: (id) => api.delete(`api/v1/admin/users/${id}`),
};

export const adminFarmApi = {
  list: (params) => api.get('api/v1/admin/farms', { params }),
  summary: () => api.get('api/v1/admin/farms/summary'),
  detail: (id) => api.get(`api/v1/admin/farms/${encodeURIComponent(id)}`),
};

export const farmApi = {
  updateAsAdmin: (id, payload) => api.put(`api/v1/admin/farms/${encodeURIComponent(id)}`, payload),
  updateOwn: (payload) => api.put("api/v1/farms/me", payload),
  create: (payload) => api.post("api/v1/farms", payload),
};

export const maintenanceApi = {
  list: (farmId) => api.get("api/v1/maintenance", { params: { farmId } }),
  create: (farmId, payload) => api.post("api/v1/maintenance", payload, { params: { farmId } }),
};

export const houseApi = {
  list: (params) => api.get("api/v1/houses", { params }),
  create: (payload) => api.post("api/v1/houses", payload),
  update: (id, payload) => api.put(`api/v1/houses/${id}`, payload),
  remove: (id) => api.delete(`api/v1/houses/${id}`),
};

export const flockApi = {
  list: (params) => api.get("api/v1/flocks", { params }),
  breeds: () => api.get("api/v1/flocks/breeds"),
  update: (id, payload) => api.put(`api/v1/flocks/${id}`, payload),
  remove: (id) => api.delete(`api/v1/flocks/${id}`),
  create: (payload) => api.post("api/v1/flocks", payload),
};

export const historyApi = {
  list: (type, params, signal) => api.get('api/v1/history/' + type, { params, signal }),
};

export const eggProductionApi = {
  day: (id, date, signal) => api.get('api/v1/egg-production/flocks/' + id + '/summary', { signal, params: { from: date, to: date } }),
  list: (params) => api.get('api/v1/egg-production', { params }),
  create: (payload) => api.post('api/v1/egg-production', payload),
  update: (id, payload) => api.put(`api/v1/egg-production/${id}`, payload),
  remove: (id) => api.delete(`api/v1/egg-production/${id}`),
};

export const treatmentLogApi = {
  history: (params) => api.get('api/treatment-logs', { params }),
  flocks: (params) => api.get('api/treatment-logs/flocks', { params }),
  products: (params) => api.get('api/products', { params }),
  create: (payload) => api.post('api/treatment-logs', payload),
};

export const healthLogApi = {
  create: (payload) => api.post('api/health-logs', payload),
  lossHistory: () => api.get('api/health-logs/loss-history'),
};

export const healthCaseApi = {
  list: () => api.get('api/health-cases'),
  create: (payload) => api.post('api/health-cases', payload),
  detail: (id) => api.get(`api/health-cases/${id}`),
  addHistory: (id, payload) => api.post(`api/health-cases/${id}/history`, payload),
};

export const feedLogApi = {
  create: (payload) => api.post("api/feed-logs", payload),
};

export const inventoryApi = {
  suppliers: (params, signal) => api.get('api/v1/inventory/suppliers', { params, signal }),
  createSupplier: payload => api.post('api/v1/inventory/suppliers', payload),
  updateSupplier: (id, payload) => api.put(`api/v1/inventory/suppliers/${id}`, payload),
  items: () => api.get('api/v1/inventory/items'),
  createItem: payload => api.post('api/v1/inventory/items', payload),
  updateItem: (id, payload) => api.put(`api/v1/inventory/items/${id}`, payload),
  movements: () => api.get('api/v1/inventory/movements'),
  move: payload => api.post('api/v1/inventory/movements', payload),
};

export const financeApi = {
  watchNotifications: (since, signal) => api.get("api/finance/notifications/watch", {
    params: { since }, signal, timeout: 55000,
  }),
  notifications: () => api.get("api/finance/notifications"),
  list: month => api.get("api/finance", { params: { month } }),
  categories: () => api.get("api/finance/categories"),
  addCategory: body => api.post("api/finance/categories", body),
  create: body => api.post("api/finance", body),
  cancel: (id, body) => api.post("api/finance/" + id + "/cancellation", body),
};

export const auditApi = {
  list: params => api.get("api/v1/audit-logs", { params }),
};
