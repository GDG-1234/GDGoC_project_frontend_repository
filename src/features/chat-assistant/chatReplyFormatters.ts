import { formatDurationText } from '../../shared/api/apiClient';
import type {
  BuildingDetailResponse,
  PlaceSummary,
  RouteMode,
  RouteResponse,
} from '../../shared/types/api';
import type { PortalTopic } from './parseCampusQuery';

export function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function buildPortalReply(topic: PortalTopic): {
  text: string;
  suggestions: string[];
} {
  switch (topic) {
    case 'CAFETERIA':
      return {
        text:
          '오늘의 학생식당 메뉴 조회 기능은 캠퍼스 포털 확장 단계에서 연동 준비 중이에요.\n' +
          '대신 상록원 위치나 가는 길은 지도 아티팩트에서 바로 안내해 드릴 수 있습니다.',
        suggestions: ['후문에서 상록원 가는 길 알려줘', '상록원 정보 알려줘'],
      };
    case 'LIBRARY':
      return {
        text:
          '도서 검색과 열람실 좌석 현황은 포털 확장 단계에서 연결될 예정이에요.\n' +
          '중앙도서관 위치와 운영시간·편의시설은 지금 바로 확인해 드릴 수 있습니다.',
        suggestions: ['정문에서 중앙도서관 가는 길', '중앙도서관 편의시설 알려줘'],
      };
    case 'NOTICE':
      return {
        text:
          '이번 주 학사 일정과 주요 공지 요약은 포털 통합 단계에서 연결될 예정이에요.\n' +
          '오른쪽 공지 아티팩트에서 예정 안내 항목을 확인하거나 관련 건물로 이동할 수 있습니다.',
        suggestions: [
          '혜화관에서 신공학관 3층까지 길 알려줘',
          '정문에서 중앙도서관 가는 길',
        ],
      };
    case 'HELP':
    default:
      return {
        text:
          '동국대 캠퍼스 길안내와 건물 정보를 대화로 물어보실 수 있어요.\n' +
          '예: "혜화관에서 신공학관 3층 가는 길", "정문 → 중앙도서관 편한 길", "과학관 편의시설"',
        suggestions: [
          '혜화관에서 신공학관 3층까지 길 알려줘',
          '동대입구 방향 입구에서 문화관 B1층 가는 길',
          '과학관 편의시설 알려줘',
        ],
      };
  }
}

export function formatRouteReply(
  from: PlaceSummary,
  to: PlaceSummary,
  res: RouteResponse,
  mode: RouteMode,
  avoidRoad: boolean,
  avoidStairs: boolean,
  usedDefaultOrigin: boolean
): string {
  const { summary, steps } = res;
  const optionLabel = [
    mode === 'EASIEST' ? '편한 길' : '빠른 길',
    avoidRoad ? '차도 피하기' : null,
    avoidStairs ? '계단 피하기' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const lines: string[] = [];
  if (usedDefaultOrigin) {
    lines.push(`출발지가 지정되지 않아 '${from.name}' 출발 기준으로 안내할게요.`);
  }
  lines.push(
    `${from.name}에서 ${to.name}까지(${optionLabel}) ${formatDurationText(
      summary.totalSeconds
    )} 정도 걸려요.`
  );
  lines.push(
    `예상 열량은 ${summary.totalKcal} kcal, 실내 층변경은 ${summary.floorChanges}회입니다.`
  );
  if (summary.usesShortcut && summary.savedSeconds && summary.savedSeconds > 0) {
    lines.push(
      `★ 학교 지름길이 포함되어 일반 길보다 ${formatDurationText(
        summary.savedSeconds
      )} 더 빨라요.`
    );
  }
  const preview = steps.slice(1, 3).map((s) => `${s.index + 1}. ${s.text}`);
  if (preview.length > 0) {
    lines.push(preview.join('\n'));
  }
  return lines.join('\n\n');
}

export function formatBuildingReply(detail: BuildingDetailResponse): string {
  const floors = detail.floors.map((f) => f.label).join(' · ') || '정보 없음';
  const facilities =
    detail.facilities.length > 0
      ? detail.facilities
          .map((fac) => `${fac.name}(${fac.floorDescription})`)
          .join(', ')
      : '등록된 편의시설 없음';

  return [
    `${detail.name} 정보를 오른쪽 지도 아티팩트에 표시해 두었어요.`,
    `• 운영 시간: ${detail.operatingHours || '-'}\n• 전화번호: ${
      detail.phone || '-'
    }\n• 보유 층: ${floors}\n• 편의시설: ${facilities}`,
  ].join('\n\n');
}
