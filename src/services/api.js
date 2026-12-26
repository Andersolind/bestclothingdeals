const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-BCD-Client': 'web',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHome: (locale = 'en-ca') =>
    request(`/home?locale=${encodeURIComponent(locale)}`),
  getProducts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    });
    return request(`/products?${qs.toString()}`);
  },
  compareProducts: (slugs = []) =>
    request(`/products/compare?slugs=${encodeURIComponent(slugs.join(','))}`),
  suggestProducts: (q, lang = 'en', locale = 'en-ca') =>
    request(
      `/products/suggest?q=${encodeURIComponent(q)}&lang=${encodeURIComponent(lang)}&locale=${encodeURIComponent(locale)}`
    ),
  getProduct: (slug, locale = '') =>
    request(
      `/products/${encodeURIComponent(slug)}${locale ? `?locale=${encodeURIComponent(locale)}` : ''}`
    ),
  getBrands: () => request('/brands'),
  getBrand: (slug) => request(`/brands/${encodeURIComponent(slug)}`),
  toggleFollowBrand: (slug) =>
    request(`/brands/${encodeURIComponent(slug)}/follow`, { method: 'POST' }),
  getShops: (params = '') => {
    if (typeof params === 'string') {
      return request(`/shops${params ? `?province=${encodeURIComponent(params)}` : ''}`);
    }
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    });
    const q = qs.toString();
    return request(`/shops${q ? `?${q}` : ''}`);
  },
  discoverShops: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return request(`/shops/discover?${qs.toString()}`);
  },
  getShop: (slug) => request(`/shops/${encodeURIComponent(slug)}`),
  validateShop: (slug) => request(`/shops/${encodeURIComponent(slug)}/validate`),
  suggestShop: (payload) =>
    request('/shops/suggest', { method: 'POST', body: JSON.stringify(payload) }),
  getAlerts: () => request('/alerts'),
  createAlert: (payload) =>
    request('/alerts', { method: 'POST', body: JSON.stringify(payload) }),
  updateAlert: (id, payload) =>
    request(`/alerts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAlert: (id) =>
    request(`/alerts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  runNightlyScan: () => request('/alerts/scan', { method: 'POST' }),
  subscribeNewsletter: (emailOrPayload, locale) => {
    const body =
      typeof emailOrPayload === 'object' && emailOrPayload !== null
        ? emailOrPayload
        : { email: emailOrPayload, locale };
    return request('/newsletter', { method: 'POST', body: JSON.stringify(body) });
  },
  getNewsletterPreferences: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const q = qs.toString();
    return request(`/newsletter/preferences${q ? `?${q}` : ''}`);
  },
  updateNewsletterPreferences: (payload = {}) =>
    request('/newsletter/preferences', { method: 'PUT', body: JSON.stringify(payload) }),
  previewNewsletterMatches: (payload = {}) =>
    request('/newsletter/preview', { method: 'POST', body: JSON.stringify(payload) }),
  unsubscribeNewsletter: (payload = {}) =>
    request('/newsletter/unsubscribe', { method: 'POST', body: JSON.stringify(payload) }),
  getSaved: () => request('/saved'),
  toggleSaved: (slug) => request(`/saved/${encodeURIComponent(slug)}`, { method: 'POST' }),
  validateVendorLink: ({ productSlug, shopSlug, lang = 'en' }) =>
    request('/links/validate', {
      method: 'POST',
      body: JSON.stringify({ productSlug, shopSlug, lang }),
    }),
  authMe: () => request('/auth/me'),
  authRegister: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  authLogin: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  authVerify2fa: (payload) =>
    request('/auth/2fa/verify', { method: 'POST', body: JSON.stringify(payload) }),
  auth2faStatus: (payload) =>
    request('/auth/2fa/status', { method: 'POST', body: JSON.stringify(payload) }),
  authResend2fa: (payload) =>
    request('/auth/2fa/resend', { method: 'POST', body: JSON.stringify(payload) }),
  authSetup2fa: (payload) =>
    request('/auth/2fa/setup', { method: 'POST', body: JSON.stringify(payload) }),
  authConfirm2fa: (payload) =>
    request('/auth/2fa/confirm', { method: 'POST', body: JSON.stringify(payload) }),
  authDisable2fa: () =>
    request('/auth/2fa/disable', { method: 'POST' }),
  authMagicLink: (payload) =>
    request('/auth/magic-link', { method: 'POST', body: JSON.stringify(payload) }),
  authVerify: (payload) =>
    request('/auth/verify', { method: 'POST', body: JSON.stringify(payload) }),
  authResendVerification: (payload = {}) =>
    request('/auth/resend-verification', { method: 'POST', body: JSON.stringify(payload) }),
  authForgotPassword: (payload) =>
    request('/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) }),
  authResetPassword: (payload) =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  authLogout: () => request('/auth/logout', { method: 'POST' }),
  getAdminSignups: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const q = qs.toString();
    return request(`/admin/signups${q ? `?${q}` : ''}`);
  },
  downloadAdminSignupsCsv: async (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const q = qs.toString();
    const res = await fetch(`${API_BASE}/admin/signups/export${q ? `?${q}` : ''}`, {
      credentials: 'same-origin',
      headers: { 'X-BCD-Client': 'web' },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Export failed (${res.status})`);
    }
    return res.text();
  },
  getAdminEmailLogs: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const q = qs.toString();
    return request(`/admin/email-logs${q ? `?${q}` : ''}`);
  },
  refreshAdminEmailLog: (id) =>
    request(`/admin/email-logs/${encodeURIComponent(id)}/refresh`, { method: 'POST' }),
  sendAdminTestEmail: (payload = {}) =>
    request('/admin/email-diagnostics/test', { method: 'POST', body: JSON.stringify(payload) }),
  confirmAdminTestEmail: (payload = {}) =>
    request('/admin/email-diagnostics/confirm', { method: 'POST', body: JSON.stringify(payload) }),
  sendAdminWeeklyDigest: (payload = {}) =>
    request('/admin/mailing-list/send-digest', { method: 'POST', body: JSON.stringify(payload) }),
  downloadAdminMailingListCsv: async () => {
    const res = await fetch(`${API_BASE}/admin/mailing-list/export`, {
      credentials: 'same-origin',
      headers: { 'X-BCD-Client': 'web' },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Export failed (${res.status})`);
    }
    return res.text();
  },
};
