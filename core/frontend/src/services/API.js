import { escapeHtml } from '../utils/sanitize.js';

const API_BASE_URL = '/api/';

const sanitizeInput = (input) => escapeHtml(input);

export function getCsrfToken() {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export async function ensureCsrfCookie() {
  if (!getCsrfToken()) {
    await fetch('/api/auth/csrf/', { method: 'GET', credentials: 'include' }).catch(() => {});
  }
}

const cache = new Map();
const CACHE_DURATION = 60 * 1000;

const debounce = (func, wait) => {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    return new Promise((resolve) => {
      timeout = setTimeout(() => resolve(func(...args)), wait);
    });
  };
};

export async function apiFetch(endpoint, options = {}) {
  const url = endpoint.startsWith('/api')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint.slice(1) : endpoint}`;

  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    await ensureCsrfCookie();
    const csrf = getCsrfToken();
    if (csrf) headers.set('X-CSRFToken', csrf);
  }

  let response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && !url.includes('/auth/refresh/') && !url.includes('/auth/login/')) {
    const refreshRes = await fetch('/api/auth/refresh/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCsrfToken(),
      },
      credentials: 'include',
    });
    if (refreshRes.ok) {
      response = await fetch(url, {
        ...options,
        method,
        headers,
        credentials: 'include',
      });
    }
  }

  return response;
}

const API = async (method, endpoint, data = null) => {
  const upperMethod = method.toUpperCase();
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint.slice(1) : endpoint}`;
  const cacheKey = `${upperMethod}:${url}:${JSON.stringify(data)}`;

  if (upperMethod === 'GET' && cache.has(cacheKey)) {
    const { data: cachedData, timestamp } = cache.get(cacheKey);
    if (Date.now() - timestamp < CACHE_DURATION) {
      return cachedData;
    }
    cache.delete(cacheKey);
  }

  const options = { method: upperMethod };
  if (data) options.body = JSON.stringify(data);

  const response = await apiFetch(url, options);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || errorData.detail || errorData.message || `HTTP error! Status: ${response.status}`);
  }

  const result = await response.json();
  if (upperMethod === 'GET') {
    cache.set(cacheKey, { data: result, timestamp: Date.now() });
  } else {
    cache.clear();
  }
  return result;
};

const debouncedAPI = debounce(API, 300);

export default API;
export { debouncedAPI, sanitizeInput };
