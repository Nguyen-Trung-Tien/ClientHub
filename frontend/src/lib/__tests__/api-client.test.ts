import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiClient,
  registerUnauthorizedHandler,
  resetApiClientForTesting,
} from '../api-client';

describe('apiClient Refresh Token Queue', () => {
  beforeEach(() => {
    resetApiClientForTesting();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('queues concurrent 401 requests and calls /api/v1/auth/refresh exactly once', async () => {
    let refreshCalls = 0;
    const retriedEndpoints: string[] = [];
    const attemptCount = new Map<string, number>();

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(init?.credentials).toBe('include');

      if (url === '/api/v1/auth/refresh') {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(
          JSON.stringify({ success: true, data: { refreshed: true }, meta: {} }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      const prev = attemptCount.get(url) ?? 0;
      attemptCount.set(url, prev + 1);

      if (prev === 0) {
        return new Response(
          JSON.stringify({
            statusCode: 401,
            errorCode: 'AUTH_TOKEN_EXPIRED',
            message: 'Access token expired',
            details: null,
            timestamp: new Date().toISOString(),
            path: url,
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      }

      retriedEndpoints.push(url);
      return new Response(
        JSON.stringify({ success: true, data: { ok: url }, meta: {} }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all([
      apiClient.get<{ ok: string }>('/projects'),
      apiClient.get<{ ok: string }>('/dashboard/stats'),
      apiClient.get<{ ok: string }>('/notifications'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(retriedEndpoints).toHaveLength(3);
    expect(results).toEqual([
      { ok: '/api/v1/projects' },
      { ok: '/api/v1/dashboard/stats' },
      { ok: '/api/v1/notifications' },
    ]);
  });

  it('invokes onUnauthorized once when refresh fails and rejects with ApiError', async () => {
    const onUnauthorized = vi.fn();
    registerUnauthorizedHandler(onUnauthorized);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/v1/auth/refresh') {
        return new Response(
          JSON.stringify({
            statusCode: 401,
            errorCode: 'AUTH_TOKEN_REUSED',
            message: 'Token reused',
            details: null,
            timestamp: new Date().toISOString(),
            path: url,
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          statusCode: 401,
          errorCode: 'AUTH_TOKEN_EXPIRED',
          message: 'Expired',
          details: null,
          timestamp: new Date().toISOString(),
          path: url,
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(apiClient.get('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
