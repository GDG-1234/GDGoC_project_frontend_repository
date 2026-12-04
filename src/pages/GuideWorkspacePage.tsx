import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  parseCampusQuery,
  PortalTopic,
  resolveBuildingByQuery,
  resolvePlaceByQuery,
} from '../features/chat-assistant/parseCampusQuery';
import { buildArtifactsFromCards } from '../features/chat-assistant/navigationCards';
import {
  ApiClientError,
  calculateRoute,
  fetchBuildingDetail,
  fetchNearestPlace,
  formatDurationText,
  formatFloorLabel,
  formatStepActionLabel,
  searchPlaces,
} from '../shared/api/apiClient';
import {
  useBuildingsQuery,
  useMapInfoQuery,
} from '../shared/api/useMapQueries';
import { useRouteUiStore } from '../shared/store/useRouteUiStore';
import {
  DEFAULT_ARTIFACT_TITLE,
  useWorkspaceUiStore,
} from '../shared/store/useWorkspaceUiStore';
import {
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
} from '../shared/api/firebaseAuth';
import {
  createConversation,
  fetchConversationDetail,
  fetchMe,
  PortalApiError,
  sendConversationMessage,
} from '../shared/api/portalApi';
import { clearSessionQueryCache } from '../shared/api/queryClient';
import {
  invalidateConversationsCache,
  prependConversationCache,
  useConversationsQuery,
  useDeleteConversationMutation,
} from '../shared/api/usePortalQueries';
import { fetchNextCourse } from '../shared/api/timetableApi';
import { MOCK_MAP_INFO, MOCK_PLACES } from '../shared/data/mockApiV1Data';
import {
  BuildingDetailResponse,
  PlaceSummary,
  Point,
  RouteMode,
  RouteResponse,
} from '../shared/types/api';
import {
  MessageResponse,
  UserResponse,
} from '../shared/types/portal';
import { NextCourseResponse } from '../shared/types/timetable';
import { Icon } from '../shared/ui/Icon';
import { ArtifactRouteSearchBar } from '../widgets/artifact-search/ArtifactRouteSearchBar';
import { ArtifactStepsPanel } from '../widgets/artifact-steps/ArtifactStepsPanel';
import { BuildingDetailPanel } from '../widgets/building-detail/BuildingDetailPanel';
import {
  ChatArtifactPayload,
  ChatMessage,
  ChatPanel,
  PromptSuggestionItem,
} from '../widgets/chat-panel/ChatPanel';
import { Map2DViewer } from '../widgets/map-2d-viewer/Map2DViewer';
import {
  NavSectionKey,
  NavSidebar,
} from '../widgets/nav-sidebar/NavSidebar';
import {
  PortalArtifactPanel,
  PortalNoticeItem,
} from '../widgets/portal-artifact/PortalArtifactPanel';
import { TimetablePanel } from '../widgets/timetable-panel/TimetablePanel';

const LIVE_SUGGESTIONS: PromptSuggestionItem[] = [
  { label: '다음 수업 가는 길 알려줘', icon: 'calendar' },
  { label: '혜화관에서 신공학관 3층까지 길 알려줘', icon: 'map' },
  { label: '오늘 학생식당 점심 메뉴 알려줘', icon: 'bookmark' },
  { label: '이번 주 주요 학사 일정 확인하기', icon: 'notice' },
];

const MOCK_SUGGESTIONS: PromptSuggestionItem[] = [
  { label: '팔정도에서 신공학관 4142호까지 길 알려줘', icon: 'map' },
  { label: '명진관 편의시설이랑 운영시간 알려줘', icon: 'bookmark' },
  { label: '이번 주 주요 학사 일정 확인하기', icon: 'notice' },
];

const PORTAL_NOTICE_ITEMS: PortalNoticeItem[] = [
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

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const REMAINING_QUOTA_STORAGE_KEY = 'akobot_remaining_today_v1';

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readStoredRemainingToday(userId: number): number | null {
  try {
    const raw = window.sessionStorage.getItem(REMAINING_QUOTA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      userId?: number;
      date?: string;
      count?: number;
    };
    if (
      parsed.userId === userId &&
      parsed.date === getLocalDateKey() &&
      typeof parsed.count === 'number'
    ) {
      return parsed.count;
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

function writeStoredRemainingToday(userId: number, count: number): void {
  try {
    window.sessionStorage.setItem(
      REMAINING_QUOTA_STORAGE_KEY,
      JSON.stringify({ userId, date: getLocalDateKey(), count })
    );
  } catch {
    // ignore storage write error
  }
}

function clearStoredRemainingToday(): void {
  try {
    window.sessionStorage.removeItem(REMAINING_QUOTA_STORAGE_KEY);
  } catch {
    // ignore storage remove error
  }
}

function mapServerMessage(
  msg: MessageResponse,
  fallbackCenter?: Point
): ChatMessage {
  const artifacts = buildArtifactsFromCards(msg.cards, msg.id, fallbackCenter);
  return {
    id: `srv-${msg.id}`,
    role: msg.role,
    text: msg.content,
    artifact: artifacts[0],
    artifacts: artifacts.length > 1 ? artifacts : undefined,
  };
}

function buildPortalReply(topic: PortalTopic): {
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

function formatRouteReply(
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

function formatBuildingReply(detail: BuildingDetailResponse): string {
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

export const GuideWorkspacePage: React.FC = () => {
  const useMock = useRouteUiStore((s) => s.useMock);
  const fromPlace = useRouteUiStore((s) => s.fromPlace);
  const toPlace = useRouteUiStore((s) => s.toPlace);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);
  const activeStepIndex = useRouteUiStore((s) => s.activeStepIndex);
  const mapPickTarget = useRouteUiStore((s) => s.mapPickTarget);
  const setUseMock = useRouteUiStore((s) => s.setUseMock);
  const setFromPlace = useRouteUiStore((s) => s.setFromPlace);
  const setToPlace = useRouteUiStore((s) => s.setToPlace);
  const swapPlaces = useRouteUiStore((s) => s.swapPlaces);
  const setRouteOptions = useRouteUiStore((s) => s.setRouteOptions);
  const setActiveStepIndex = useRouteUiStore((s) => s.setActiveStepIndex);
  const setMapPickTarget = useRouteUiStore((s) => s.setMapPickTarget);
  const toggleMapPickTarget = useRouteUiStore((s) => s.toggleMapPickTarget);
  const applyRouteSelection = useRouteUiStore((s) => s.applyRouteSelection);
  const clearRouteSelection = useRouteUiStore((s) => s.clearRouteSelection);
  const resetRouteUi = useRouteUiStore((s) => s.resetRouteUi);

  const mapInfoQuery = useMapInfoQuery(useMock);
  const buildingsQuery = useBuildingsQuery(useMock);
  const mapInfo = mapInfoQuery.data ?? MOCK_MAP_INFO;
  const buildings = buildingsQuery.data ?? [];
  const mapLoadError = mapInfoQuery.error ?? buildingsQuery.error;

  const [routeServerError, setRouteServerError] = useState<boolean>(false);
  const hasServerError = routeServerError || Boolean(mapLoadError);
  const [selectedBuilding, setSelectedBuilding] =
    useState<BuildingDetailResponse | null>(null);

  // 경로 탐색 서버 결과 및 로딩 상태
  const [routeResult, setRouteResult] = useState<RouteResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingConversation, setIsLoadingConversation] =
    useState<boolean>(false);

  // 워크스페이스 · 아티팩트 UI 상태 (Zustand)
  const activeSection = useWorkspaceUiStore((s) => s.activeSection);
  const artifact = useWorkspaceUiStore((s) => s.artifact);
  const isStepsSheetOpen = useWorkspaceUiStore((s) => s.isStepsSheetOpen);
  const isSearchOpen = useWorkspaceUiStore((s) => s.isSearchOpen);
  const artifactTitle = useWorkspaceUiStore((s) => s.artifactTitle);
  const artifactSubtitle = useWorkspaceUiStore((s) => s.artifactSubtitle);
  const activeArtifactId = useWorkspaceUiStore((s) => s.activeArtifactId);
  const artifactError = useWorkspaceUiStore((s) => s.artifactError);
  const mobileMenuOpen = useWorkspaceUiStore((s) => s.mobileMenuOpen);
  const artifactHistory = useWorkspaceUiStore((s) => s.artifactHistory);
  const activeCards = useWorkspaceUiStore((s) => s.activeCards);
  const activeCardsTitle = useWorkspaceUiStore((s) => s.activeCardsTitle);
  const isLogoutConfirmOpen = useWorkspaceUiStore((s) => s.isLogoutConfirmOpen);
  const setActiveSection = useWorkspaceUiStore((s) => s.setActiveSection);
  const setArtifact = useWorkspaceUiStore((s) => s.setArtifact);
  const setIsStepsSheetOpen = useWorkspaceUiStore((s) => s.setIsStepsSheetOpen);
  const toggleSearchOpen = useWorkspaceUiStore((s) => s.toggleSearchOpen);
  const setArtifactTitle = useWorkspaceUiStore((s) => s.setArtifactTitle);
  const setArtifactSubtitle = useWorkspaceUiStore((s) => s.setArtifactSubtitle);
  const setActiveArtifactId = useWorkspaceUiStore((s) => s.setActiveArtifactId);
  const setArtifactError = useWorkspaceUiStore((s) => s.setArtifactError);
  const setMobileMenuOpen = useWorkspaceUiStore((s) => s.setMobileMenuOpen);
  const setIsLogoutConfirmOpen = useWorkspaceUiStore(
    (s) => s.setIsLogoutConfirmOpen
  );
  const registerArtifact = useWorkspaceUiStore((s) => s.registerArtifact);
  const clearArtifactHistory = useWorkspaceUiStore(
    (s) => s.clearArtifactHistory
  );
  const openRouteArtifact = useWorkspaceUiStore((s) => s.openRouteArtifact);
  const openBuildingArtifact = useWorkspaceUiStore(
    (s) => s.openBuildingArtifact
  );
  const openNoticeArtifact = useWorkspaceUiStore((s) => s.openNoticeArtifact);
  const openTimetableArtifact = useWorkspaceUiStore(
    (s) => s.openTimetableArtifact
  );
  const closeWorkspaceArtifact = useWorkspaceUiStore((s) => s.closeArtifact);
  const clearActiveArtifactView = useWorkspaceUiStore(
    (s) => s.clearActiveArtifactView
  );
  const resetWorkspaceUi = useWorkspaceUiStore((s) => s.resetWorkspaceUi);

  // 대화 메시지 · 인증 · 서버 대화 상태
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<
    number | null
  >(null);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);

  const conversationsQuery = useConversationsQuery(currentUser !== null);
  const conversations = currentUser ? (conversationsQuery.data ?? []) : [];
  const deleteConversationMutation = useDeleteConversationMutation();

  const requestIdRef = useRef(0);
  const chatSessionVersionRef = useRef(0);
  const swipeStartXRef = useRef<number | null>(null);
  const hadSignedInUserRef = useRef(false);

  const totalSteps = routeResult?.steps.length ?? 0;
  const safeStepIndex =
    activeStepIndex !== null && activeStepIndex >= 0 && activeStepIndex < totalSteps
      ? activeStepIndex
      : 0;
  const activeStep =
    routeResult && totalSteps > 0 ? routeResult.steps[safeStepIndex] : null;

  const moveActiveStep = (nextIndex: number) => {
    if (totalSteps === 0) return;
    setActiveStepIndex(Math.max(0, Math.min(totalSteps - 1, nextIndex)));
  };

  const landmarks: PlaceSummary[] = useMock
    ? MOCK_PLACES.filter(
        (p) => p.category === 'LANDMARK' || p.category === 'ENTRANCE'
      )
    : [];

  const displayedArtifactError =
    artifactError ??
    (mapLoadError instanceof ApiClientError
      ? mapLoadError.message
      : mapLoadError
      ? '백엔드 서버와 연결할 수 없습니다.'
      : null);

  const loadMapAndBuildings = useCallback(async () => {
    setRouteServerError(false);
    setArtifactError(null);
    const [mapRes, buildingsRes] = await Promise.all([
      mapInfoQuery.refetch(),
      buildingsQuery.refetch(),
    ]);
    return !mapRes.isError && !buildingsRes.isError;
  }, [mapInfoQuery, buildingsQuery, setArtifactError]);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuthState((fbUser) => {
      if (!fbUser) {
        if (!active) return;
        chatSessionVersionRef.current += 1;
        setCurrentUser(null);
        setActiveConversationId(null);
        setRemainingToday(null);
        clearStoredRemainingToday();
        clearArtifactHistory();
        if (hadSignedInUserRef.current) {
          hadSignedInUserRef.current = false;
          clearSessionQueryCache();
        }
        setAuthLoading(false);
        return;
      }

      hadSignedInUserRef.current = true;
      setAuthLoading(true);
      setAuthError(null);
      void (async () => {
        try {
          const me = await fetchMe();
          if (!active) return;
          setCurrentUser(me);
          setRemainingToday(readStoredRemainingToday(me.id));
          setRouteServerError(false);
        } catch (err) {
          if (!active) return;
          if (err instanceof PortalApiError) {
            setAuthError(err.message);
            if (
              err.code === 'EMAIL_NOT_ALLOWED' ||
              err.code === 'UNAUTHORIZED'
            ) {
              void signOutFirebase();
            }
          } else {
            setAuthError('사용자 정보를 불러오지 못했어요. 다시 로그인해 주세요.');
          }
          setCurrentUser(null);
        } finally {
          if (active) setAuthLoading(false);
        }
      })();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [clearArtifactHistory]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthLoading(false);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError('Google 로그인에 실패했어요. 팝업 차단을 해제하고 다시 시도해 주세요.');
    }
  };

  const resetSessionWorkspace = useCallback(() => {
    chatSessionVersionRef.current += 1;
    requestIdRef.current += 1;
    setIsLoading(false);
    setIsLoadingConversation(false);
    setMessages([]);
    setActiveConversationId(null);
    setRemainingToday(null);
    clearStoredRemainingToday();
    setRouteResult(null);
    setSelectedBuilding(null);
    resetRouteUi();
    resetWorkspaceUi();
    clearSessionQueryCache();
  }, [resetRouteUi, resetWorkspaceUi]);

  const handleSignOut = async () => {
    setIsLogoutConfirmOpen(false);
    setAuthError(null);
    resetSessionWorkspace();
    await signOutFirebase();
  };

  useEffect(() => {
    if (!isLogoutConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLogoutConfirmOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLogoutConfirmOpen, setIsLogoutConfirmOpen]);

  const handleSelectConversation = async (convId: number) => {
    const sessionVer = ++chatSessionVersionRef.current;
    setIsLoading(false);
    setIsLoadingConversation(true);
    setActiveSection('chat');
    try {
      const detail = await fetchConversationDetail(convId);
      if (sessionVer !== chatSessionVersionRef.current) return;
      setActiveConversationId(detail.id);
      setMessages(
        detail.messages.map((m) => mapServerMessage(m, mapInfo.defaultCenter))
      );
      clearRouteSelection();
      setRouteResult(null);
      setSelectedBuilding(null);
      clearActiveArtifactView({
        title: detail.title,
        closeArtifactPanel: true,
      });
    } catch (err) {
      if (sessionVer !== chatSessionVersionRef.current) return;
      const msg =
        err instanceof PortalApiError
          ? err.message
          : '대화 내용을 불러오지 못했어요.';
      appendAssistantMessage(msg, { isError: true });
      if (err instanceof PortalApiError && err.code === 'CONVERSATION_NOT_FOUND') {
        void invalidateConversationsCache();
      }
    } finally {
      if (sessionVer === chatSessionVersionRef.current) {
        setIsLoadingConversation(false);
      }
    }
  };

  const handleDeleteConversation = async (convId: number) => {
    try {
      await deleteConversationMutation.mutateAsync(convId);
      if (activeConversationId === convId) {
        chatSessionVersionRef.current += 1;
        setIsLoading(false);
        setIsLoadingConversation(false);
        setActiveConversationId(null);
        setMessages([]);
        clearRouteSelection();
        setRouteResult(null);
        setSelectedBuilding(null);
        clearActiveArtifactView({
          closeArtifactPanel: artifact === 'notice' || artifact === 'map',
        });
      }
    } catch (err) {
      const msg =
        err instanceof PortalApiError
          ? err.message
          : '대화를 삭제하지 못했어요.';
      appendAssistantMessage(msg, { isError: true });
    }
  };

  const appendAssistantMessage = (
    text: string,
    extra?: Partial<Omit<ChatMessage, 'id' | 'role' | 'text'>>
  ) => {
    setMessages((prev) => [
      ...prev,
      {
        id: createId('msg-ai'),
        role: 'assistant',
        text,
        ...extra,
      },
    ]);
  };

  const applyRouteState = (
    from: PlaceSummary,
    to: PlaceSummary,
    res: RouteResponse,
    nextMode: RouteMode,
    nextAvoidRoad: boolean,
    nextAvoidStairs: boolean,
    artifactId: string
  ) => {
    applyRouteSelection({
      from,
      to,
      mode: nextMode,
      avoidRoad: nextAvoidRoad,
      avoidStairs: nextAvoidStairs,
    });
    setRouteResult(res);
    setSelectedBuilding(null);
    openRouteArtifact({
      title: `${from.name} → ${to.name}`,
      artifactId,
    });
  };

  const handleFallbackToMock = () => {
    setUseMock(true);
    setRouteServerError(false);
    clearRouteSelection();
    setRouteResult(null);
    setSelectedBuilding(null);
    setActiveArtifactId(null);
    setArtifactTitle('동국대 2D 캠퍼스 지도 (Mock)');
    setArtifactError(null);
    if (messages.length > 0) {
      appendAssistantMessage(
        '오프라인 Mock 데이터 모드로 전환했어요. 아래 추천 질문을 누르거나 지도에서 건물을 선택해 보세요.',
        {
          suggestions: MOCK_SUGGESTIONS.slice(0, 2).map((s) => s.label),
        }
      );
    }
  };

  const handleRetryLiveServer = () => {
    setUseMock(false);
    clearRouteSelection();
    setRouteResult(null);
    setSelectedBuilding(null);
    setActiveArtifactId(null);
    setArtifactTitle('동국대 2D 캠퍼스 지도');
    setArtifactError(null);
  };

  const runRouteAndAnnounce = async (
    from: PlaceSummary,
    to: PlaceSummary,
    nextMode: RouteMode,
    nextAvoidRoad: boolean,
    nextAvoidStairs: boolean,
    usedDefaultOrigin = false
  ) => {
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setArtifactError(null);
    try {
      const res = await calculateRoute({
        from: { placeId: from.id },
        to: { placeId: to.id },
        options: {
          mode: nextMode,
          avoidRoad: nextAvoidRoad,
          avoidStairs: nextAvoidStairs,
          compare: true,
        },
      });
      if (reqId !== requestIdRef.current) return;

      const artifactId = createId('artifact');
      const payload: ChatArtifactPayload = {
        id: artifactId,
        kind: 'ROUTE',
        title: `${from.name} → ${to.name}`,
        fromPlace: from,
        toPlace: to,
        routeResult: res,
        mode: nextMode,
        avoidRoad: nextAvoidRoad,
        avoidStairs: nextAvoidStairs,
      };
      registerArtifact(payload);
      applyRouteState(
        from,
        to,
        res,
        nextMode,
        nextAvoidRoad,
        nextAvoidStairs,
        artifactId
      );
      appendAssistantMessage(
        formatRouteReply(
          from,
          to,
          res,
          nextMode,
          nextAvoidRoad,
          nextAvoidStairs,
          usedDefaultOrigin
        ),
        { artifact: payload }
      );
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      const isConnErr =
        err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
      if (isConnErr) setRouteServerError(true);
      const errMsg =
        err instanceof ApiClientError
          ? err.message
          : '경로를 계산하는 중 문제가 발생했어요.';
      setArtifactError(errMsg);
      appendAssistantMessage(errMsg, {
        isError: true,
        canFallbackToMock: isConnErr && !useMock,
        suggestions:
          !isConnErr && (nextAvoidRoad || nextMode === 'EASIEST')
            ? [`${from.name}에서 ${to.name} 빠른 길로 알려줘`]
            : undefined,
      });
    } finally {
      if (reqId === requestIdRef.current) setIsLoading(false);
    }
  };

  const handleSendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    // 다음 수업 길안내 빠른 진입 (시간표 API는 AI 없이 바로 동작)
    if (text === '다음 수업 가는 길 알려줘') {
      if (!currentUser) {
        selectSection('timetable');
        return;
      }
      const sessionVer = chatSessionVersionRef.current;
      setIsLoading(true);
      try {
        const res = await fetchNextCourse({ mode, avoidStairs });
        if (sessionVer !== chatSessionVersionRef.current) return;
        if (res.route) {
          const payload = handleOpenNextCourseRoute(res, { mode, avoidStairs });
          setMessages((prev) => [
            ...prev,
            { id: createId('msg-user'), role: 'user', text },
            {
              id: createId('msg-bot'),
              role: 'assistant',
              text: res.message,
              artifact: payload ?? undefined,
            },
          ]);
          return;
        }
      } catch {
        if (sessionVer !== chatSessionVersionRef.current) return;
        // 실패 시 시간표 패널에서 재시도·안내
      } finally {
        if (sessionVer === chatSessionVersionRef.current) {
          setIsLoading(false);
        }
      }
      selectSection('timetable');
      return;
    }

    // 로그인 사용자는 백엔드 인증·채팅 API(/conversations)로 전송
    if (currentUser) {
      if (text.length > 2000) {
        appendAssistantMessage('메시지는 2,000자 이하로 입력해 주세요.', {
          isError: true,
        });
        return;
      }

      const sessionVer = chatSessionVersionRef.current;
      const optimisticId = createId('msg-user');
      setMessages((prev) => [
        ...prev,
        { id: optimisticId, role: 'user', text },
      ]);
      setIsLoading(true);

      try {
        let convId = activeConversationId;
        if (convId === null) {
          const created = await createConversation();
          if (sessionVer !== chatSessionVersionRef.current) {
            void invalidateConversationsCache();
            return;
          }
          convId = created.id;
          setActiveConversationId(convId);
          prependConversationCache(created);
        }

        const res = await sendConversationMessage(convId, { content: text });
        if (sessionVer !== chatSessionVersionRef.current) {
          void invalidateConversationsCache();
          return;
        }
        const userMsg = mapServerMessage(res.userMessage, mapInfo.defaultCenter);
        const assistantMsg = mapServerMessage(
          res.assistantMessage,
          mapInfo.defaultCenter
        );

        setMessages((prev) => [
          ...prev.filter((m) => m.id !== optimisticId),
          userMsg,
          assistantMsg,
        ]);
        setRemainingToday(res.remainingToday);
        writeStoredRemainingToday(currentUser.id, res.remainingToday);

        if (assistantMsg.artifact) {
          registerArtifact(assistantMsg.artifact);
          handleOpenArtifact(assistantMsg.artifact);
        }

        void invalidateConversationsCache();
      } catch (err) {
        if (sessionVer !== chatSessionVersionRef.current) return;
        if (err instanceof PortalApiError) {
          if (err.code === 'CONVERSATION_NOT_FOUND') {
            setActiveConversationId(null);
            void invalidateConversationsCache();
          }
          appendAssistantMessage(err.message, { isError: true });
        } else {
          appendAssistantMessage(
            '메시지를 전송하는 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.',
            { isError: true }
          );
        }
      } finally {
        if (sessionVer === chatSessionVersionRef.current) {
          setIsLoading(false);
        }
      }
      return;
    }

    setMessages((prev) => [
      ...prev,
      { id: createId('msg-user'), role: 'user', text },
    ]);

    const intent = parseCampusQuery(text, buildings);

    if (intent.kind === 'PORTAL_INFO') {
      const reply = buildPortalReply(intent.topic);
      if (intent.topic === 'NOTICE' || intent.topic === 'CAFETERIA' || intent.topic === 'LIBRARY') {
        const artifactId = createId('artifact');
        const noticePayload: ChatArtifactPayload = {
          id: artifactId,
          kind: 'NOTICE',
          title: '학사 공지 · 캠퍼스 안내 보기',
        };
        registerArtifact(noticePayload);
        openNoticeArtifact({ artifactId });
        appendAssistantMessage(reply.text, {
          artifact: noticePayload,
          suggestions: reply.suggestions,
        });
      } else {
        appendAssistantMessage(reply.text, { suggestions: reply.suggestions });
      }
      return;
    }

    if (intent.kind === 'ROUTE') {
      const nextMode = intent.mode ?? mode;
      const nextAvoidRoad = intent.avoidRoad ?? avoidRoad;
      const usedDefaultOrigin = !intent.fromQuery && !fromPlace;
      setIsLoading(true);
      try {
        const [resolvedFrom, resolvedTo] = await Promise.all([
          intent.fromQuery
            ? resolvePlaceByQuery(intent.fromQuery)
            : Promise.resolve(fromPlace ?? (await resolvePlaceByQuery('정문'))),
          resolvePlaceByQuery(intent.toQuery),
        ]);

        if (!resolvedFrom || !resolvedTo) {
          setIsLoading(false);
          const missing = !resolvedFrom
            ? intent.fromQuery || '출발지'
            : intent.toQuery;
          appendAssistantMessage(
            `'${missing}'에 해당하는 장소를 찾지 못했어요. 건물 이름이나 층을 확인해서 다시 물어봐 주세요.`,
            {
              isError: true,
              suggestions: (useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS)
                .slice(0, 2)
                .map((s) => s.label),
            }
          );
          return;
        }

        await runRouteAndAnnounce(
          resolvedFrom,
          resolvedTo,
          nextMode,
          nextAvoidRoad,
          avoidStairs,
          usedDefaultOrigin
        );
      } catch (err) {
        setIsLoading(false);
        const isConnErr =
          err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
        if (isConnErr) setRouteServerError(true);
        const msg =
          err instanceof ApiClientError
            ? err.message
            : '서버와 통신하지 못했어요. 백엔드 서버 상태를 확인해 주세요.';
        setArtifactError(msg);
        appendAssistantMessage(msg, {
          isError: true,
          canFallbackToMock: !useMock,
        });
      }
      return;
    }

    setIsLoading(true);
    try {
      const matchedBuilding = resolveBuildingByQuery(intent.query, buildings);
      if (matchedBuilding) {
        const detail = await fetchBuildingDetail(matchedBuilding.id);
        const artifactId = createId('artifact');
        const payload: ChatArtifactPayload = {
          id: artifactId,
          kind: 'BUILDING',
          title: `${detail.name} 정보 보기`,
          buildingDetail: detail,
        };
        registerArtifact(payload);
        setSelectedBuilding(detail);
        openBuildingArtifact({
          title: `${detail.name} 정보`,
          artifactId,
        });
        appendAssistantMessage(formatBuildingReply(detail), {
          artifact: payload,
          suggestions: [`정문에서 ${detail.name} 가는 길 알려줘`],
        });
        return;
      }

      const place = await resolvePlaceByQuery(intent.query);
      if (place && place.buildingId !== null) {
        const detail = await fetchBuildingDetail(place.buildingId);
        const artifactId = createId('artifact');
        const payload: ChatArtifactPayload = {
          id: artifactId,
          kind: 'BUILDING',
          title: `${detail.name} 정보 보기`,
          buildingDetail: detail,
        };
        registerArtifact(payload);
        setSelectedBuilding(detail);
        openBuildingArtifact({
          title: `${detail.name} 정보`,
          artifactId,
        });
        appendAssistantMessage(formatBuildingReply(detail), {
          artifact: payload,
          suggestions: [`정문에서 ${place.name} 가는 길 알려줘`],
        });
        return;
      }

      if (place) {
        appendAssistantMessage(
          `'${place.name}'은(는) 교내 주요 지점(${formatFloorLabel(
            place.floor
          )})이에요. 어디로 이동할지 함께 말씀해 주세요!`,
          {
            suggestions: [
              `${place.name}에서 신공학관 3층 가는 길`,
              `정문에서 ${place.name} 가는 길`,
            ],
          }
        );
        return;
      }

      appendAssistantMessage(
        `'${text}'에 맞는 장소나 경로를 찾지 못했어요. 출발지·도착지나 건물 이름을 포함해 질문해 보세요.`,
        {
          suggestions: (useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS).map(
            (s) => s.label
          ),
        }
      );
    } catch (err) {
      const isConnErr =
        err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
      if (isConnErr) setRouteServerError(true);
      const msg =
        err instanceof ApiClientError
          ? err.message
          : '서버와 통신하는 중 오류가 발생했어요.';
      setArtifactError(msg);
      appendAssistantMessage(msg, {
        isError: true,
        canFallbackToMock: !useMock,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenArtifact = (payload: ChatArtifactPayload) => {
    if (payload.kind === 'CARDS' && payload.cards) {
      openNoticeArtifact({
        artifactId: payload.id,
        cards: payload.cards,
        cardsTitle: payload.title,
      });
      return;
    }

    if (payload.kind === 'NOTICE') {
      openNoticeArtifact({ artifactId: payload.id });
      return;
    }

    if (
      payload.kind === 'ROUTE' &&
      payload.routeResult &&
      payload.fromPlace &&
      payload.toPlace
    ) {
      requestIdRef.current += 1;
      applyRouteState(
        payload.fromPlace,
        payload.toPlace,
        payload.routeResult,
        payload.mode ?? mode,
        payload.avoidRoad ?? avoidRoad,
        payload.avoidStairs ?? avoidStairs,
        payload.id
      );
    } else if (payload.kind === 'BUILDING' && payload.buildingDetail) {
      setSelectedBuilding(payload.buildingDetail);
      openBuildingArtifact({
        title: `${payload.buildingDetail.name} 정보`,
        artifactId: payload.id,
      });
    }
  };

  const selectSection = (section: NavSectionKey) => {
    setActiveSection(section);

    if (section === 'chat') {
      chatSessionVersionRef.current += 1;
      setIsLoading(false);
      setIsLoadingConversation(false);
      setActiveConversationId(null);
      setMessages([]);
      clearRouteSelection();
      setRouteResult(null);
      setSelectedBuilding(null);
      clearActiveArtifactView({ closeArtifactPanel: true });
      return;
    }

    if (section === 'notice') {
      openNoticeArtifact();
      return;
    }

    if (section === 'timetable') {
      openTimetableArtifact();
      return;
    }

    setIsStepsSheetOpen(false);
    if (section === 'saved') {
      if (!selectedBuilding) setArtifactTitle('건물 · 편의시설 지도');
    } else if (!routeResult) {
      setArtifactTitle(DEFAULT_ARTIFACT_TITLE);
    }
    setArtifact('map');
  };

  const recalculateActiveRouteIfNeeded = async (
    nextMode: RouteMode,
    nextAvoidRoad: boolean,
    nextAvoidStairs: boolean
  ) => {
    setRouteOptions({
      mode: nextMode,
      avoidRoad: nextAvoidRoad,
      avoidStairs: nextAvoidStairs,
    });
    if (!fromPlace || !toPlace) return;
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setArtifactError(null);
    try {
      const res = await calculateRoute({
        from: { placeId: fromPlace.id },
        to: { placeId: toPlace.id },
        options: {
          mode: nextMode,
          avoidRoad: nextAvoidRoad,
          avoidStairs: nextAvoidStairs,
          compare: true,
        },
      });
      if (reqId !== requestIdRef.current) return;
      setRouteResult(res);
      setActiveStepIndex(0);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof ApiClientError) setArtifactError(err.message);
    } finally {
      if (reqId === requestIdRef.current) setIsLoading(false);
    }
  };

  const applyEndpointSelection = async (
    place: PlaceSummary,
    target: 'FROM' | 'TO'
  ) => {
    const nextFrom = target === 'FROM' ? place : fromPlace;
    const nextTo = target === 'TO' ? place : toPlace;
    if (target === 'FROM') setFromPlace(place);
    else setToPlace(place);

    if (nextFrom && nextTo) {
      await runRouteAndAnnounce(nextFrom, nextTo, mode, avoidRoad, avoidStairs);
    } else {
      appendAssistantMessage(
        `'${place.name}'을(를) ${
          target === 'FROM' ? '출발지' : '도착지'
        }로 지정했어요. ${
          target === 'FROM' ? '도착지' : '출발지'
        }도 알려주시면 경로를 그려드릴게요!`
      );
    }
  };

  const handleSwapPlaces = async () => {
    const { nextFrom, nextTo } = swapPlaces();
    if (nextFrom && nextTo) {
      await runRouteAndAnnounce(nextFrom, nextTo, mode, avoidRoad, avoidStairs);
    }
  };

  const handleMapPixelClick = async (x: number, y: number) => {
    const target = mapPickTarget;
    if (!target) return;
    try {
      const nearest = await fetchNearestPlace({ x, y, floor: 0 });
      setMapPickTarget(null);
      await applyEndpointSelection(nearest.place, target);
    } catch (err) {
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleSelectBuildingOnMap = async (buildingId: number) => {
    try {
      const detail = await fetchBuildingDetail(buildingId);
      setSelectedBuilding(detail);
      if (!routeResult) {
        setArtifactTitle(`${detail.name} 정보`);
      }
      setArtifactError(null);
    } catch (err) {
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleSetBuildingAsEndpoint = async (
    buildingId: number,
    buildingName: string,
    target: 'FROM' | 'TO'
  ) => {
    setArtifactError(null);
    try {
      const res = await searchPlaces({ q: buildingName, limit: 20 });
      const place =
        res.items.find(
          (p) => p.buildingId === buildingId && p.name === buildingName
        ) ??
        res.items.find((p) => p.name === buildingName) ??
        res.items.find((p) => p.buildingId === buildingId && p.floor === 0) ??
        res.items.find((p) => p.buildingId === buildingId) ??
        res.items[0];
      if (!place) {
        setArtifactError('이 건물에 해당하는 장소를 찾을 수 없어요.');
        return;
      }

      await applyEndpointSelection(place, target);
    } catch (err) {
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleOpenNextCourseRoute = (
    info: NextCourseResponse,
    options: { mode: RouteMode; avoidStairs: boolean }
  ): ChatArtifactPayload | null => {
    if (!info.route) return null;
    const { summary, segments } = info.route;
    const firstSeg = segments[0];
    const lastSeg = segments[segments.length - 1];
    const firstPt = firstSeg?.points[0];
    const lastPt = lastSeg?.points[lastSeg.points.length - 1];

    const from: PlaceSummary = {
      id: summary.from.id,
      name: summary.from.name,
      category: 'BUILDING',
      buildingId: firstSeg?.buildingId ?? null,
      buildingName: null,
      floor: firstSeg?.floor ?? 0,
      position: firstPt
        ? { x: firstPt.x, y: firstPt.y }
        : mapInfo.defaultCenter,
    };
    const to: PlaceSummary = {
      id: summary.to.id,
      name: summary.to.name,
      category: 'BUILDING',
      buildingId: info.next?.location?.buildingId ?? lastSeg?.buildingId ?? null,
      buildingName: info.next?.location?.buildingName ?? null,
      floor: info.next?.location?.floor ?? lastSeg?.floor ?? 0,
      position: lastPt
        ? { x: lastPt.x, y: lastPt.y }
        : mapInfo.defaultCenter,
    };

    const artifactId = createId('artifact');
    const title = `${summary.from.name} → ${summary.to.name}`;
    const payload: ChatArtifactPayload = {
      id: artifactId,
      kind: 'ROUTE',
      title,
      fromPlace: from,
      toPlace: to,
      routeResult: info.route,
      mode: options.mode,
      avoidRoad: false,
      avoidStairs: options.avoidStairs,
    };
    registerArtifact(payload);
    applyRouteState(
      from,
      to,
      info.route,
      options.mode,
      false,
      options.avoidStairs,
      artifactId
    );
    setArtifactTitle(title);
    setArtifactSubtitle(
      info.next ? `다음 수업 · ${info.next.name}` : '다음 수업 길안내'
    );
    return payload;
  };

  const closeArtifact = () => {
    closeWorkspaceArtifact();
    setMapPickTarget(null);
  };

  const recentItems = artifactHistory.map((item) => ({
    id: item.id,
    label: item.title,
  }));

  return (
    <div className={artifact ? 'app-shell artifact-open' : 'app-shell'}>
      <div className={artifact ? 'desktop-sidebar collapsed' : 'desktop-sidebar'}>
        <NavSidebar
          active={activeSection}
          recentItems={recentItems}
          conversations={conversations}
          activeConversationId={activeConversationId}
          user={currentUser}
          authLoading={authLoading}
          useMock={useMock}
          hasServerError={hasServerError}
          onSelectSection={selectSection}
          onSelectRecent={(id) => {
            const found = artifactHistory.find((a) => a.id === id);
            if (found) handleOpenArtifact(found);
          }}
          onSelectConversation={(id) => void handleSelectConversation(id)}
          onDeleteConversation={(id) => void handleDeleteConversation(id)}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => setIsLogoutConfirmOpen(true)}
          onRetryLiveServer={handleRetryLiveServer}
        />
      </div>

      <header className="mobile-header">
        <button
          type="button"
          className="icon-button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="메뉴 열기"
        >
          <Icon name="menu" />
        </button>
        <button
          type="button"
          className="brand"
          onClick={() => selectSection('chat')}
        >
          <span>아코봇</span>
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={() => selectSection('chat')}
          aria-label="새 대화"
        >
          <Icon name="plus" />
        </button>
      </header>

      {mobileMenuOpen && (
        <div className="mobile-drawer">
          <div
            className="drawer-backdrop"
            onClick={() => setMobileMenuOpen(false)}
          />
          <NavSidebar
            active={activeSection}
            recentItems={recentItems}
            conversations={conversations}
            activeConversationId={activeConversationId}
            user={currentUser}
            authLoading={authLoading}
            useMock={useMock}
            hasServerError={hasServerError}
            onSelectSection={selectSection}
            onSelectRecent={(id) => {
              const found = artifactHistory.find((a) => a.id === id);
              if (found) handleOpenArtifact(found);
            }}
            onSelectConversation={(id) => void handleSelectConversation(id)}
            onDeleteConversation={(id) => void handleDeleteConversation(id)}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => {
              setMobileMenuOpen(false);
              setIsLogoutConfirmOpen(true);
            }}
            onRetryLiveServer={handleRetryLiveServer}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      <ChatPanel
        messages={messages}
        activeArtifactId={activeArtifactId}
        isArtifactOpen={artifact !== null}
        mobileChatTitle={artifactTitle}
        showRouteOptions={artifact === 'map'}
        isLoading={isLoading}
        isLoadingConversation={isLoadingConversation}
        useMock={useMock}
        isAuthenticated={currentUser !== null}
        authLoading={authLoading}
        authError={authError}
        remainingToday={remainingToday}
        mode={mode}
        avoidRoad={avoidRoad}
        avoidStairs={avoidStairs}
        suggestions={useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS}
        onSendMessage={handleSendMessage}
        onOpenArtifact={handleOpenArtifact}
        onChangeMode={(m) =>
          recalculateActiveRouteIfNeeded(m, avoidRoad, avoidStairs)
        }
        onToggleAvoidRoad={() =>
          recalculateActiveRouteIfNeeded(mode, !avoidRoad, avoidStairs)
        }
        onToggleAvoidStairs={() =>
          recalculateActiveRouteIfNeeded(mode, avoidRoad, !avoidStairs)
        }
        onFallbackToMock={handleFallbackToMock}
        onSignIn={() => void handleSignIn()}
      />

      {artifact === 'map' && (
        <aside className="artifact" aria-label="캠퍼스 지도 및 길안내 아티팩트">
          <header className="artifact-header">
            <div className="artifact-header-title">
              {artifactSubtitle && (
                <span className="artifact-header-subtitle">
                  {artifactSubtitle}
                </span>
              )}
              <h2>{artifactTitle}</h2>
            </div>

            <div className="artifact-header-actions">
              <button
                type="button"
                className={
                  isSearchOpen
                    ? 'header-search-toggle active'
                    : 'header-search-toggle'
                }
                onClick={() => toggleSearchOpen()}
                aria-expanded={isSearchOpen}
                aria-label="출발·도착 검색"
                title="출발·도착 직접 검색"
              >
                <Icon name="search" size={15} />
                <span>검색</span>
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={closeArtifact}
                aria-label="지도 닫기"
              >
                <Icon name="close" />
              </button>
            </div>
          </header>

          {isSearchOpen && (
            <ArtifactRouteSearchBar
              fromPlace={fromPlace}
              toPlace={toPlace}
              onSelectFrom={(place) => void applyEndpointSelection(place, 'FROM')}
              onSelectTo={(place) => void applyEndpointSelection(place, 'TO')}
              onSwapPlaces={() => void handleSwapPlaces()}
            />
          )}

          <div className="artifact-pick-bar">
            <span>
              {mapPickTarget
                ? `지도를 클릭하면 ${
                    mapPickTarget === 'FROM' ? '출발지' : '도착지'
                  }가 지정됩니다.`
                : '지도에서 건물을 누르거나 출발·도착을 찍어보세요.'}
            </span>
            <div className="artifact-pick-buttons">
              <button
                type="button"
                className={
                  mapPickTarget === 'FROM' ? 'pick-pill active' : 'pick-pill'
                }
                onClick={() => toggleMapPickTarget('FROM')}
              >
                출발 찍기
              </button>
              <button
                type="button"
                className={
                  mapPickTarget === 'TO' ? 'pick-pill active' : 'pick-pill'
                }
                onClick={() => toggleMapPickTarget('TO')}
              >
                도착 찍기
              </button>
            </div>
          </div>

          {(hasServerError || displayedArtifactError) && (
            <div className="artifact-error-banner" role="alert">
              <div className="artifact-error-copy">
                <strong>
                  {displayedArtifactError ||
                    '실서버(/api/v1)에 연결할 수 없습니다.'}
                </strong>
                {hasServerError && !useMock && (
                  <span>
                    서버 상태와 localhost:5173 접속을 확인하거나 Mock으로 미리 볼
                    수 있어요.
                  </span>
                )}
              </div>
              <div className="artifact-error-actions">
                <button
                  type="button"
                  className="retry-btn"
                  onClick={() => void loadMapAndBuildings()}
                >
                  다시 연결
                </button>
                {!useMock && (
                  <button
                    type="button"
                    className="fallback-mock-btn"
                    onClick={handleFallbackToMock}
                  >
                    Mock 데이터로 보기
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="artifact-map-wrap">
            <Map2DViewer
              mapInfo={mapInfo}
              buildings={buildings}
              landmarks={landmarks}
              fromPlace={fromPlace}
              toPlace={toPlace}
              routeResult={routeResult}
              activeStepIndex={activeStepIndex}
              mapPickTarget={mapPickTarget}
              selectedBuildingId={selectedBuilding?.id ?? null}
              onMapPixelClick={handleMapPixelClick}
              onSelectStep={(idx) => setActiveStepIndex(idx)}
              onSelectBuilding={handleSelectBuildingOnMap}
            />
          </div>

          {selectedBuilding ? (
            <BuildingDetailPanel
              building={selectedBuilding}
              onClose={() => setSelectedBuilding(null)}
              onSetAsFrom={(id, name) =>
                handleSetBuildingAsEndpoint(id, name, 'FROM')
              }
              onSetAsTo={(id, name) =>
                handleSetBuildingAsEndpoint(id, name, 'TO')
              }
            />
          ) : routeResult && fromPlace && toPlace ? (
            isStepsSheetOpen ? (
              <div className="route-steps-sheet">
                <ArtifactStepsPanel
                  routeResult={routeResult}
                  activeStepIndex={safeStepIndex}
                  onSelectStep={(idx) => setActiveStepIndex(idx)}
                  onCloseSheet={() => setIsStepsSheetOpen(false)}
                />
              </div>
            ) : (
              <div className="route-summary">
                <div
                  className="route-step-carousel"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') moveActiveStep(safeStepIndex - 1);
                    if (e.key === 'ArrowRight') moveActiveStep(safeStepIndex + 1);
                  }}
                  onPointerDown={(e) => {
                    swipeStartXRef.current = e.clientX;
                  }}
                  onPointerUp={(e) => {
                    if (swipeStartXRef.current === null) return;
                    const delta = e.clientX - swipeStartXRef.current;
                    swipeStartXRef.current = null;
                    if (Math.abs(delta) < 36) return;
                    moveActiveStep(delta < 0 ? safeStepIndex + 1 : safeStepIndex - 1);
                  }}
                  onPointerCancel={() => {
                    swipeStartXRef.current = null;
                  }}
                >
                  <button
                    type="button"
                    className="carousel-arrow-btn carousel-arrow-btn-prev"
                    disabled={safeStepIndex <= 0}
                    onClick={() => moveActiveStep(safeStepIndex - 1)}
                    aria-label="이전 이동 단계"
                  >
                    <Icon name="arrow" size={19} strokeWidth={2.5} />
                  </button>

                  <div className="route-title route-step-card-body">
                    <span className="route-number">
                      {String(safeStepIndex + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <strong>
                        {activeStep
                          ? activeStep.text
                          : `${fromPlace.name}에서 ${toPlace.name}까지`}
                      </strong>
                      <p>
                        {activeStep
                          ? `${formatStepActionLabel(activeStep.action)} · ${formatFloorLabel(
                              activeStep.floor
                            )}${
                              activeStep.seconds
                                ? ` · ${formatDurationText(activeStep.seconds)}`
                                : ''
                            } · ${safeStepIndex + 1}/${totalSteps}`
                          : mode === 'EASIEST'
                          ? '칼로리가 적게 드는 편한 경로'
                          : '가장 빠른 추천 경로'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="carousel-arrow-btn"
                    disabled={safeStepIndex >= totalSteps - 1}
                    onClick={() => moveActiveStep(safeStepIndex + 1)}
                    aria-label="다음 이동 단계"
                  >
                    <Icon name="arrow" size={19} strokeWidth={2.5} />
                  </button>
                </div>

                <div className="route-meta">
                  <span>
                    <Icon name="walk" size={17} /> {routeResult.summary.totalKcal} kcal
                  </span>
                  <span>
                    <Icon name="clock" size={17} />{' '}
                    {formatDurationText(routeResult.summary.totalSeconds)}
                  </span>
                  <span>
                    {routeResult.summary.usesShortcut &&
                    routeResult.summary.savedSeconds
                      ? `★ ${formatDurationText(
                          routeResult.summary.savedSeconds
                        )} 단축`
                      : routeResult.summary.floorChanges > 0
                      ? `실내 이동 ${routeResult.summary.floorChanges}회`
                      : '실외 이동'}
                  </span>
                </div>

                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setIsStepsSheetOpen(true)}
                  aria-expanded="false"
                >
                  단계별 안내 보기 ({totalSteps}단계) ▴
                </button>
              </div>
            )
          ) : (
            <div className="route-summary route-summary-idle">
              <p>
                지도 위 건물을 선택해 상세 정보를 확인하거나, 대화창에 출발·도착지를
                입력해 경로를 띄워보세요.
              </p>
            </div>
          )}
        </aside>
      )}

      {artifact === 'notice' && (
        <PortalArtifactPanel
          items={PORTAL_NOTICE_ITEMS}
          cards={activeCards}
          title={activeCardsTitle}
          onClose={closeArtifact}
          onSelectPrompt={(prompt) => void handleSendMessage(prompt)}
        />
      )}

      {artifact === 'timetable' && (
        <TimetablePanel
          isAuthenticated={currentUser !== null}
          authLoading={authLoading}
          buildings={buildings}
          onSignIn={() => void handleSignIn()}
          onClose={closeArtifact}
          onOpenRouteOnMap={handleOpenNextCourseRoute}
        />
      )}

      {isLogoutConfirmOpen && (
        <div
          className="confirm-modal-backdrop"
          role="presentation"
          onClick={() => setIsLogoutConfirmOpen(false)}
        >
          <div
            className="confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-modal-title"
            aria-describedby="logout-modal-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="logout-modal-title">로그아웃하시겠어요?</h3>
            <p id="logout-modal-desc">
              로그아웃하면 현재 대화 화면에서 나가며, 저장된 대화 기록을 보려면
              Google 계정으로 다시 로그인해야 합니다.
            </p>
            <div className="confirm-modal-actions">
              <button
                type="button"
                className="confirm-btn-cancel"
                onClick={() => setIsLogoutConfirmOpen(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="confirm-btn-danger"
                onClick={() => void handleSignOut()}
              >
                로그아웃
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
