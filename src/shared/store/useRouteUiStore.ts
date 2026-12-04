import { create } from 'zustand';
import { getUseMockMode, setUseMockMode } from '../api/apiClient';
import type { PlaceSummary, RouteMode } from '../types/api';
import type { MapPickTarget } from '../types/ui';

interface RouteUiState {
  useMock: boolean;
  fromPlace: PlaceSummary | null;
  toPlace: PlaceSummary | null;
  mode: RouteMode;
  avoidRoad: boolean;
  avoidStairs: boolean;
  activeStepIndex: number | null;
  mapPickTarget: MapPickTarget;

  setUseMock: (next: boolean) => void;
  setFromPlace: (place: PlaceSummary | null) => void;
  setToPlace: (place: PlaceSummary | null) => void;
  swapPlaces: () => { nextFrom: PlaceSummary | null; nextTo: PlaceSummary | null };
  setRouteOptions: (opts: {
    mode?: RouteMode;
    avoidRoad?: boolean;
    avoidStairs?: boolean;
  }) => void;
  setActiveStepIndex: (index: number | null) => void;
  setMapPickTarget: (target: MapPickTarget) => void;
  toggleMapPickTarget: (target: 'FROM' | 'TO') => void;
  applyRouteSelection: (params: {
    from: PlaceSummary;
    to: PlaceSummary;
    mode: RouteMode;
    avoidRoad: boolean;
    avoidStairs: boolean;
  }) => void;
  clearRouteSelection: () => void;
  resetRouteUi: () => void;
}

const INITIAL_ROUTE_UI = {
  fromPlace: null as PlaceSummary | null,
  toPlace: null as PlaceSummary | null,
  mode: 'FASTEST' as RouteMode,
  avoidRoad: false,
  avoidStairs: false,
  activeStepIndex: 0 as number | null,
  mapPickTarget: null as MapPickTarget,
};

export const useRouteUiStore = create<RouteUiState>((set, get) => ({
  useMock: getUseMockMode(),
  ...INITIAL_ROUTE_UI,

  setUseMock: (next) => {
    setUseMockMode(next);
    set({ useMock: next });
  },

  setFromPlace: (place) => set({ fromPlace: place }),

  setToPlace: (place) => set({ toPlace: place }),

  swapPlaces: () => {
    const { fromPlace, toPlace } = get();
    const nextFrom = toPlace;
    const nextTo = fromPlace;
    set({ fromPlace: nextFrom, toPlace: nextTo });
    return { nextFrom, nextTo };
  },

  setRouteOptions: (opts) =>
    set((state) => ({
      mode: opts.mode ?? state.mode,
      avoidRoad: opts.avoidRoad ?? state.avoidRoad,
      avoidStairs: opts.avoidStairs ?? state.avoidStairs,
    })),

  setActiveStepIndex: (index) => set({ activeStepIndex: index }),

  setMapPickTarget: (target) => set({ mapPickTarget: target }),

  toggleMapPickTarget: (target) =>
    set((state) => ({
      mapPickTarget: state.mapPickTarget === target ? null : target,
    })),

  applyRouteSelection: ({ from, to, mode, avoidRoad, avoidStairs }) =>
    set({
      fromPlace: from,
      toPlace: to,
      mode,
      avoidRoad,
      avoidStairs,
      activeStepIndex: 0,
    }),

  clearRouteSelection: () =>
    set({
      fromPlace: null,
      toPlace: null,
      mapPickTarget: null,
      activeStepIndex: 0,
    }),

  resetRouteUi: () => set({ ...INITIAL_ROUTE_UI }),
}));
