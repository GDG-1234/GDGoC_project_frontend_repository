import { useCallback, useEffect, useRef, useState } from 'react';
import { createId } from '../../features/chat-assistant/chatReplyFormatters';
import { buildArtifactsFromCards } from '../../features/chat-assistant/navigationCards';
import {
  createConversation,
  fetchConversationDetail,
  PortalApiError,
  sendConversationMessage,
} from '../../shared/api/portalApi';
import { fetchNextCourse } from '../../shared/api/timetableApi';
import {
  invalidateConversationsCache,
  prependConversationCache,
  useConversationsQuery,
  useDeleteConversationMutation,
} from '../../shared/api/usePortalQueries';
import { useRouteUiStore } from '../../shared/store/useRouteUiStore';
import {
  DEFAULT_ARTIFACT_TITLE,
  useWorkspaceUiStore,
} from '../../shared/store/useWorkspaceUiStore';
import type { Point } from '../../shared/types/api';
import type { MessageResponse, UserResponse } from '../../shared/types/portal';
import type { NavSectionKey } from '../../shared/types/ui';
import type { ChatMessage } from '../../widgets/chat-panel/ChatPanel';
import { runGuestCampusQuery } from './runGuestCampusQuery';
import type {
  AppendAssistantMessageFn,
  MapNavigationController,
} from './useMapNavigation';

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

interface UseWorkspaceChatOptions {
  currentUser: UserResponse | null;
  updateRemainingToday: (userId: number, count: number) => void;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  appendAssistantMessage: AppendAssistantMessageFn;
  setIsLoading: (loading: boolean) => void;
  mapNav: MapNavigationController;
}

export function useWorkspaceChat({
  currentUser,
  updateRemainingToday,
  setMessages,
  appendAssistantMessage,
  setIsLoading,
  mapNav,
}: UseWorkspaceChatOptions) {
  const useMock = useRouteUiStore((s) => s.useMock);
  const fromPlace = useRouteUiStore((s) => s.fromPlace);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);

  const artifact = useWorkspaceUiStore((s) => s.artifact);
  const setActiveSection = useWorkspaceUiStore((s) => s.setActiveSection);
  const setArtifact = useWorkspaceUiStore((s) => s.setArtifact);
  const setIsStepsSheetOpen = useWorkspaceUiStore((s) => s.setIsStepsSheetOpen);
  const setArtifactTitle = useWorkspaceUiStore((s) => s.setArtifactTitle);
  const setArtifactError = useWorkspaceUiStore((s) => s.setArtifactError);
  const registerArtifact = useWorkspaceUiStore((s) => s.registerArtifact);
  const openBuildingArtifact = useWorkspaceUiStore(
    (s) => s.openBuildingArtifact
  );
  const openNoticeArtifact = useWorkspaceUiStore((s) => s.openNoticeArtifact);
  const openTimetableArtifact = useWorkspaceUiStore(
    (s) => s.openTimetableArtifact
  );
  const clearActiveArtifactView = useWorkspaceUiStore(
    (s) => s.clearActiveArtifactView
  );

  const [activeConversationId, setActiveConversationId] = useState<
    number | null
  >(null);
  const [isLoadingConversation, setIsLoadingConversation] =
    useState<boolean>(false);
  const [deletingConversationIds, setDeletingConversationIds] = useState<
    ReadonlySet<number>
  >(() => new Set());

  const conversationsQuery = useConversationsQuery(currentUser !== null);
  const conversations = currentUser ? (conversationsQuery.data ?? []) : [];
  const deleteConversationMutation = useDeleteConversationMutation();

  const chatSessionVersionRef = useRef(0);
  const activeConversationIdRef = useRef<number | null>(null);
  const deletingIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  const resetChatSession = useCallback(
    (opts?: { clearMessages?: boolean }) => {
      chatSessionVersionRef.current += 1;
      setActiveConversationId(null);
      if (opts?.clearMessages) {
        setIsLoading(false);
        setIsLoadingConversation(false);
        setMessages([]);
      }
    },
    [setIsLoading, setMessages]
  );

  const selectSection = (section: NavSectionKey) => {
    setActiveSection(section);

    if (section === 'chat') {
      resetChatSession({ clearMessages: true });
      mapNav.clearNavigationView();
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
      setArtifactTitle(
        mapNav.selectedBuilding
          ? `${mapNav.selectedBuilding.name} 정보`
          : '건물 · 편의시설 지도'
      );
    } else if (mapNav.routeResult) {
      const { from, to } = mapNav.routeResult.summary;
      setArtifactTitle(`${from.name} → ${to.name}`);
    } else {
      setArtifactTitle(DEFAULT_ARTIFACT_TITLE);
    }
    setArtifact('map');
  };

  const handleSelectConversation = async (convId: number) => {
    const sessionVer = ++chatSessionVersionRef.current;
    mapNav.bumpRequestId();
    setIsLoading(false);
    setIsLoadingConversation(true);
    setActiveSection('chat');
    try {
      const detail = await fetchConversationDetail(convId);
      if (sessionVer !== chatSessionVersionRef.current) return;
      setActiveConversationId(detail.id);
      setMessages(
        detail.messages.map((m) =>
          mapServerMessage(m, mapNav.mapInfo.defaultCenter)
        )
      );
      mapNav.clearNavigationView();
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
      if (
        err instanceof PortalApiError &&
        err.code === 'CONVERSATION_NOT_FOUND'
      ) {
        void invalidateConversationsCache();
      }
    } finally {
      if (sessionVer === chatSessionVersionRef.current) {
        setIsLoadingConversation(false);
      }
    }
  };

  const clearDeletedActiveConversation = (convId: number) => {
    if (activeConversationIdRef.current !== convId) return;
    resetChatSession({ clearMessages: true });
    mapNav.clearNavigationView();
    clearActiveArtifactView({
      closeArtifactPanel: artifact === 'notice' || artifact === 'map',
    });
  };

  const handleDeleteConversation = async (convId: number) => {
    if (deletingIdsRef.current.has(convId)) return;
    deletingIdsRef.current.add(convId);
    setDeletingConversationIds(new Set(deletingIdsRef.current));

    try {
      await deleteConversationMutation.mutateAsync(convId);
      clearDeletedActiveConversation(convId);
    } catch (err) {
      if (
        err instanceof PortalApiError &&
        err.code === 'CONVERSATION_NOT_FOUND'
      ) {
        clearDeletedActiveConversation(convId);
        void invalidateConversationsCache();
        return;
      }
      const msg =
        err instanceof PortalApiError
          ? err.message
          : '대화를 삭제하지 못했어요.';
      appendAssistantMessage(msg, { isError: true });
    } finally {
      deletingIdsRef.current.delete(convId);
      setDeletingConversationIds(new Set(deletingIdsRef.current));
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
          const payload = mapNav.handleOpenNextCourseRoute(res, {
            mode,
            avoidStairs,
          });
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
        const userMsg = mapServerMessage(
          res.userMessage,
          mapNav.mapInfo.defaultCenter
        );
        const assistantMsg = mapServerMessage(
          res.assistantMessage,
          mapNav.mapInfo.defaultCenter
        );

        setMessages((prev) => [
          ...prev.filter((m) => m.id !== optimisticId),
          userMsg,
          assistantMsg,
        ]);
        updateRemainingToday(currentUser.id, res.remainingToday);

        const responseArtifacts =
          assistantMsg.artifacts && assistantMsg.artifacts.length > 0
            ? assistantMsg.artifacts
            : assistantMsg.artifact
              ? [assistantMsg.artifact]
              : [];
        responseArtifacts.forEach((item) => registerArtifact(item));
        if (responseArtifacts[0]) {
          mapNav.handleOpenArtifact(responseArtifacts[0]);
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

    const sessionVer = chatSessionVersionRef.current;
    await runGuestCampusQuery({
      text,
      useMock,
      fromPlace,
      mode,
      avoidRoad,
      avoidStairs,
      isStale: () => sessionVer !== chatSessionVersionRef.current,
      setIsLoading,
      setArtifactError,
      registerArtifact,
      openBuildingArtifact,
      openNoticeArtifact,
      appendAssistantMessage,
      mapNav,
    });
  };

  return {
    conversations,
    activeConversationId,
    isLoadingConversation,
    deletingConversationIds,
    resetChatSession,
    selectSection,
    handleSelectConversation,
    handleDeleteConversation,
    handleSendMessage,
  };
}
