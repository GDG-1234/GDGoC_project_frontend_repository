import { getFirebaseIdToken } from './firebaseAuth';

const DEFAULT_API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export interface CreateAuthClientOptions<
  TCode extends string,
  TError extends Error,
> {
  createError: (status: number, code: TCode, debugMessage: string) => TError;
  unauthorizedCode: TCode;
  internalErrorCode: TCode;
  baseUrl?: string;
}

export function createAuthorizedJsonClient<
  TCode extends string,
  TError extends Error,
>({
  createError,
  unauthorizedCode,
  internalErrorCode,
  baseUrl = DEFAULT_API_BASE,
}: CreateAuthClientOptions<TCode, TError>) {
  return async function requestAuthorizedJson<T>(
    path: string,
    options?: RequestInit
  ): Promise<T> {
    const token = await getFirebaseIdToken();
    if (!token) {
      throw createError(401, unauthorizedCode, 'Missing Firebase ID token');
    }

    const url = `${baseUrl}${path}`;
    let response: Response;

    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        ...((options?.headers as Record<string, string> | undefined) || {}),
      };
      if (options?.body !== undefined) {
        headers['Content-Type'] = 'application/json; charset=utf-8';
      }
      response = await fetch(url, { ...options, headers });
    } catch (err) {
      throw createError(
        500,
        internalErrorCode,
        err instanceof Error ? err.message : 'Network error'
      );
    }

    if (!response.ok) {
      let parsedError: ApiErrorPayload | null = null;
      try {
        parsedError = (await response.json()) as ApiErrorPayload;
      } catch {
        // ignore JSON parse failure
      }
      const code =
        (parsedError?.error?.code as TCode | undefined) || internalErrorCode;
      const debugMsg = parsedError?.error?.message || `HTTP ${response.status}`;
      throw createError(response.status, code, debugMsg);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  };
}
