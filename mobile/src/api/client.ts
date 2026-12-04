import {
  getErrorMessage,
  type AuthSessionData,
  type ErrorCode,
  type PageMeta,
} from '@healthcare/contracts';

const DEFAULT_API_BASE = 'http://localhost:3000';

export function getApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL?.trim();
  const base = raw && raw.length > 0 ? raw : DEFAULT_API_BASE;
  return base.replace(/\/+$/, '');
}

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly requestId: string;
  public readonly details: { path: string; message: string }[];

  constructor(params: {
    code: string;
    message: string;
    status: number;
    requestId?: string;
    details?: { path: string; message: string }[];
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.code = params.code;
    this.status = params.status;
    this.requestId = params.requestId ?? 'client';
    this.details = params.details ?? [];
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  skipAuthRefresh?: boolean;
  signal?: AbortSignal;
}

export interface ApiListResult<T> {
  data: T[];
  meta: PageMeta;
}

interface AuthBridge {
  getAccessToken: () => string | null;
  refreshSession: () => Promise<AuthSessionData | null>;
  forceLogout: () => Promise<void>;
}

let authBridge: AuthBridge = {
  getAccessToken: () => null,
  refreshSession: async () => null,
  forceLogout: async () => undefined,
};

export function registerApiAuthBridge(bridge: AuthBridge): void {
  authBridge = bridge;
}

let refreshInFlight: Promise<AuthSessionData | null> | null = null;

async function singleFlightRefresh(): Promise<AuthSessionData | null> {
  if (!refreshInFlight) {
    refreshInFlight = authBridge.refreshSession().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith('/api/')
    ? path
    : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;

  const url = new URL(`${base}${normalizedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

function safeUserErrorMessage(code: string | undefined): string {
  if (code) {
    return getErrorMessage(code);
  }
  return getErrorMessage('INTERNAL_ERROR');
}

async function rawEnvelopeRequest<Envelope>(
  path: string,
  options: ApiRequestOptions = {},
  attempt = 0,
): Promise<Envelope> {
  const url = buildUrl(path, options.query);
  const accessToken = authBridge.getAccessToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken && !options.skipAuthRefresh) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (accessToken && headers.Authorization === undefined && path !== '/auth/refresh') {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch {
    throw new ApiError({
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your connection and try again.',
      status: 0,
    });
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errObj =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      parsed.error &&
      typeof parsed.error === 'object'
        ? (parsed.error as {
            code?: string;
            details?: { path: string; message: string }[];
            requestId?: string;
          })
        : null;

    const code = (errObj?.code ?? 'INTERNAL_ERROR') as ErrorCode | string;

    if (code === 'AUTH_TOKEN_EXPIRED' && !options.skipAuthRefresh && attempt === 0) {
      const refreshed = await singleFlightRefresh();
      if (refreshed) {
        return rawEnvelopeRequest<Envelope>(path, options, 1);
      }
      await authBridge.forceLogout();
    }

    throw new ApiError({
      code,
      message: safeUserErrorMessage(code),
      status: response.status,
      requestId: errObj?.requestId ?? response.headers.get('x-request-id') ?? 'server',
      details: Array.isArray(errObj?.details) ? errObj.details : [],
    });
  }

  return parsed as Envelope;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const envelope = await rawEnvelopeRequest<{ data: T }>(path, options);
  return envelope.data;
}

export async function apiListRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiListResult<T>> {
  return rawEnvelopeRequest<ApiListResult<T>>(path, options);
}
