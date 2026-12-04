import { beforeEach, describe, expect, it } from 'vitest';
import { getUseMockMode, setUseMockMode } from '../api/apiClient';
import type { PlaceSummary } from '../types/api';
import { useRouteUiStore } from './useRouteUiStore';

const PLACE_A: PlaceSummary = {
  id: 1,
  name: '신공학관',
  category: 'BUILDING',
  buildingId: 1,
  buildingName: '신공학관',
  floor: 0,
  position: { x: 100, y: 200 },
};

const PLACE_B: PlaceSummary = {
  id: 2,
  name: '중앙도서관',
  category: 'BUILDING',
  buildingId: 2,
  buildingName: '중앙도서관',
  floor: 0,
  position: { x: 300, y: 400 },
};

describe('useRouteUiStore', () => {
  beforeEach(() => {
    setUseMockMode(false);
    useRouteUiStore.getState().setUseMock(false);
    useRouteUiStore.getState().resetRouteUi();
  });

  it('출발지·도착지를 교환하고 새 값을 반환한다', () => {
    useRouteUiStore.getState().setFromPlace(PLACE_A);
    useRouteUiStore.getState().setToPlace(PLACE_B);

    const swapped = useRouteUiStore.getState().swapPlaces();

    expect(swapped).toEqual({ nextFrom: PLACE_B, nextTo: PLACE_A });
    expect(useRouteUiStore.getState().fromPlace).toEqual(PLACE_B);
    expect(useRouteUiStore.getState().toPlace).toEqual(PLACE_A);
  });

  it('setRouteOptions는 전달된 옵션만 부분 업데이트한다', () => {
    useRouteUiStore.getState().setRouteOptions({ mode: 'EASIEST' });
    useRouteUiStore.getState().setRouteOptions({ avoidRoad: true });

    const state = useRouteUiStore.getState();
    expect(state.mode).toBe('EASIEST');
    expect(state.avoidRoad).toBe(true);
    expect(state.avoidStairs).toBe(false);
  });

  it('toggleMapPickTarget은 같은 대상 클릭 시 해제하고 다른 대상이면 전환한다', () => {
    useRouteUiStore.getState().toggleMapPickTarget('FROM');
    expect(useRouteUiStore.getState().mapPickTarget).toBe('FROM');

    useRouteUiStore.getState().toggleMapPickTarget('TO');
    expect(useRouteUiStore.getState().mapPickTarget).toBe('TO');

    useRouteUiStore.getState().toggleMapPickTarget('TO');
    expect(useRouteUiStore.getState().mapPickTarget).toBeNull();
  });

  it('applyRouteSelection은 경로와 옵션을 반영하고 activeStepIndex를 0으로 초기화한다', () => {
    useRouteUiStore.getState().setActiveStepIndex(4);
    useRouteUiStore.getState().applyRouteSelection({
      from: PLACE_A,
      to: PLACE_B,
      mode: 'EASIEST',
      avoidRoad: true,
      avoidStairs: true,
    });

    const state = useRouteUiStore.getState();
    expect(state.fromPlace).toEqual(PLACE_A);
    expect(state.toPlace).toEqual(PLACE_B);
    expect(state.mode).toBe('EASIEST');
    expect(state.avoidRoad).toBe(true);
    expect(state.avoidStairs).toBe(true);
    expect(state.activeStepIndex).toBe(0);
  });

  it('clearRouteSelection은 선택 장소만 비우고 경로 옵션은 유지하며, resetRouteUi는 옵션까지 초기화한다', () => {
    useRouteUiStore.getState().applyRouteSelection({
      from: PLACE_A,
      to: PLACE_B,
      mode: 'EASIEST',
      avoidRoad: true,
      avoidStairs: true,
    });
    useRouteUiStore.getState().setMapPickTarget('FROM');

    useRouteUiStore.getState().clearRouteSelection();
    expect(useRouteUiStore.getState()).toMatchObject({
      fromPlace: null,
      toPlace: null,
      mapPickTarget: null,
      activeStepIndex: 0,
      mode: 'EASIEST',
      avoidRoad: true,
      avoidStairs: true,
    });

    useRouteUiStore.getState().resetRouteUi();
    expect(useRouteUiStore.getState()).toMatchObject({
      mode: 'FASTEST',
      avoidRoad: false,
      avoidStairs: false,
    });
  });

  it('setUseMock 호출 시 apiClient 런타임 Mock 모드와 동기화된다', () => {
    useRouteUiStore.getState().setUseMock(true);
    expect(useRouteUiStore.getState().useMock).toBe(true);
    expect(getUseMockMode()).toBe(true);

    useRouteUiStore.getState().setUseMock(false);
    expect(useRouteUiStore.getState().useMock).toBe(false);
    expect(getUseMockMode()).toBe(false);
  });
});
