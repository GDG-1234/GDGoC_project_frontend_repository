import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAuthorizedJsonClient } from './authFetch';

vi.mock('./firebaseAuth', () => ({
  getFirebaseIdToken: vi.fn(),
}));

import { getFirebaseIdToken } from './firebaseAuth';

type TestErrorCode = 'UNAUTHORIZED' | 'DAILY_LIMIT_EXCEEDED' | 'INTERNAL_ERROR';

class TestApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: TestErrorCode,
    public readonly debugMessage: string
  ) {
    super(code);
  }
}

const requestJson = createAuthorizedJsonClient<TestErrorCode, TestApiError>({
  createError: (status, code, debugMessage) =>
    new TestApiError(status, code, debugMessage),
  unauthorizedCode: 'UNAUTHORIZED',
  internalErrorCode: 'INTERNAL_ERROR',
  baseUrl: '/api/v1',
});

describe('createAuthorizedJsonClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('토큰이 없으면 401 UNAUTHORIZED 에러를 던진다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce(null);

    await expect(requestJson('/users/me')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('GET 요청에 Bearer 토큰을 넣고 Content-Type은 생략한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('test-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const res = await requestJson<{ ok: boolean }>('/users/me');
    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/users/me', {
      headers: { Authorization: 'Bearer test-token' },
    });
  });

  it('본문이 있는 POST 요청에 Content-Type 헤더를 자동 추가한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('test-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1 }), { status: 201 })
    );

    await requestJson('/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: '새 대화' }),
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: '새 대화' }),
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json; charset=utf-8',
      },
    });
  });

  it('204 No Content 응답은 본문 파싱 없이 undefined를 반환한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('test-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 204 })
    );

    const res = await requestJson<void>('/conversations/1', {
      method: 'DELETE',
    });
    expect(res).toBeUndefined();
  });

  it('서버 에러 응답의 error.code를 매핑해 도메인 에러로 던진다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('test-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'DAILY_LIMIT_EXCEEDED', message: 'limit' },
        }),
        { status: 429 }
      )
    );

    await expect(requestJson('/conversations/1/messages')).rejects.toMatchObject({
      status: 429,
      code: 'DAILY_LIMIT_EXCEEDED',
      debugMessage: 'limit',
    });
  });

  it('네트워크 예외 시 500 INTERNAL_ERROR로 변환한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('test-token');
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));

    await expect(requestJson('/users/me')).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
      debugMessage: 'offline',
    });
  });
});
