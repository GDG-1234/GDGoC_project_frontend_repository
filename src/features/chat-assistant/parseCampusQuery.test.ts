import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BuildingSummary, PlaceSummary } from '../../shared/types/api';
import {
  parseCampusQuery,
  resolveBuildingByQuery,
  resolvePlaceByQuery,
} from './parseCampusQuery';

vi.mock('../../shared/api/apiClient', () => ({
  searchPlaces: vi.fn(),
}));

import { searchPlaces } from '../../shared/api/apiClient';

const MOCK_BUILDINGS: BuildingSummary[] = [
  {
    id: 1,
    name: '신공학관',
    aliases: ['신공', '공학관'],
    position: { x: 100, y: 200 },
    thumbnailUrl: null,
  },
  {
    id: 2,
    name: '중앙도서관',
    aliases: ['중도'],
    position: { x: 300, y: 400 },
    thumbnailUrl: null,
  },
  {
    id: 3,
    name: '사회과학관·경영관',
    aliases: ['사과관', '경영관'],
    position: { x: 500, y: 600 },
    thumbnailUrl: null,
  },
];

const mockedSearchPlaces = vi.mocked(searchPlaces);

describe('parseCampusQuery', () => {
  beforeEach(() => {
    mockedSearchPlaces.mockReset();
  });

  describe('포털 안내 의도 판별', () => {
    it('도움말·학식·도서·공지 키워드를 PORTAL_INFO로 분류한다', () => {
      expect(parseCampusQuery('도움말 알려줘', MOCK_BUILDINGS)).toEqual({
        kind: 'PORTAL_INFO',
        topic: 'HELP',
      });
      expect(parseCampusQuery('오늘 학식 메뉴 뭐야?', MOCK_BUILDINGS)).toEqual({
        kind: 'PORTAL_INFO',
        topic: 'CAFETERIA',
      });
      expect(parseCampusQuery('열람실 좌석 확인', MOCK_BUILDINGS)).toEqual({
        kind: 'PORTAL_INFO',
        topic: 'LIBRARY',
      });
      expect(parseCampusQuery('장학 공지 보여줘', MOCK_BUILDINGS)).toEqual({
        kind: 'PORTAL_INFO',
        topic: 'NOTICE',
      });
    });

    it('길안내 표현이 함께 있으면 포털이 아닌 경로 의도로 분류한다', () => {
      expect(parseCampusQuery('학식 가는 길 알려줘', MOCK_BUILDINGS)).toEqual({
        kind: 'ROUTE',
        fromQuery: null,
        toQuery: '학식',
        mode: undefined,
        avoidRoad: undefined,
      });
    });
  });

  describe('경로 의도 및 옵션 추출', () => {
    it('화살표 형식(A → B, A -> B)을 파싱하고 옵션을 추출한다', () => {
      expect(
        parseCampusQuery('신공 → 중도 편한 길로 차도 피해서', MOCK_BUILDINGS)
      ).toEqual({
        kind: 'ROUTE',
        fromQuery: '신공',
        toQuery: '중도',
        mode: 'EASIEST',
        avoidRoad: true,
      });

      expect(
        parseCampusQuery('과학관 -> 후문 빠른 길', MOCK_BUILDINGS)
      ).toEqual({
        kind: 'ROUTE',
        fromQuery: '과학관',
        toQuery: '후문',
        mode: 'FASTEST',
        avoidRoad: undefined,
      });
    });

    it('"A에서 B까지" 형식과 도착지 단독 질의를 파싱한다', () => {
      expect(
        parseCampusQuery('신공학관에서 중앙도서관까지 길 알려줘', MOCK_BUILDINGS)
      ).toEqual({
        kind: 'ROUTE',
        fromQuery: '신공학관',
        toQuery: '중앙도서관',
        mode: undefined,
        avoidRoad: undefined,
      });

      expect(
        parseCampusQuery('중앙도서관 가는 길 알려주세요?', MOCK_BUILDINGS)
      ).toEqual({
        kind: 'ROUTE',
        fromQuery: null,
        toQuery: '중앙도서관',
        mode: undefined,
        avoidRoad: undefined,
      });
    });
  });

  describe('건물 상세 및 일반 장소 검색', () => {
    it('건물 키워드나 등록된 건물명/별칭은 BUILDING으로 분류한다', () => {
      expect(
        parseCampusQuery('신공학관 편의시설이랑 운영시간 알려줘', MOCK_BUILDINGS)
      ).toEqual({
        kind: 'BUILDING',
        query: '신공학관',
      });

      expect(parseCampusQuery('중도', MOCK_BUILDINGS)).toEqual({
        kind: 'BUILDING',
        query: '중도',
      });
    });

    it('그 외 일반 텍스트는 SEARCH_PLACE로 폴백한다', () => {
      expect(parseCampusQuery('충무로역 1번 출구', MOCK_BUILDINGS)).toEqual({
        kind: 'SEARCH_PLACE',
        query: '충무로역 1번 출구',
      });
    });
  });

  describe('resolveBuildingByQuery', () => {
    it('정확 일치 -> 별칭 일치 -> 부분 포함 우선순위로 건물을 찾는다', () => {
      expect(resolveBuildingByQuery('신공학관', MOCK_BUILDINGS)?.id).toBe(1);
      expect(resolveBuildingByQuery('중도', MOCK_BUILDINGS)?.id).toBe(2);
      expect(resolveBuildingByQuery('경영관', MOCK_BUILDINGS)?.id).toBe(3);
      expect(resolveBuildingByQuery('   ', MOCK_BUILDINGS)).toBeNull();
      expect(resolveBuildingByQuery('없는건물', MOCK_BUILDINGS)).toBeNull();
    });
  });

  describe('resolvePlaceByQuery', () => {
    const makePlace = (id: number, name: string): PlaceSummary => ({
      id,
      name,
      category: 'BUILDING',
      buildingId: id,
      buildingName: name,
      floor: 0,
      position: { x: 10, y: 20 },
    });

    it('정확 일치 > 접두 일치 > 첫 항목 순으로 장소를 반환한다', async () => {
      mockedSearchPlaces.mockResolvedValueOnce({
        items: [
          makePlace(1, '신공학관 3층'),
          makePlace(2, '신공학관'),
        ],
      });

      const found = await resolvePlaceByQuery('신공학관');
      expect(found?.id).toBe(2);
    });

    it('원본 검색 결과가 없으면 약칭 확장("신공" -> "신공학관")으로 재조회한다', async () => {
      mockedSearchPlaces
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [makePlace(10, '신공학관')] });

      const found = await resolvePlaceByQuery('신공');

      expect(mockedSearchPlaces).toHaveBeenNthCalledWith(1, {
        q: '신공',
        limit: 15,
      });
      expect(mockedSearchPlaces).toHaveBeenNthCalledWith(2, {
        q: '신공학관',
        limit: 15,
      });
      expect(found?.id).toBe(10);
    });

    it('모든 후보에서 결과가 없으면 null을 반환한다', async () => {
      mockedSearchPlaces.mockResolvedValue({ items: [] });

      expect(await resolvePlaceByQuery('미존재장소')).toBeNull();
    });
  });
});
