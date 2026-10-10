import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor to attach token & active tenant hospital ID
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('techhanu_token');
  const hospitalId = localStorage.getItem('techhanu_hospital_id') || 'hosp_techhanu_001';
  
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['x-hospital-id'] = hospitalId;
  return config;
});

// Interceptor to handle session expiration gracefully
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && (error.response.status === 401 || (error.response.status === 403 && error.response.data?.error?.code === 'INVALID_TOKEN'))) {
      if (window.location.pathname !== '/login') {
        localStorage.removeItem('techhanu_token');
        localStorage.removeItem('techhanu_user');
      }
    }
    return Promise.reject(error);
  }
);

export default api;
