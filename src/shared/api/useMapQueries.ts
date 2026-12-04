import { useQuery } from '@tanstack/react-query';
import { fetchBuildings, fetchMapInfo } from './apiClient';
import { queryKeys } from './queryClient';

const MAP_STALE_TIME_MS = 5 * 60_000;

export function useMapInfoQuery(useMock: boolean) {
  return useQuery({
    queryKey: queryKeys.mapInfo(useMock),
    queryFn: () => fetchMapInfo(),
    staleTime: MAP_STALE_TIME_MS,
  });
}

export function useBuildingsQuery(useMock: boolean) {
  return useQuery({
    queryKey: queryKeys.buildings(useMock),
    queryFn: async () => {
      const res = await fetchBuildings();
      return res.items;
    },
    staleTime: MAP_STALE_TIME_MS,
  });
}
