import { beforeEach, describe, expect, it } from 'vitest';
import type { ChatCard } from '../types/portal';
import type { ChatArtifactPayload } from '../types/ui';
import {
  DEFAULT_ARTIFACT_TITLE,
  useWorkspaceUiStore,
} from './useWorkspaceUiStore';

describe('useWorkspaceUiStore', () => {
  beforeEach(() => {
    useWorkspaceUiStore.getState().resetWorkspaceUi();
  });

  it('registerArtifact는 중복 ID 및 동일 (kind, title)을 제거하고 최대 6건만 유지한다', () => {
    const store = useWorkspaceUiStore.getState();

    for (let i = 1; i <= 7; i += 1) {
      store.registerArtifact({
        id: `route-${i}`,
        kind: 'ROUTE',
        title: `경로 ${i}`,
      });
    }

    const historyAfterSeven = useWorkspaceUiStore.getState().artifactHistory;
    expect(historyAfterSeven).toHaveLength(6);
    expect(historyAfterSeven[0].id).toBe('route-7');
    expect(historyAfterSeven[5].id).toBe('route-2');

    // 같은 (kind, title)을 다른 id로 등록하면 기존 항목이 제거되고 맨 앞으로 이동한다
    const duplicateTitleItem: ChatArtifactPayload = {
      id: 'route-duplicate',
      kind: 'ROUTE',
      title: '경로 5',
    };
    useWorkspaceUiStore.getState().registerArtifact(duplicateTitleItem);

    const deduped = useWorkspaceUiStore.getState().artifactHistory;
    expect(deduped).toHaveLength(6);
    expect(deduped[0]).toEqual(duplicateTitleItem);
    expect(deduped.filter((item) => item.title === '경로 5')).toHaveLength(1);
  });

  it('아티팩트 오픈 액션들이 섹션·에러·패널 상태를 올바르게 전환한다', () => {
    useWorkspaceUiStore.getState().setArtifactError('이전 오류');
    useWorkspaceUiStore.getState().setIsStepsSheetOpen(true);

    useWorkspaceUiStore.getState().openRouteArtifact({
      title: '신공학관 → 중앙도서관',
      subtitle: '약 5분',
      artifactId: 'route-1',
    });
    expect(useWorkspaceUiStore.getState()).toMatchObject({
      activeSection: 'map',
      artifact: 'map',
      artifactTitle: '신공학관 → 중앙도서관',
      artifactSubtitle: '약 5분',
      activeArtifactId: 'route-1',
      isStepsSheetOpen: false,
      artifactError: null,
    });

    useWorkspaceUiStore.getState().openBuildingArtifact({
      title: '신공학관 정보',
      artifactId: 'bldg-1',
    });
    expect(useWorkspaceUiStore.getState()).toMatchObject({
      activeSection: 'saved',
      artifact: 'map',
      artifactTitle: '신공학관 정보',
      artifactSubtitle: null,
      activeArtifactId: 'bldg-1',
    });

    const cards: ChatCard[] = [{ toolName: 'notice_search', ui: { items: [] } }];
    useWorkspaceUiStore.getState().openNoticeArtifact({
      artifactId: 'cards-1',
      cards,
      cardsTitle: '학교 공지 검색 결과 보기',
    });
    expect(useWorkspaceUiStore.getState()).toMatchObject({
      activeSection: 'notice',
      artifact: 'notice',
      activeArtifactId: 'cards-1',
      activeCards: cards,
      activeCardsTitle: '학교 공지 검색 결과 보기',
    });

    useWorkspaceUiStore.getState().openTimetableArtifact();
    expect(useWorkspaceUiStore.getState()).toMatchObject({
      activeSection: 'timetable',
      artifact: 'timetable',
      artifactTitle: '내 시간표',
    });
  });

  it('closeArtifact, clearActiveArtifactView, resetWorkspaceUi가 상태를 정리한다', () => {
    useWorkspaceUiStore.getState().setIsSearchOpen(true);
    useWorkspaceUiStore.getState().openRouteArtifact({
      title: '경로 테스트',
      subtitle: '보조 문구',
      artifactId: 'route-1',
    });

    useWorkspaceUiStore.getState().closeArtifact();
    expect(useWorkspaceUiStore.getState()).toMatchObject({
      artifact: null,
      artifactSubtitle: null,
      isSearchOpen: false,
      activeSection: 'chat',
    });

    useWorkspaceUiStore.getState().openNoticeArtifact({
      artifactId: 'cards-2',
      cards: [{ toolName: 'notice_search', ui: {} }],
      cardsTitle: '공지',
    });
    useWorkspaceUiStore.getState().clearActiveArtifactView({
      title: DEFAULT_ARTIFACT_TITLE,
      closeArtifactPanel: true,
    });
    expect(useWorkspaceUiStore.getState()).toMatchObject({
      activeCards: [],
      activeCardsTitle: undefined,
      activeArtifactId: null,
      artifactTitle: DEFAULT_ARTIFACT_TITLE,
      artifact: null,
    });

    useWorkspaceUiStore.getState().setIsLogoutConfirmOpen(true);
    useWorkspaceUiStore.getState().resetWorkspaceUi();
    expect(useWorkspaceUiStore.getState().isLogoutConfirmOpen).toBe(false);
    expect(useWorkspaceUiStore.getState().artifactHistory).toEqual([]);
  });
});
