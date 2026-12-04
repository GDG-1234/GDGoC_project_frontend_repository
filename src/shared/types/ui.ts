// 위젯 간에 공유하는 UI 상태 타입 (위젯끼리 직접 import하지 않기 위해 shared에 둔다)

import type {
  BuildingDetailResponse,
  PlaceSummary,
  RouteMode,
  RouteResponse,
} from './api';
import type { ChatCard } from './portal';

/** 지도 클릭으로 선택할 대상. null이면 지도 선택 모드가 꺼진 상태 */
export type MapPickTarget = 'FROM' | 'TO' | null;

/** 좌측 사이드바 활성 섹션 */
export type NavSectionKey = 'chat' | 'map' | 'timetable' | 'saved' | 'notice';

/** 우측 아티팩트 패널 종류 */
export type ArtifactKind = 'map' | 'notice' | 'timetable' | null;

/** 사이드바 상단 빠른 검증 루트 프리셋 */
export interface RoutePreset {
  label: string;
  from: string;
  to: string;
}

/** 채팅 메시지와 아티팩트 패널 간에 주고받는 페이로드 */
export interface ChatArtifactPayload {
  id: string;
  kind: 'ROUTE' | 'BUILDING' | 'NOTICE' | 'CARDS';
  title: string;
  fromPlace?: PlaceSummary | null;
  toPlace?: PlaceSummary | null;
  routeResult?: RouteResponse | null;
  mode?: RouteMode;
  avoidRoad?: boolean;
  avoidStairs?: boolean;
  buildingDetail?: BuildingDetailResponse | null;
  cards?: ChatCard[];
}
