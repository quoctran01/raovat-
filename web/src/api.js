// Lớp gọi API. Khi chạy dev, Vite chuyển /api sang máy chủ Node ở cổng 4000.
const BASE = import.meta.env.VITE_API_BASE || '';

export class ApiError extends Error {
  /**
   * code  — mã lỗi do máy chủ trả về, giao diện dịch sang thứ tiếng đang chọn
   * fields — mã lỗi của từng ô trong biểu mẫu, ví dụ { title: 'title_short' }
   */
  constructor(message, { status = 0, fields = null, code = null, vars = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
    this.code = code;
    this.vars = vars;
  }
}

async function request(pathname, { method = 'GET', body, headers = {}, form } = {}) {
  let res;
  try {
    res = await fetch(BASE + pathname, {
      method,
      credentials: 'include',
      headers: form ? headers : { 'Content-Type': 'application/json', ...headers },
      body: form ? form : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server.', { code: 'network' });
  }

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    throw new ApiError(data?.error || `Server error ${res.status}.`, {
      status: res.status,
      code: data?.code || null,
      fields: data?.fields || null,
      vars: data?.retryMinutes ? { n: data.retryMinutes } : null,
    });
  }
  return data;
}

const qs = (params) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    sp.set(k, v === true ? '1' : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
};

export const api = {
  meta: () => request('/api/meta'),
  health: () => request('/api/health'),

  listAds: (params) => request(`/api/ads${qs(params)}`),
  featuredAds: () => request('/api/ads/featured'),
  getAd: (id) => request(`/api/ads/${encodeURIComponent(id)}`),
  createAd: (body) => request('/api/ads', { method: 'POST', body }),
  updateAd: (id, body) => request(`/api/ads/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  deleteAd: (id) => request(`/api/ads/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  renewAd: (id) => request(`/api/ads/${encodeURIComponent(id)}/renew`, { method: 'POST' }),
  reportAd: (id, body) => request(`/api/ads/${encodeURIComponent(id)}/report`, { method: 'POST', body }),
  myAds: () => request('/api/my-ads'),

  uploadImages: (files) => {
    const form = new FormData();
    for (const f of files) form.append('images', f);
    return request('/api/uploads', { method: 'POST', form });
  },

  signup: (body) => request('/api/auth/signup', { method: 'POST', body }),
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password } }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  updateMe: (body) => request('/api/auth/me', { method: 'PATCH', body }),
  verifyEmail: (token) => request(`/api/auth/verify/${encodeURIComponent(token)}`),
  resendVerification: () => request('/api/auth/resend', { method: 'POST' }),
  forgot: (email) => request('/api/auth/forgot', { method: 'POST', body: { email } }),
  emailStatus: (email) => request(`/api/auth/email-status?email=${encodeURIComponent(email)}`),
  checkReset: (token) => request(`/api/auth/reset/${encodeURIComponent(token)}`),
  resetPassword: (token, password) => request('/api/auth/reset', { method: 'POST', body: { token, password } }),

  adminLogin: (password) => request('/api/admin/login', { method: 'POST', body: { password } }),
  adminLogout: () => request('/api/admin/logout', { method: 'POST' }),
  adminMe: () => request('/api/admin/me'),
  adminStats: () => request('/api/admin/stats'),
  adminAds: (params) => request(`/api/admin/ads${qs(params)}`),
  adminUpdateAd: (id, body) => request(`/api/admin/ads/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  adminDeleteAd: (id) => request(`/api/admin/ads/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminReports: () => request('/api/admin/reports'),
  adminUsers: (params) => request(`/api/admin/users${qs(params)}`),
  adminSetRole: (id, role) => request(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: { role } }),
};
