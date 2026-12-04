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
