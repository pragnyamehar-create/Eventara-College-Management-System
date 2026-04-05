// ─── Eventara API Client ─────────────────────────────────────
const API_BASE = 'http://localhost:5000/api';

const api = {
  // ── Core fetch wrapper ──────────────────────────────────────
  async request(method, path, body = null) {
    const token = localStorage.getItem('eventara_token');
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (token) opts.headers['Authorization'] = `Bearer ${token}`;
    if (body)  opts.body = JSON.stringify(body);

    try {
      const res  = await fetch(`${API_BASE}${path}`, opts);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
      return data;
    } catch (err) {
      throw err;
    }
  },

  get:    (path)       => api.request('GET',    path),
  post:   (path, body) => api.request('POST',   path, body),
  put:    (path, body) => api.request('PUT',    path, body),
  patch:  (path, body) => api.request('PATCH',  path, body),
  delete: (path)       => api.request('DELETE', path),

  // ── Auth ────────────────────────────────────────────────────
  auth: {
    register: (data)  => api.post('/auth/register', data),
    login:    (data)  => api.post('/auth/login',    data),
    me:       ()      => api.get('/auth/me'),
    update:   (data)  => api.put('/auth/profile',  data),
  },

  // ── Events ──────────────────────────────────────────────────
  events: {
    list:       (params = {}) => api.get('/events?' + new URLSearchParams(params)),
    all:        ()            => api.get('/events/all'),
    mine:       ()            => api.get('/events/my'),
    get:        (id)          => api.get(`/events/${id}`),
    create:     (data)        => api.post('/events', data),
    update:     (id, data)    => api.put(`/events/${id}`, data),
    setStatus:  (id, data)    => api.patch(`/events/${id}/status`, data),
    delete:     (id)          => api.delete(`/events/${id}`),
  },

  // ── Registrations ───────────────────────────────────────────
  registrations: {
    register:     (eventId)  => api.post(`/registrations/${eventId}`),
    cancel:       (eventId)  => api.delete(`/registrations/${eventId}`),
    mine:         ()         => api.get('/registrations/my/list'),
    participants: (eventId)  => api.get(`/registrations/${eventId}/participants`),
  },

  // ── Notifications ───────────────────────────────────────────
  notifications: {
    list:    () => api.get('/notifications'),
    readAll: () => api.patch('/notifications/read-all'),
  },

  // ── Admin ───────────────────────────────────────────────────
  admin: {
    stats:       () => api.get('/admin/stats'),
    users:       () => api.get('/admin/users'),
    toggleUser:  (id) => api.patch(`/admin/users/${id}/toggle`),
  },
};

// ── Session helpers ──────────────────────────────────────────
const session = {
  save(token, user) {
    localStorage.setItem('eventara_token', token);
    localStorage.setItem('eventara_user',  JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('eventara_token');
    localStorage.removeItem('eventara_user');
  },
  user() {
    const u = localStorage.getItem('eventara_user');
    return u ? JSON.parse(u) : null;
  },
  token() { return localStorage.getItem('eventara_token'); },
  loggedIn() { return !!this.token(); }
};
