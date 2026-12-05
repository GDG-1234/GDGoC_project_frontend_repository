import type { PromptSuggestionItem } from '../../widgets/chat-panel/ChatPanel';
import type { PortalNoticeItem } from '../../widgets/portal-artifact/PortalArtifactPanel';

export const LIVE_SUGGESTIONS: PromptSuggestionItem[] = [
  { label: '다음 수업 가는 길 알려줘', icon: 'calendar' },
  { label: '혜화관에서 신공학관 3층까지 길 알려줘', icon: 'map' },
  { label: '오늘 학생식당 점심 메뉴 알려줘', icon: 'bookmark' },
  { label: '이번 주 주요 학사 일정 확인하기', icon: 'notice' },
];

export const MOCK_SUGGESTIONS: PromptSuggestionItem[] = [
  { label: '팔정도에서 신공학관 4142호까지 길 알려줘', icon: 'map' },
  { label: '명진관 편의시설이랑 운영시간 알려줘', icon: 'bookmark' },
  { label: '이번 주 주요 학사 일정 확인하기', icon: 'notice' },
];

export const PORTAL_NOTICE_ITEMS: PortalNoticeItem[] = [
  {
    category: '서비스',
    title: '캠퍼스 2D 실내 길안내 및 층 단면도 기능이 연동되었어요',
    meta: 'v1 길안내 · 혜화관 → 신공학관 3층 바로 보기',
    followUpPrompt: '혜화관에서 신공학관 3층까지 길 알려줘',
  },
  {
    category: '학식 (예정)',
    title: '오늘의 학생식당(상록원·남산학사) 메뉴 통합 준비 중',
    meta: '포털 확장 예정 · 상록원 가는 길 보기',
    followUpPrompt: '후문에서 상록원 가는 길 알려줘',
  },
  {
    category: '학사·도서 (예정)',
    title: '학사 공지 · 도서 검색 · 채용 일정 모아보기 준비 중',
    meta: '포털 확장 예정 · 중앙도서관 정보 보기',
    followUpPrompt: '중앙도서관 편의시설 알려줘',
  },
];
