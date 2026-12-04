import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiErrorCode } from '../types/api';
import {
  ApiClientError,
  calculateRoute,
  fetchBuildingDetail,
  fetchMapInfo,
  formatDurationText,
  formatFloorLabel,
  formatStepActionLabel,
  getUserFriendlyErrorMessage,
  setUseMockMode,
} from './apiClient';

describe('apiClient', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setUseMockMode(false);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe('getUserFriendlyErrorMessage', () => {
    it('모든 ApiErrorCode에 대해 사용자 친화적 문구를 반환한다', () => {
      const expected: Record<ApiErrorCode, string> = {
        SAME_PLACE: '출발지와 도착지가 같아요. 서로 다른 장소를 선택해 주세요.',
        PLACE_NOT_FOUND: '선택한 장소를 찾을 수 없어요. 다시 검색해 주세요.',
        BUILDING_NOT_FOUND: '건물 정보를 찾을 수 없어요.',
        NO_ROUTE:
          '현재 조건으로는 이동 가능한 경로가 없어요. 옵션을 변경해 보세요.',
        VALIDATION_ERROR: '입력값을 다시 확인해 주세요.',
        INTERNAL_ERROR:
          '서버와 통신하는 중 문제가 발생했어요. 잠시 후 다시 시도해 주세요.',
      };

      (Object.keys(expected) as ApiErrorCode[]).forEach((code) => {
        expect(getUserFriendlyErrorMessage(code)).toBe(expected[code]);
      });
    });
  });

  describe('requestJson 헤더 및 에러 코드 분기', () => {
    it('GET 요청에는 Content-Type 헤더를 붙이지 않는다', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            imageUrl: '/static/campus.png',
            width: 2000,
            height: 2000,
            defaultCenter: { x: 1000, y: 1000 },
            minZoom: -1,
            maxZoom: 2,
          }),
          { status: 200 }
        )
      );
      globalThis.fetch = fetchMock;

      await fetchMapInfo();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    });

    it('POST 요청(body 존재)에는 JSON Content-Type 헤더를 붙인다', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ summary: {}, segments: [], steps: [] }), {
          status: 200,
        })
      );
      globalThis.fetch = fetchMock;

      await calculateRoute({ from: { placeId: 1 }, to: { placeId: 2 } });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)['Content-Type']).toBe(
        'application/json; charset=utf-8'
      );
    });

    it('서버 에러 응답의 error.code를 ApiClientError로 변환하고 debugMessage를 분리 보존한다', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'NO_ROUTE',
              message: 'raw internal graph failure',
            },
          }),
          { status: 404 }
        )
      );

      let caught: unknown;
      try {
        await calculateRoute({ from: { placeId: 1 }, to: { placeId: 2 } });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ApiClientError);
      const apiErr = caught as ApiClientError;
      expect(apiErr.status).toBe(404);
      expect(apiErr.code).toBe('NO_ROUTE');
      expect(apiErr.debugMessage).toBe('raw internal graph failure');
      expect(apiErr.message).toBe(getUserFriendlyErrorMessage('NO_ROUTE'));
    });

    it('에러 응답이 JSON이 아니어도 INTERNAL_ERROR와 HTTP 상태로 폴백한다', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response('Bad Gateway', { status: 502 })
      );

      await expect(fetchBuildingDetail(999)).rejects.toMatchObject({
        status: 502,
        code: 'INTERNAL_ERROR',
        debugMessage: 'HTTP 502',
      });
    });

    it('네트워크 예외 발생 시 500 INTERNAL_ERROR로 래핑한다', async () => {
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));

      await expect(fetchMapInfo()).rejects.toMatchObject({
        status: 500,
        code: 'INTERNAL_ERROR',
        debugMessage: 'Failed to fetch',
      });
    });
  });

  describe('포맷 유틸', () => {
    it('formatFloorLabel은 실외/지하/지상 층을 올바르게 표기한다', () => {
      expect(formatFloorLabel(0)).toBe('실외');
      expect(formatFloorLabel(-1)).toBe('B1');
      expect(formatFloorLabel(-2)).toBe('B2');
      expect(formatFloorLabel(3)).toBe('3F');
    });

    it('formatDurationText는 초/분/분초를 올바르게 변환한다', () => {
      expect(formatDurationText(45)).toBe('약 45초');
      expect(formatDurationText(120)).toBe('약 2분');
      expect(formatDurationText(185)).toBe('약 3분 5초');
    });

    it('formatStepActionLabel은 액션 라벨을 반환한다', () => {
      expect(formatStepActionLabel('STAIRS_UP')).toBe('계단 ↑');
      expect(formatStepActionLabel('ELEVATOR')).toBe('엘리베이터');
      expect(formatStepActionLabel('ARRIVE')).toBe('도착');
    });
  });
});
