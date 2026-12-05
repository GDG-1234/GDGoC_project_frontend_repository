import React, { useRef } from 'react';
import {
  formatDurationText,
  formatFloorLabel,
  formatStepActionLabel,
} from '../../shared/api/apiClient';
import { useRouteUiStore } from '../../shared/store/useRouteUiStore';
import { useWorkspaceUiStore } from '../../shared/store/useWorkspaceUiStore';
import type {
  BuildingDetailResponse,
  BuildingSummary,
  MapInfoResponse,
  PlaceSummary,
  RouteResponse,
} from '../../shared/types/api';
import { Icon } from '../../shared/ui/Icon';
import { ArtifactRouteSearchBar } from '../../widgets/artifact-search/ArtifactRouteSearchBar';
import { ArtifactStepsPanel } from '../../widgets/artifact-steps/ArtifactStepsPanel';
import { BuildingDetailPanel } from '../../widgets/building-detail/BuildingDetailPanel';
import { Map2DViewer } from '../../widgets/map-2d-viewer/Map2DViewer';

interface MapArtifactPanelProps {
  mapInfo: MapInfoResponse;
  buildings: BuildingSummary[];
  landmarks: PlaceSummary[];
  routeResult: RouteResponse | null;
  selectedBuilding: BuildingDetailResponse | null;
  hasServerError: boolean;
  displayedArtifactError: string | null;
  onClose: () => void;
  onCloseBuildingDetail: () => void;
  onSelectFrom: (place: PlaceSummary) => void;
  onSelectTo: (place: PlaceSummary) => void;
  onSwapPlaces: () => void;
  onRetryConnection: () => void;
  onFallbackToMock: () => void;
  onMapPixelClick: (x: number, y: number) => void;
  onSelectBuilding: (buildingId: number) => void;
  onSetBuildingAsEndpoint: (
    buildingId: number,
    buildingName: string,
    target: 'FROM' | 'TO'
  ) => void;
}

export const MapArtifactPanel: React.FC<MapArtifactPanelProps> = ({
  mapInfo,
  buildings,
  landmarks,
  routeResult,
  selectedBuilding,
  hasServerError,
  displayedArtifactError,
  onClose,
  onCloseBuildingDetail,
  onSelectFrom,
  onSelectTo,
  onSwapPlaces,
  onRetryConnection,
  onFallbackToMock,
  onMapPixelClick,
  onSelectBuilding,
  onSetBuildingAsEndpoint,
}) => {
  const useMock = useRouteUiStore((s) => s.useMock);
  const fromPlace = useRouteUiStore((s) => s.fromPlace);
  const toPlace = useRouteUiStore((s) => s.toPlace);
  const mode = useRouteUiStore((s) => s.mode);
  const activeStepIndex = useRouteUiStore((s) => s.activeStepIndex);
  const mapPickTarget = useRouteUiStore((s) => s.mapPickTarget);
  const setActiveStepIndex = useRouteUiStore((s) => s.setActiveStepIndex);
  const toggleMapPickTarget = useRouteUiStore((s) => s.toggleMapPickTarget);

  const isStepsSheetOpen = useWorkspaceUiStore((s) => s.isStepsSheetOpen);
  const isSearchOpen = useWorkspaceUiStore((s) => s.isSearchOpen);
  const artifactTitle = useWorkspaceUiStore((s) => s.artifactTitle);
  const artifactSubtitle = useWorkspaceUiStore((s) => s.artifactSubtitle);
  const setIsStepsSheetOpen = useWorkspaceUiStore((s) => s.setIsStepsSheetOpen);
  const toggleSearchOpen = useWorkspaceUiStore((s) => s.toggleSearchOpen);

  const swipeStartXRef = useRef<number | null>(null);

  const totalSteps = routeResult?.steps.length ?? 0;
  const safeStepIndex =
    activeStepIndex !== null &&
    activeStepIndex >= 0 &&
    activeStepIndex < totalSteps
      ? activeStepIndex
      : 0;
  const activeStep =
    routeResult && totalSteps > 0 ? routeResult.steps[safeStepIndex] : null;

  const moveActiveStep = (nextIndex: number) => {
    if (totalSteps === 0) return;
    setActiveStepIndex(Math.max(0, Math.min(totalSteps - 1, nextIndex)));
  };

  return (
    <aside className="artifact" aria-label="캠퍼스 지도 및 길안내 아티팩트">
      <header className="artifact-header">
        <div className="artifact-header-title">
          {artifactSubtitle && (
            <span className="artifact-header-subtitle">{artifactSubtitle}</span>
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
            onClick={onClose}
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
          onSelectFrom={onSelectFrom}
          onSelectTo={onSelectTo}
          onSwapPlaces={onSwapPlaces}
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
            className={mapPickTarget === 'TO' ? 'pick-pill active' : 'pick-pill'}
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
              {displayedArtifactError || '실서버(/api/v1)에 연결할 수 없습니다.'}
            </strong>
            {hasServerError && !useMock && (
              <span>
                서버 상태와 localhost:5173 접속을 확인하거나 Mock으로 미리 볼 수
                있어요.
              </span>
            )}
          </div>
          <div className="artifact-error-actions">
            <button
              type="button"
              className="retry-btn"
              onClick={onRetryConnection}
            >
              다시 연결
            </button>
            {!useMock && (
              <button
                type="button"
                className="fallback-mock-btn"
                onClick={onFallbackToMock}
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
          onMapPixelClick={onMapPixelClick}
          onSelectStep={(idx) => setActiveStepIndex(idx)}
          onSelectBuilding={onSelectBuilding}
        />
      </div>

      {selectedBuilding ? (
        <BuildingDetailPanel
          building={selectedBuilding}
          onClose={onCloseBuildingDetail}
          onSetAsFrom={(id, name) => onSetBuildingAsEndpoint(id, name, 'FROM')}
          onSetAsTo={(id, name) => onSetBuildingAsEndpoint(id, name, 'TO')}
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
                moveActiveStep(
                  delta < 0 ? safeStepIndex + 1 : safeStepIndex - 1
                );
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
                      ? `${formatStepActionLabel(
                          activeStep.action
                        )} · ${formatFloorLabel(activeStep.floor)}${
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
                <Icon name="walk" size={17} /> {routeResult.summary.totalKcal}{' '}
                kcal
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
  );
};
