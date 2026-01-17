/**
 * API Service
 * Centralized HTTP helpers for backend integration.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

type ApiOptions = RequestInit & {
  query?: Record<string, string | number | boolean | undefined>;
};

const buildUrl = (path: string, query?: ApiOptions['query']) => {
  const url = new URL(`${API_BASE_URL}${path}`, window.location.origin);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
};

export const apiRequest = async <T>(
  path: string,
  options: ApiOptions = {}
): Promise<T> => {
  const { query, headers, ...rest } = options;
  const response = await fetch(buildUrl(path, query), {
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    ...rest,
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed with ${response.status}`);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
};

export const apiGet = <T>(path: string, query?: ApiOptions['query']) =>
  apiRequest<T>(path, { method: 'GET', query });

export const apiPost = <T, B = unknown>(path: string, body: B) =>
  apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
