import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || '/api';
export const TOKEN_KEY = 'inkwell_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

/** Single axios instance used by the whole app. */
const api = axios.create({ baseURL: API_BASE, timeout: 90_000 });

// Request interceptor: attach the JWT to every request automatically.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor: normalise errors and handle expired sessions in one place.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    if (status === 401 && getToken()) {
      setToken(null);
      window.dispatchEvent(new Event('auth:logout')); // AuthContext listens for this
    }
    const message =
      err.response?.data?.error?.message ||
      (err.code === 'ECONNABORTED' ? 'Request timed out' : err.message) ||
      'Something went wrong';
    const e = new Error(message);
    e.status = status;
    e.details = err.response?.data?.error?.details;
    return Promise.reject(e);
  }
);

export default api;

// ---- typed helpers per resource ----
export const authApi = {
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
};

export const postsApi = {
  list: (params) => api.get('/posts', { params }).then((r) => r.data),
  mine: (params) => api.get('/posts/mine', { params }).then((r) => r.data),
  tags: () => api.get('/posts/tags').then((r) => r.data.tags),
  bySlug: (slug) => api.get(`/posts/${slug}`).then((r) => r.data),
  byId: (id) => api.get(`/posts/id/${id}`).then((r) => r.data.post),
  create: (data) => api.post('/posts', data).then((r) => r.data.post),
  update: (id, data) => api.patch(`/posts/${id}`, data).then((r) => r.data.post),
  remove: (id) => api.delete(`/posts/${id}`),
};

export const aiApi = {
  topics: (data) => api.post('/ai/topics', data).then((r) => r.data.topics),
  generate: (data) => api.post('/ai/generate', data).then((r) => r.data),
  improve: (data) => api.post('/ai/improve', data).then((r) => r.data),
};
