import { describe, expect, it } from 'vitest';
import type {
  BuildingDetailResponse,
  PlaceSummary,
  RouteResponse,
} from '../../shared/types/api';
import {
  buildPortalReply,
  createId,
  formatBuildingReply,
  formatRouteReply,
} from './chatReplyFormatters';

const FROM_PLACE: PlaceSummary = {
  id: 1,
  name: '정문',
  category: 'ENTRANCE',
  buildingId: null,
  buildingName: null,
  floor: 0,
  position: { x: 100, y: 200 },
};

const TO_PLACE: PlaceSummary = {
  id: 2,
  name: '신공학관',
  category: 'BUILDING',
  buildingId: 10,
  buildingName: '신공학관',
  floor: 3,
  position: { x: 400, y: 500 },
};

const SAMPLE_ROUTE: RouteResponse = {
  summary: {
    from: { id: 1, name: '정문' },
    to: { id: 2, name: '신공학관' },
    totalSeconds: 300,
    totalKcal: 22,
    floorChanges: 1,
    usesRoad: false,
    usesShortcut: true,
    savedSeconds: 60,
  },
  segments: [],
  steps: [
    {
      index: 0,
      action: 'START',
      text: '정문에서 출발',
      position: { x: 100, y: 200 },
      segmentIndex: 0,
      floor: 0,
      seconds: 0,
    },
    {
      index: 1,
      action: 'WALK',
      text: '팔정도 방향으로 직진',
      position: { x: 200, y: 300 },
      segmentIndex: 0,
      floor: 0,
      seconds: 120,
    },
    {
      index: 2,
      action: 'ELEVATOR',
      text: '엘리베이터로 3층 이동',
      position: { x: 350, y: 450 },
      segmentIndex: 0,
      floor: 3,
      seconds: 90,
    },
    {
      index: 3,
      action: 'ARRIVE',
      text: '신공학관 도착',
      position: { x: 400, y: 500 },
      segmentIndex: 0,
      floor: 3,
      seconds: 90,
    },
  ],
};

describe('chatReplyFormatters', () => {
  it('createId는 접두사로 시작하는 고유 식별자를 생성한다', () => {
    const a = createId('msg');
    const b = createId('msg');
    expect(a.startsWith('msg-')).toBe(true);
    expect(b.startsWith('msg-')).toBe(true);
    expect(a).not.toBe(b);
  });

  it('buildPortalReply는 각 토픽별 안내 문구와 추천 질문을 반환한다', () => {
    expect(buildPortalReply('CAFETERIA').text).toContain('학생식당');
    expect(buildPortalReply('LIBRARY').text).toContain('도서 검색');
    expect(buildPortalReply('NOTICE').text).toContain('학사 일정');
    expect(buildPortalReply('HELP').suggestions.length).toBeGreaterThan(0);
  });

  it('formatRouteReply는 옵션·기본 출발지·지름길 단축·단계 미리보기를 포함한다', () => {
    const reply = formatRouteReply(
      FROM_PLACE,
      TO_PLACE,
      SAMPLE_ROUTE,
      'EASIEST',
      true,
      true,
      true
    );

    expect(reply).toContain("출발지가 지정되지 않아 '정문' 출발 기준으로 안내할게요.");
    expect(reply).toContain('정문에서 신공학관까지(편한 길 · 차도 피하기 · 계단 피하기) 약 5분 정도 걸려요.');
    expect(reply).toContain('예상 열량은 22 kcal, 실내 층변경은 1회입니다.');
    expect(reply).toContain('★ 학교 지름길이 포함되어 일반 길보다 약 1분 더 빨라요.');
    expect(reply).toContain('2. 팔정도 방향으로 직진');
    expect(reply).toContain('3. 엘리베이터로 3층 이동');
    expect(reply).not.toContain('4. 신공학관 도착');
  });

  it('formatRouteReply는 기본 출발지 미사용·지름길 미포함 시 해당 문구를 생략한다', () => {
    const plainRoute: RouteResponse = {
      ...SAMPLE_ROUTE,
      summary: {
        ...SAMPLE_ROUTE.summary,
        usesShortcut: false,
        savedSeconds: null,
      },
      steps: [SAMPLE_ROUTE.steps[0]],
    };

    const reply = formatRouteReply(
      FROM_PLACE,
      TO_PLACE,
      plainRoute,
      'FASTEST',
      false,
      false,
      false
    );

    expect(reply).not.toContain('출발지가 지정되지 않아');
    expect(reply).toContain('(빠른 길)');
    expect(reply).not.toContain('지름길');
  });

  it('formatBuildingReply는 보유 층·편의시설 및 누락 필드 폴백을 표기한다', () => {
    const fullBuilding: BuildingDetailResponse = {
      id: 10,
      name: '신공학관',
      aliases: ['신공'],
      position: { x: 100, y: 200 },
      photoUrl: null,
      phone: '02-2260-0000',
      operatingHours: '07:00 ~ 22:00',
      floors: [
        { floor: 1, label: '1F', floorImageUrl: null },
        { floor: 3, label: '3F', floorImageUrl: null },
      ],
      facilities: [{ type: 'CAFE', name: '공학카페', floorDescription: '1층' }],
    };

    const fullText = formatBuildingReply(fullBuilding);
    expect(fullText).toContain('신공학관 정보');
    expect(fullText).toContain('07:00 ~ 22:00');
    expect(fullText).toContain('02-2260-0000');
    expect(fullText).toContain('1F · 3F');
    expect(fullText).toContain('공학카페(1층)');

    const emptyBuilding: BuildingDetailResponse = {
      ...fullBuilding,
      phone: null,
      operatingHours: null,
      floors: [],
      facilities: [],
    };
    const emptyText = formatBuildingReply(emptyBuilding);
    expect(emptyText).toContain('운영 시간: -');
    expect(emptyText).toContain('전화번호: -');
    expect(emptyText).toContain('보유 층: 정보 없음');
    expect(emptyText).toContain('편의시설: 등록된 편의시설 없음');
  });
});
