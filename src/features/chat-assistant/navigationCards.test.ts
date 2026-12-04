import { describe, expect, it } from 'vitest';
import type { BuildingDetailResponse, RouteRequest, RouteResponse } from '../../shared/types/api';
import type { ChatCard } from '../../shared/types/portal';
import {
  buildArtifactsFromCards,
  buildPlaceSummariesFromRoute,
  getCardsArtifactTitle,
  isNavigationBuildingCardUi,
  isNavigationRouteCardUi,
} from './navigationCards';

const SAMPLE_ROUTE: RouteResponse = {
  summary: {
    from: { id: 101, name: '신공학관' },
    to: { id: 202, name: '중앙도서관' },
    totalSeconds: 320,
    totalKcal: 24,
    floorChanges: 1,
    usesRoad: false,
    usesShortcut: true,
    savedSeconds: 45,
  },
  segments: [
    {
      index: 0,
      indoor: true,
      buildingId: 10,
      floor: 3,
      floorImageUrl: '/static/floors/eng-3f.png',
      isShortcut: false,
      name: '신공학관 3층',
      points: [
        { nodeId: 1, x: 100, y: 200 },
        { nodeId: 2, x: 150, y: 250 },
      ],
    },
    {
      index: 1,
      indoor: false,
      buildingId: null,
      floor: 0,
      floorImageUrl: null,
      isShortcut: true,
      name: '팔정도 지름길',
      points: [
        { nodeId: 3, x: 400, y: 500 },
        { nodeId: 4, x: 600, y: 700 },
      ],
    },
  ],
  steps: [
    {
      index: 0,
      action: 'START',
      text: '신공학관에서 출발',
      position: { x: 100, y: 200 },
      segmentIndex: 0,
      floor: 3,
      seconds: 0,
    },
    {
      index: 1,
      action: 'ARRIVE',
      text: '중앙도서관 도착',
      position: { x: 600, y: 700 },
      segmentIndex: 1,
      floor: 0,
      seconds: 320,
    },
  ],
};

const SAMPLE_BUILDING: BuildingDetailResponse = {
  id: 10,
  name: '신공학관',
  aliases: ['신공', '공학관'],
  position: { x: 1200, y: 2400 },
  photoUrl: null,
  phone: '02-2260-0000',
  operatingHours: '07:00 ~ 22:00',
  floors: [{ floor: 1, label: '1F', floorImageUrl: null }],
  facilities: [{ type: 'CAFE', name: '공학카페', floorDescription: '1층' }],
};

describe('navigationCards', () => {
  describe('type guards', () => {
    it('유효한 경로 카드 UI를 판별한다', () => {
      expect(isNavigationRouteCardUi({ route: SAMPLE_ROUTE })).toBe(true);
      expect(isNavigationRouteCardUi(null)).toBe(false);
      expect(isNavigationRouteCardUi({ route: { summary: {} } })).toBe(false);
    });

    it('유효한 건물 카드 UI를 판별한다', () => {
      expect(isNavigationBuildingCardUi(SAMPLE_BUILDING)).toBe(true);
      expect(isNavigationBuildingCardUi({ id: 1, name: '신공학관' })).toBe(false);
      expect(isNavigationBuildingCardUi([])).toBe(false);
    });
  });

  describe('buildPlaceSummariesFromRoute', () => {
    it('request placeId와 첫/마지막 세그먼트 좌표·층 정보를 반영한다', () => {
      const request: RouteRequest = {
        from: { placeId: 901 },
        to: { placeId: 902 },
      };

      const { fromPlace, toPlace } = buildPlaceSummariesFromRoute(
        SAMPLE_ROUTE,
        request
      );

      expect(fromPlace).toMatchObject({
        id: 901,
        name: '신공학관',
        buildingId: 10,
        floor: 3,
        position: { x: 100, y: 200 },
      });
      expect(toPlace).toMatchObject({
        id: 902,
        name: '중앙도서관',
        buildingId: null,
        floor: 0,
        position: { x: 600, y: 700 },
      });
    });

    it('세그먼트가 비어 있으면 fallbackCenter와 summary id를 사용한다', () => {
      const emptyRoute: RouteResponse = {
        ...SAMPLE_ROUTE,
        segments: [],
      };
      const fallback = { x: 555, y: 666 };

      const { fromPlace, toPlace } = buildPlaceSummariesFromRoute(
        emptyRoute,
        undefined,
        fallback
      );

      expect(fromPlace.id).toBe(101);
      expect(fromPlace.position).toEqual(fallback);
      expect(toPlace.id).toBe(202);
      expect(toPlace.position).toEqual(fallback);
    });
  });

  describe('getCardsArtifactTitle', () => {
    it('첫 카드 toolName에 맞는 아티팩트 제목을 반환한다', () => {
      expect(
        getCardsArtifactTitle([{ toolName: 'cafeteria_get_menu', ui: {} }])
      ).toBe('학식 메뉴 보기');
      expect(
        getCardsArtifactTitle([{ toolName: 'notice_search', ui: {} }])
      ).toBe('학교 공지 검색 결과 보기');
      expect(
        getCardsArtifactTitle([{ toolName: 'notice_get_detail', ui: {} }])
      ).toBe('학교 공지 상세 보기');
      expect(getCardsArtifactTitle([{ toolName: 'unknown_tool', ui: {} }])).toBe(
        '답변 상세 카드 보기'
      );
      expect(getCardsArtifactTitle([])).toBe('답변 상세 카드 보기');
    });
  });

  describe('buildArtifactsFromCards', () => {
    it('카드가 없거나 빈 배열이면 빈 배열을 반환한다', () => {
      expect(buildArtifactsFromCards(undefined, 1)).toEqual([]);
      expect(buildArtifactsFromCards([], 1)).toEqual([]);
    });

    it('ROUTE -> BUILDING -> CARDS 우선순위로 정렬하고 경로 옵션을 보존한다', () => {
      const cards: ChatCard[] = [
        { toolName: 'cafeteria_get_menu', ui: { date: '2026-12-05' } },
        {
          toolName: 'navigation_get_building',
          ui: SAMPLE_BUILDING as unknown as Record<string, unknown>,
        },
        {
          toolName: 'navigation_find_route',
          ui: {
            request: {
              from: { placeId: 101 },
              to: { placeId: 202 },
              options: {
                mode: 'EASIEST',
                avoidRoad: true,
                avoidStairs: true,
              },
            },
            route: SAMPLE_ROUTE,
          },
        },
      ];

      const artifacts = buildArtifactsFromCards(cards, 42);

      expect(artifacts.map((a) => a.kind)).toEqual([
        'ROUTE',
        'BUILDING',
        'CARDS',
      ]);
      expect(artifacts[0]).toMatchObject({
        id: 'nav-route-42-2',
        title: '신공학관 → 중앙도서관',
        mode: 'EASIEST',
        avoidRoad: true,
        avoidStairs: true,
      });
      expect(artifacts[1]).toMatchObject({
        id: 'nav-building-42-1',
        title: '신공학관 정보 보기',
      });
      expect(artifacts[2]).toMatchObject({
        id: 'cards-42',
        title: '학식 메뉴 보기',
      });
    });

    it('유효하지 않은 navigation 카드 UI는 일반 CARDS로 폴백한다', () => {
      const cards: ChatCard[] = [
        { toolName: 'navigation_find_route', ui: { invalid: true } },
      ];

      const artifacts = buildArtifactsFromCards(cards, 7);

      expect(artifacts).toHaveLength(1);
      expect(artifacts[0].kind).toBe('CARDS');
      expect(artifacts[0].cards).toHaveLength(1);
    });
  });
});
