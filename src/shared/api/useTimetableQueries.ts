import { useMutation, useQuery } from '@tanstack/react-query';
import type { RouteMode } from '../types/api';
import type { CourseInput, TimetableResponse } from '../types/timetable';
import {
  clearMyTimetable,
  createTimetableCourse,
  deleteTimetableCourse,
  fetchMyTimetable,
  fetchNextCourse,
  updateTimetableCourse,
} from './timetableApi';
import { queryClient, queryKeys } from './queryClient';

export function invalidateTimetableAndNextCourse(): Promise<void[]> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.timetable() }),
    queryClient.invalidateQueries({ queryKey: ['nextCourse'] }),
  ]);
}

export function useTimetableQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.timetable(),
    queryFn: () => fetchMyTimetable(),
    enabled,
  });
}

export function useNextCourseQuery(
  params: {
    fromPlaceId?: number;
    mode: RouteMode;
    avoidStairs: boolean;
  },
  enabled: boolean
) {
  return useQuery({
    queryKey: queryKeys.nextCourse(params),
    queryFn: () => fetchNextCourse(params),
    enabled,
    staleTime: 60_000,
  });
}

export function useCreateCourseMutation() {
  return useMutation({
    mutationFn: (payload: CourseInput) => createTimetableCourse(payload),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse();
    },
  });
}

export function useUpdateCourseMutation() {
  return useMutation({
    mutationFn: ({
      courseId,
      payload,
    }: {
      courseId: number;
      payload: CourseInput;
    }) => updateTimetableCourse(courseId, payload),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse();
    },
  });
}

export function useDeleteCourseMutation() {
  return useMutation({
    mutationFn: (courseId: number) => deleteTimetableCourse(courseId),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse();
    },
  });
}

export function useClearTimetableMutation() {
  return useMutation({
    mutationFn: () => clearMyTimetable(),
    onSuccess: () => {
      queryClient.setQueryData<TimetableResponse>(queryKeys.timetable(), {
        courses: [],
        updatedAt: null,
      });
      queryClient.removeQueries({ queryKey: ['nextCourse'] });
    },
  });
}
