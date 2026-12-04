export const KNOWN_ERROR_CODES = [
  'AUTH_INVALID_CREDENTIALS',
  'AUTH_ACCOUNT_SUSPENDED',
  'AUTH_TOKEN_EXPIRED',
  'AUTH_TOKEN_REUSED',
  'AUTH_INVITE_INVALID',
  'FORBIDDEN_ROLE',
  'FORBIDDEN_PROJECT_ACCESS',
  'FORBIDDEN_DELIVERABLE_VISIBILITY',
  'VALIDATION_FAILED',
  'RESOURCE_NOT_FOUND',
  'RESOURCE_CONFLICT',
  'DELIVERABLE_INVALID_TRANSITION',
  'DELIVERABLE_LOCKED',
  'DELIVERABLE_EMPTY_CONTENT',
  'FILE_TYPE_NOT_ALLOWED',
  'FILE_TOO_LARGE',
  'RATE_LIMIT_EXCEEDED',
  'INTERNAL_SERVER_ERROR',
  'NETWORK_ERROR',
] as const;

export type KnownErrorCode = (typeof KNOWN_ERROR_CODES)[number];

export interface ErrorEnvelope {
  statusCode: number;
  errorCode: string;
  message: string;
  details: Record<string, unknown> | null;
  timestamp: string;
  path: string;
}

export interface CursorMeta {
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  timestamp: string;
}

export interface PaginatedResponse<T, M extends CursorMeta = CursorMeta> {
  data: T[];
  meta: M;
}

export interface SuccessEnvelope<T, M = Record<string, unknown>> {
  success: true;
  data: T;
  meta: M;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly details: Record<string, unknown> | null;

  constructor(params: {
    statusCode: number;
    errorCode: string;
    message: string;
    details?: Record<string, unknown> | null;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.statusCode = params.statusCode;
    this.errorCode = params.errorCode;
    this.details = params.details ?? null;
  }
}

type UnauthorizedHandler = () => void;

let refreshPromise: Promise<boolean> | null = null;
let onUnauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorizedHandler = handler;
}

/**
 * Singleton Refresh Token Queue:
 * Guarantees that concurrent 401 responses trigger at most one POST /api/v1/auth/refresh call.
 */
async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise !== null) {
    return refreshPromise;
  }

  refreshPromise = (async (): Promise<boolean> => {
    try {
      const response = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function isAuthBypassPath(path: string): boolean {
  return (
    path.includes('/auth/login') ||
    path.includes('/auth/refresh') ||
    path.includes('/auth/accept-invite')
  );
}

async function parseErrorEnvelope(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as Partial<ErrorEnvelope>;
    return new ApiError({
      statusCode: body.statusCode ?? response.status,
      errorCode: body.errorCode ?? 'INTERNAL_SERVER_ERROR',
      message: body.message ?? response.statusText,
      details: body.details ?? null,
    });
  } catch {
    return new ApiError({
      statusCode: response.status,
      errorCode: 'INTERNAL_SERVER_ERROR',
      message: response.statusText || 'Unexpected error',
      details: null,
    });
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRefresh?: boolean;
}

async function executeFetchEnvelope<T, M = Record<string, unknown>>(
  path: string,
  options: ApiRequestOptions,
  hasRetried: boolean,
): Promise<SuccessEnvelope<T, M>> {
  const { body, headers, skipAuthRefresh = false, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const mergedHeaders = new Headers(headers);
  if (!isFormData && body !== undefined && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  const normalizedPath = path.startsWith('/api/v1') ? path : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(normalizedPath, {
      ...rest,
      credentials: 'include',
      headers: mergedHeaders,
      body: isFormData
        ? (body as FormData)
        : body !== undefined
          ? JSON.stringify(body)
          : undefined,
    });
  } catch (err) {
    throw new ApiError({
      statusCode: 0,
      errorCode: 'NETWORK_ERROR',
      message: err instanceof Error ? err.message : 'Network error',
      details: null,
    });
  }

  if (
    response.status === 401 &&
    !hasRetried &&
    !skipAuthRefresh &&
    !isAuthBypassPath(normalizedPath)
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return executeFetchEnvelope<T, M>(path, options, true);
    }

    onUnauthorizedHandler?.();
    throw await parseErrorEnvelope(response);
  }

  if (!response.ok) {
    throw await parseErrorEnvelope(response);
  }

  return (await response.json()) as SuccessEnvelope<T, M>;
}

async function executeFetch<T>(
  path: string,
  options: ApiRequestOptions,
): Promise<T> {
  const envelope = await executeFetchEnvelope<T>(path, options, false);
  return envelope.data;
}

export const apiClient = {
  get<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    return executeFetch<T>(path, { ...options, method: 'GET' });
  },
  getPaginated<T, M extends CursorMeta = CursorMeta>(
    path: string,
    options?: ApiRequestOptions,
  ): Promise<PaginatedResponse<T, M>> {
    return executeFetchEnvelope<T[], M>(path, { ...options, method: 'GET' }, false);
  },
  post<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    return executeFetch<T>(path, { ...options, method: 'POST', body });
  },
  patch<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    return executeFetch<T>(path, { ...options, method: 'PATCH', body });
  },
  delete<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    return executeFetch<T>(path, { ...options, method: 'DELETE' });
  },
};

export function resetApiClientForTesting(): void {
  refreshPromise = null;
  onUnauthorizedHandler = null;
}
