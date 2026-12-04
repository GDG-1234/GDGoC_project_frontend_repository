import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

export const queryKeys = {
  mapInfo: (useMock: boolean) => ['mapInfo', { useMock }] as const,
  buildings: (useMock: boolean) => ['buildings', { useMock }] as const,
  conversations: () => ['conversations'] as const,
  timetable: () => ['timetable'] as const,
  nextCourse: (params: {
    fromPlaceId?: number;
    mode: string;
    avoidStairs: boolean;
  }) => ['nextCourse', params] as const,
};

/**
 * 로그아웃·세션 종료 시 모든 사용자 캐시를 일괄 초기화하고,
 * 비로그인 화면에서도 필요한 공개 지도·건물 데이터만 재조회한다.
 */
export function clearSessionQueryCache(): void {
  queryClient.clear();
  void queryClient.refetchQueries({ queryKey: ['mapInfo'] });
  void queryClient.refetchQueries({ queryKey: ['buildings'] });
}
