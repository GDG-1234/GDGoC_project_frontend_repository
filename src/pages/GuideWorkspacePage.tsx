import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useAuthSession } from '../features/auth/useAuthSession';
import { createId } from '../features/chat-assistant/chatReplyFormatters';
import { useRouteUiStore } from '../shared/store/useRouteUiStore';
import { useWorkspaceUiStore } from '../shared/store/useWorkspaceUiStore';
import { Icon } from '../shared/ui/Icon';
import { ChatMessage, ChatPanel } from '../widgets/chat-panel/ChatPanel';
import { NavSidebar } from '../widgets/nav-sidebar/NavSidebar';
import {
  LIVE_SUGGESTIONS,
  MOCK_SUGGESTIONS,
  PORTAL_NOTICE_ITEMS,
} from './guide-workspace/constants';
import { useMapNavigation } from './guide-workspace/useMapNavigation';
import { useWorkspaceChat } from './guide-workspace/useWorkspaceChat';

const MapArtifactPanel = lazy(() =>
  import('./guide-workspace/MapArtifactPanel').then((m) => ({
    default: m.MapArtifactPanel,
  }))
);
const PortalArtifactPanel = lazy(() =>
  import('../widgets/portal-artifact/PortalArtifactPanel').then((m) => ({
    default: m.PortalArtifactPanel,
  }))
);
const TimetablePanel = lazy(() =>
  import('../widgets/timetable-panel/TimetablePanel').then((m) => ({
    default: m.TimetablePanel,
  }))
);

const ArtifactLoadingFallback: React.FC = () => (
  <aside className="artifact" aria-busy="true" aria-label="패널 불러오는 중">
    <header className="artifact-header">
      <div>
        <h2>불러오는 중...</h2>
      </div>
    </header>
  </aside>
);

export const GuideWorkspacePage: React.FC = () => {
  const useMock = useRouteUiStore((s) => s.useMock);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);
  const setMapPickTarget = useRouteUiStore((s) => s.setMapPickTarget);
  const resetRouteUi = useRouteUiStore((s) => s.resetRouteUi);

  const activeSection = useWorkspaceUiStore((s) => s.activeSection);
  const artifact = useWorkspaceUiStore((s) => s.artifact);
  const artifactTitle = useWorkspaceUiStore((s) => s.artifactTitle);
  const activeArtifactId = useWorkspaceUiStore((s) => s.activeArtifactId);
  const mobileMenuOpen = useWorkspaceUiStore((s) => s.mobileMenuOpen);
  const artifactHistory = useWorkspaceUiStore((s) => s.artifactHistory);
  const activeCards = useWorkspaceUiStore((s) => s.activeCards);
  const activeCardsTitle = useWorkspaceUiStore((s) => s.activeCardsTitle);
  const isLogoutConfirmOpen = useWorkspaceUiStore((s) => s.isLogoutConfirmOpen);
  const setMobileMenuOpen = useWorkspaceUiStore((s) => s.setMobileMenuOpen);
  const setIsLogoutConfirmOpen = useWorkspaceUiStore(
    (s) => s.setIsLogoutConfirmOpen
  );
  const closeWorkspaceArtifact = useWorkspaceUiStore((s) => s.closeArtifact);
  const resetWorkspaceUi = useWorkspaceUiStore((s) => s.resetWorkspaceUi);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const appendAssistantMessage = useCallback(
    (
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
    },
    []
  );

  const mapNav = useMapNavigation({
    hasMessages: messages.length > 0,
    setIsLoading,
    appendAssistantMessage,
  });

  const resetChatSessionRef = useRef<
    (opts?: { clearMessages?: boolean }) => void
  >(() => {});

  const auth = useAuthSession({
    onSignedIn: () => mapNav.setRouteServerError(false),
    onSignedOut: () => resetChatSessionRef.current(),
    onSessionReset: () => {
      resetChatSessionRef.current({ clearMessages: true });
      mapNav.clearNavigationView();
      resetRouteUi();
      resetWorkspaceUi();
    },
  });

  const chat = useWorkspaceChat({
    currentUser: auth.currentUser,
    updateRemainingToday: auth.updateRemainingToday,
    setMessages,
    appendAssistantMessage,
    setIsLoading,
    mapNav,
  });

  useEffect(() => {
    resetChatSessionRef.current = chat.resetChatSession;
  }, [chat.resetChatSession]);

  const closeArtifact = () => {
    closeWorkspaceArtifact();
    setMapPickTarget(null);
  };

  const recentItems = artifactHistory.map((item) => ({
    id: item.id,
    label: item.title,
  }));

  const handleSelectRecent = (id: string) => {
    const found = artifactHistory.find((a) => a.id === id);
    if (found) mapNav.handleOpenArtifact(found);
  };

  return (
    <div className={artifact ? 'app-shell artifact-open' : 'app-shell'}>
      <div className={artifact ? 'desktop-sidebar collapsed' : 'desktop-sidebar'}>
        <NavSidebar
          active={activeSection}
          recentItems={recentItems}
          conversations={chat.conversations}
          activeConversationId={chat.activeConversationId}
          deletingConversationIds={chat.deletingConversationIds}
          user={auth.currentUser}
          authLoading={auth.authLoading}
          useMock={useMock}
          hasServerError={mapNav.hasServerError}
          onSelectSection={chat.selectSection}
          onSelectRecent={handleSelectRecent}
          onSelectConversation={(id) => void chat.handleSelectConversation(id)}
          onDeleteConversation={(id) => void chat.handleDeleteConversation(id)}
          onSignIn={() => void auth.handleSignIn()}
          onSignOut={() => setIsLogoutConfirmOpen(true)}
          onRetryLiveServer={mapNav.handleRetryLiveServer}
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
          onClick={() => chat.selectSection('chat')}
        >
          <span>아코봇</span>
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={() => chat.selectSection('chat')}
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
            conversations={chat.conversations}
            activeConversationId={chat.activeConversationId}
            deletingConversationIds={chat.deletingConversationIds}
            user={auth.currentUser}
            authLoading={auth.authLoading}
            useMock={useMock}
            hasServerError={mapNav.hasServerError}
            onSelectSection={chat.selectSection}
            onSelectRecent={handleSelectRecent}
            onSelectConversation={(id) =>
              void chat.handleSelectConversation(id)
            }
            onDeleteConversation={(id) =>
              void chat.handleDeleteConversation(id)
            }
            onSignIn={() => void auth.handleSignIn()}
            onSignOut={() => {
              setMobileMenuOpen(false);
              setIsLogoutConfirmOpen(true);
            }}
            onRetryLiveServer={mapNav.handleRetryLiveServer}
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
        isLoadingConversation={chat.isLoadingConversation}
        useMock={useMock}
        isAuthenticated={auth.currentUser !== null}
        authLoading={auth.authLoading}
        authError={auth.authError}
        remainingToday={auth.remainingToday}
        mode={mode}
        avoidRoad={avoidRoad}
        avoidStairs={avoidStairs}
        suggestions={useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS}
        onSendMessage={chat.handleSendMessage}
        onOpenArtifact={mapNav.handleOpenArtifact}
        onChangeMode={(m) =>
          mapNav.recalculateActiveRouteIfNeeded(m, avoidRoad, avoidStairs)
        }
        onToggleAvoidRoad={() =>
          mapNav.recalculateActiveRouteIfNeeded(mode, !avoidRoad, avoidStairs)
        }
        onToggleAvoidStairs={() =>
          mapNav.recalculateActiveRouteIfNeeded(mode, avoidRoad, !avoidStairs)
        }
        onFallbackToMock={mapNav.handleFallbackToMock}
        onSignIn={() => void auth.handleSignIn()}
      />

      {artifact !== null && (
        <Suspense fallback={<ArtifactLoadingFallback />}>
          {artifact === 'map' && (
            <MapArtifactPanel
              mapInfo={mapNav.mapInfo}
              buildings={mapNav.buildings}
              landmarks={mapNav.landmarks}
              routeResult={mapNav.routeResult}
              selectedBuilding={mapNav.selectedBuilding}
              hasServerError={mapNav.hasServerError}
              displayedArtifactError={mapNav.displayedArtifactError}
              onClose={closeArtifact}
              onCloseBuildingDetail={() => mapNav.setSelectedBuilding(null)}
              onSelectFrom={(place) =>
                void mapNav.applyEndpointSelection(place, 'FROM')
              }
              onSelectTo={(place) =>
                void mapNav.applyEndpointSelection(place, 'TO')
              }
              onSwapPlaces={() => void mapNav.handleSwapPlaces()}
              onRetryConnection={() => void mapNav.loadMapAndBuildings()}
              onFallbackToMock={mapNav.handleFallbackToMock}
              onMapPixelClick={mapNav.handleMapPixelClick}
              onSelectBuilding={mapNav.handleSelectBuildingOnMap}
              onSetBuildingAsEndpoint={(id, name, target) =>
                void mapNav.handleSetBuildingAsEndpoint(id, name, target)
              }
            />
          )}

          {artifact === 'notice' && (
            <PortalArtifactPanel
              items={PORTAL_NOTICE_ITEMS}
              cards={activeCards}
              title={activeCardsTitle}
              onClose={closeArtifact}
              onSelectPrompt={(prompt) => void chat.handleSendMessage(prompt)}
            />
          )}

          {artifact === 'timetable' && (
            <TimetablePanel
              isAuthenticated={auth.currentUser !== null}
              authLoading={auth.authLoading}
              buildings={mapNav.buildings}
              onSignIn={() => void auth.handleSignIn()}
              onClose={closeArtifact}
              onOpenRouteOnMap={mapNav.handleOpenNextCourseRoute}
            />
          )}
        </Suspense>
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
                onClick={() => void auth.handleSignOut()}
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
