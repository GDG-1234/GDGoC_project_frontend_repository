import {
  buildPortalReply,
  createId,
  formatBuildingReply,
} from '../../features/chat-assistant/chatReplyFormatters';
import {
  parseCampusQuery,
  resolveBuildingByQuery,
  resolvePlaceByQuery,
} from '../../features/chat-assistant/parseCampusQuery';
import {
  ApiClientError,
  fetchBuildingDetail,
  formatFloorLabel,
} from '../../shared/api/apiClient';
import type {
  BuildingDetailResponse,
  PlaceSummary,
  RouteMode,
} from '../../shared/types/api';
import type { ChatArtifactPayload } from '../../shared/types/ui';
import { LIVE_SUGGESTIONS, MOCK_SUGGESTIONS } from './constants';
import type {
  AppendAssistantMessageFn,
  MapNavigationController,
} from './useMapNavigation';

export interface RunGuestCampusQueryContext {
  text: string;
  useMock: boolean;
  fromPlace: PlaceSummary | null;
  mode: RouteMode;
  avoidRoad: boolean;
  avoidStairs: boolean;
  isStale: () => boolean;
  setIsLoading: (loading: boolean) => void;
  setArtifactError: (error: string | null) => void;
  registerArtifact: (artifact: ChatArtifactPayload) => void;
  openBuildingArtifact: (opts: { title: string; artifactId: string }) => void;
  openNoticeArtifact: (opts?: { artifactId?: string }) => void;
  appendAssistantMessage: AppendAssistantMessageFn;
  mapNav: MapNavigationController;
}

function presentBuildingDetail(
  detail: BuildingDetailResponse,
  suggestionTargetName: string,
  ctx: Pick<
    RunGuestCampusQueryContext,
    | 'registerArtifact'
    | 'openBuildingArtifact'
    | 'appendAssistantMessage'
    | 'mapNav'
  >
) {
  const artifactId = createId('artifact');
  const payload: ChatArtifactPayload = {
    id: artifactId,
    kind: 'BUILDING',
    title: `${detail.name} 정보 보기`,
    buildingDetail: detail,
  };
  ctx.registerArtifact(payload);
  ctx.mapNav.setSelectedBuilding(detail);
  ctx.openBuildingArtifact({
    title: `${detail.name} 정보`,
    artifactId,
  });
  ctx.appendAssistantMessage(formatBuildingReply(detail), {
    artifact: payload,
    suggestions: [`정문에서 ${suggestionTargetName} 가는 길 알려줘`],
  });
}

export async function runGuestCampusQuery(
  ctx: RunGuestCampusQueryContext
): Promise<void> {
  const {
    text,
    useMock,
    fromPlace,
    mode,
    avoidRoad,
    avoidStairs,
    isStale,
    setIsLoading,
    setArtifactError,
    registerArtifact,
    openNoticeArtifact,
    appendAssistantMessage,
    mapNav,
  } = ctx;

  const intent = parseCampusQuery(text, mapNav.buildings);

  if (intent.kind === 'PORTAL_INFO') {
    const reply = buildPortalReply(intent.topic);
    if (
      intent.topic === 'NOTICE' ||
      intent.topic === 'CAFETERIA' ||
      intent.topic === 'LIBRARY'
    ) {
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
      if (isStale()) return;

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

      await mapNav.runRouteAndAnnounce(
        resolvedFrom,
        resolvedTo,
        nextMode,
        nextAvoidRoad,
        avoidStairs,
        usedDefaultOrigin
      );
    } catch (err) {
      if (isStale()) return;
      setIsLoading(false);
      const isConnErr =
        err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
      if (isConnErr) mapNav.setRouteServerError(true);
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
    const matchedBuilding = resolveBuildingByQuery(
      intent.query,
      mapNav.buildings
    );
    if (matchedBuilding) {
      const detail = await fetchBuildingDetail(matchedBuilding.id);
      if (isStale()) return;
      presentBuildingDetail(detail, detail.name, ctx);
      return;
    }

    const place = await resolvePlaceByQuery(intent.query);
    if (isStale()) return;
    if (place && place.buildingId !== null) {
      const detail = await fetchBuildingDetail(place.buildingId);
      if (isStale()) return;
      presentBuildingDetail(detail, place.name, ctx);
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
    if (isStale()) return;
    const isConnErr =
      err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
    if (isConnErr) mapNav.setRouteServerError(true);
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
    if (!isStale()) {
      setIsLoading(false);
    }
  }
}
