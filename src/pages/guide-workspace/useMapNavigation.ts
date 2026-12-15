import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createId,
  formatRouteReply,
} from '../../features/chat-assistant/chatReplyFormatters';
import {
  ApiClientError,
  calculateRoute,
  fetchBuildingDetail,
  fetchNearestPlace,
  searchPlaces,
} from '../../shared/api/apiClient';
import {
  useBuildingsQuery,
  useMapInfoQuery,
} from '../../shared/api/useMapQueries';
import { useRouteUiStore } from '../../shared/store/useRouteUiStore';
import { useWorkspaceUiStore } from '../../shared/store/useWorkspaceUiStore';
import type {
  BuildingDetailResponse,
  MapInfoResponse,
  PlaceSummary,
  RouteMode,
  RouteResponse,
} from '../../shared/types/api';
import type { NextCourseResponse } from '../../shared/types/timetable';
import type { ChatArtifactPayload } from '../../shared/types/ui';
import type { ChatMessage } from '../../widgets/chat-panel/ChatPanel';
import { MOCK_SUGGESTIONS } from './constants';

const DEFAULT_MAP_INFO: MapInfoResponse = {
  imageUrl: '/static/map/campus.webp',
  width: 3000,
  height: 5333,
  defaultCenter: { x: 1100, y: 2600 },
  minZoom: -3,
  maxZoom: 1,
};

export type AppendAssistantMessageFn = (
  text: string,
  extra?: Partial<Omit<ChatMessage, 'id' | 'role' | 'text'>>
) => void;

interface UseMapNavigationOptions {
  hasMessages: boolean;
  setIsLoading: (loading: boolean) => void;
  appendAssistantMessage: AppendAssistantMessageFn;
}

export function useMapNavigation({
  hasMessages,
  setIsLoading,
  appendAssistantMessage,
}: UseMapNavigationOptions) {
  const useMock = useRouteUiStore((s) => s.useMock);
  const fromPlace = useRouteUiStore((s) => s.fromPlace);
  const toPlace = useRouteUiStore((s) => s.toPlace);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);
  const mapPickTarget = useRouteUiStore((s) => s.mapPickTarget);
  const setUseMock = useRouteUiStore((s) => s.setUseMock);
  const setFromPlace = useRouteUiStore((s) => s.setFromPlace);
  const setToPlace = useRouteUiStore((s) => s.setToPlace);
  const swapPlaces = useRouteUiStore((s) => s.swapPlaces);
  const setRouteOptions = useRouteUiStore((s) => s.setRouteOptions);
  const setActiveStepIndex = useRouteUiStore((s) => s.setActiveStepIndex);
  const setMapPickTarget = useRouteUiStore((s) => s.setMapPickTarget);
  const applyRouteSelection = useRouteUiStore((s) => s.applyRouteSelection);
  const clearRouteSelection = useRouteUiStore((s) => s.clearRouteSelection);

  const artifactError = useWorkspaceUiStore((s) => s.artifactError);
  const setArtifactTitle = useWorkspaceUiStore((s) => s.setArtifactTitle);
  const setArtifactSubtitle = useWorkspaceUiStore((s) => s.setArtifactSubtitle);
  const setActiveArtifactId = useWorkspaceUiStore((s) => s.setActiveArtifactId);
  const setArtifactError = useWorkspaceUiStore((s) => s.setArtifactError);
  const registerArtifact = useWorkspaceUiStore((s) => s.registerArtifact);
  const openRouteArtifact = useWorkspaceUiStore((s) => s.openRouteArtifact);
  const openBuildingArtifact = useWorkspaceUiStore(
    (s) => s.openBuildingArtifact
  );
  const openNoticeArtifact = useWorkspaceUiStore((s) => s.openNoticeArtifact);

  const mapInfoQuery = useMapInfoQuery(useMock);
  const buildingsQuery = useBuildingsQuery(useMock);
  const mapInfo = mapInfoQuery.data ?? DEFAULT_MAP_INFO;
  const buildings = buildingsQuery.data ?? [];
  const mapLoadError = mapInfoQuery.error ?? buildingsQuery.error;

  const [routeServerError, setRouteServerError] = useState<boolean>(false);
  const hasServerError = routeServerError || Boolean(mapLoadError);
  const [selectedBuilding, setSelectedBuilding] =
    useState<BuildingDetailResponse | null>(null);
  const [routeResult, setRouteResult] = useState<RouteResponse | null>(null);
  const [mockLandmarks, setMockLandmarks] = useState<PlaceSummary[]>([]);

  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!useMock) {
      setMockLandmarks([]);
      return;
    }
    let cancelled = false;
    void import('../../shared/data/mockApiV1Data').then(({ MOCK_PLACES }) => {
      if (cancelled) return;
      setMockLandmarks(
        MOCK_PLACES.filter(
          (p) => p.category === 'LANDMARK' || p.category === 'ENTRANCE'
        )
      );
    });
    return () => {
      cancelled = true;
    };
  }, [useMock]);

  const landmarks: PlaceSummary[] = useMock ? mockLandmarks : [];

  const displayedArtifactError =
    artifactError ??
    (mapLoadError instanceof ApiClientError
      ? mapLoadError.message
      : mapLoadError
      ? '백엔드 서버와 연결할 수 없습니다.'
      : null);

  const bumpRequestId = useCallback(() => {
    requestIdRef.current += 1;
  }, []);

  const clearNavigationView = useCallback(() => {
    requestIdRef.current += 1;
    clearRouteSelection();
    setRouteResult(null);
    setSelectedBuilding(null);
  }, [clearRouteSelection]);

  const loadMapAndBuildings = useCallback(async () => {
    setRouteServerError(false);
    setArtifactError(null);
    const [mapRes, buildingsRes] = await Promise.all([
      mapInfoQuery.refetch(),
      buildingsQuery.refetch(),
    ]);
    return !mapRes.isError && !buildingsRes.isError;
  }, [mapInfoQuery, buildingsQuery, setArtifactError]);

  const applyRouteState = useCallback(
    (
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
    },
    [applyRouteSelection, openRouteArtifact]
  );

  const handleFallbackToMock = () => {
    setUseMock(true);
    setRouteServerError(false);
    clearNavigationView();
    setActiveArtifactId(null);
    setArtifactTitle('동국대 2D 캠퍼스 지도 (Mock)');
    setArtifactError(null);
    if (hasMessages) {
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
    clearNavigationView();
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
    const reqId = ++requestIdRef.current;
    try {
      const nearest = await fetchNearestPlace({ x, y, floor: 0 });
      if (reqId !== requestIdRef.current) return;
      setMapPickTarget(null);
      await applyEndpointSelection(nearest.place, target);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleSelectBuildingOnMap = async (buildingId: number) => {
    const reqId = ++requestIdRef.current;
    try {
      const detail = await fetchBuildingDetail(buildingId);
      if (reqId !== requestIdRef.current) return;
      setSelectedBuilding(detail);
      if (!routeResult) {
        setArtifactTitle(`${detail.name} 정보`);
      }
      setArtifactError(null);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleSetBuildingAsEndpoint = async (
    buildingId: number,
    buildingName: string,
    target: 'FROM' | 'TO'
  ) => {
    const reqId = ++requestIdRef.current;
    setArtifactError(null);
    try {
      const res = await searchPlaces({ q: buildingName, limit: 20 });
      if (reqId !== requestIdRef.current) return;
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
      if (reqId !== requestIdRef.current) return;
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
      position: lastPt ? { x: lastPt.x, y: lastPt.y } : mapInfo.defaultCenter,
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

  return {
    mapInfo,
    buildings,
    landmarks,
    hasServerError,
    displayedArtifactError,
    routeResult,
    selectedBuilding,
    setSelectedBuilding,
    setRouteServerError,
    bumpRequestId,
    clearNavigationView,
    loadMapAndBuildings,
    runRouteAndAnnounce,
    handleOpenArtifact,
    recalculateActiveRouteIfNeeded,
    applyEndpointSelection,
    handleSwapPlaces,
    handleMapPixelClick,
    handleSelectBuildingOnMap,
    handleSetBuildingAsEndpoint,
    handleOpenNextCourseRoute,
    handleFallbackToMock,
    handleRetryLiveServer,
  };
}

export type MapNavigationController = ReturnType<typeof useMapNavigation>;
