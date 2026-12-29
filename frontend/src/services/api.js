import axios from 'axios';
import {
  enqueueMutation,
  initOfflineSyncListeners,
  isOfflineQueueableUrl
} from '../utils/offlineQueue';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor to attach JWT token, hospital ID, RBAC headers & handle offline queueing
api.interceptors.request.use(async (config) => {
  const token = localStorage.getItem('techhanu_token');
  const hospitalId = localStorage.getItem('techhanu_hospital_id') || 'hosp_techhanu_001';

  if (token && token !== 'null' && token !== 'undefined') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['x-hospital-id'] = hospitalId;

  try {
    const savedUser = JSON.parse(localStorage.getItem('techhanu_user') || 'null');
    if (savedUser?.role) {
      config.headers['x-user-role'] = savedUser.role;
    }
    if (savedUser?.doctor_id) {
      config.headers['x-doctor-id'] = savedUser.doctor_id;
    }
  } catch (e) {}

  // Offline Queue Sync (IndexedDB): save POST clinical writes locally when browser is offline
  if (
    typeof navigator !== 'undefined' &&
    !navigator.onLine &&
    String(config.method || 'get').toLowerCase() === 'post' &&
    !config.headers['x-offline-replay'] &&
    !(config.data instanceof FormData) &&
    isOfflineQueueableUrl(config.url || '')
  ) {
    const queued = await enqueueMutation({
      url: config.url,
      method: config.method,
      data: config.data,
      label: `Offline save: ${config.url}`
    });
    config.adapter = () =>
      Promise.resolve({
        data: {
          success: true,
          queuedOffline: true,
          offlineCount: queued.count,
          data: config.data,
          message: 'Saved offline in device queue. Will auto-sync when Wi-Fi returns!'
        },
        status: 202,
        statusText: 'Accepted (Offline Queued)',
        headers: {},
        config
      });
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config || {};
    const status = error.response?.status;

    // Network interruption while sending a queueable mutation -> fall back to IndexedDB offline queue
    if (
      !error.response &&
      String(config.method || 'get').toLowerCase() === 'post' &&
      !config.headers?.['x-offline-replay'] &&
      !(config.data instanceof FormData) &&
      isOfflineQueueableUrl(config.url || '')
    ) {
      let parsedData = config.data;
      if (typeof parsedData === 'string') {
        try {
          parsedData = JSON.parse(parsedData);
        } catch (e) {}
      }
      const queued = await enqueueMutation({
        url: config.url,
        method: config.method,
        data: parsedData,
        label: `Offline retry save: ${config.url}`
      });
      return {
        data: {
          success: true,
          queuedOffline: true,
          offlineCount: queued.count,
          data: parsedData,
          message: 'Network unreachable — saved offline & queued for auto-sync!'
        },
        status: 202,
        statusText: 'Accepted (Offline Queued)',
        headers: {},
        config
      };
    }

    // Only clear token on real 401 session expiry (never wipe on 403 RBAC restrictions)
    if (status === 401 && config.url !== '/auth/login') {
      localStorage.removeItem('techhanu_token');
    }
    return Promise.reject(error);
  }
);

initOfflineSyncListeners(api);

export default api;
