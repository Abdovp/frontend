import { apiUrl } from '../api/base-url';
import { clearAdminSession, getAdminToken } from './auth';
import type { AdminMetrics, AdminOrderDetail, AdminOrderList, OrderStatus } from './types';

class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const ADMIN_FETCH_TIMEOUT_MS = 15_000;

async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  const token = getAdminToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), ADMIN_FETCH_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(apiUrl(path), { ...init, headers, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new AdminApiError(
        'API request timed out. Check that the backend is running and reachable.',
        0
      );
    }
    throw new AdminApiError(
      'Could not reach the API. If you are developing locally, start the backend or check Easypanel.',
      0
    );
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body?.detail === 'string' && body.detail.trim()) {
        detail = body.detail;
      }
    } catch {
      try {
        const text = (await response.text()).trim();
        if (text) {
          detail = text.length > 140 ? `${text.slice(0, 137)}...` : text;
        }
      } catch {
        // ignore
      }
    }

    if (response.status >= 500 && detail === `Request failed (${response.status})`) {
      detail = `Backend unavailable (${response.status}). Check API server.`;
    }
    if (response.status === 401) {
      clearAdminSession();
      if (typeof window !== 'undefined') {
        window.location.assign('/admin/login');
      }
      throw new AdminApiError('Your admin session expired. Please sign in again.', 401);
    }
    throw new AdminApiError(detail, response.status);
  }
  return response.json() as Promise<T>;
}

export async function fetchAdminMetrics(fromDate: string, toDate: string) {
  const params = new URLSearchParams({ from: fromDate, to: toDate, morocco_only: 'false' });
  return adminFetch<AdminMetrics>(`/api/admin/metrics?${params}`);
}

type OrderListParams = {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  from?: string;
  to?: string;
};

export async function fetchAdminOrders(params: OrderListParams = {}) {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  return adminFetch<AdminOrderList>(`/api/admin/orders?${query}`);
}

export async function fetchAdminOrder(orderId: number) {
  return adminFetch<AdminOrderDetail>(`/api/admin/orders/${orderId}`);
}

export async function updateAdminOrder(
  orderId: number,
  payload: { status?: OrderStatus; admin_notes?: string }
) {
  return adminFetch<AdminOrderDetail>(`/api/admin/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export { AdminApiError };
