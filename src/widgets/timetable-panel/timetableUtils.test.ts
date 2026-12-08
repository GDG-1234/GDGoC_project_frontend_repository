import { describe, expect, it } from 'vitest';
import { Course } from '../../shared/types/timetable';
import {
  buildCourseShadeMap,
  formatCourseRoom,
  getDefaultSelectedDay,
  getLocationBadge,
  getTimetableHourRange,
  getVisibleDays,
  timeToMinutes,
} from './timetableUtils';

function makeCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 1,
    name: '소프트웨어공학',
    day: 'MON',
    startTime: '10:30',
    endTime: '12:00',
    buildingName: '신공학관',
    roomNumber: '5145',
    roomDescription: null,
    room: null,
    weeks: null,
    floor: null,
    location: null,
    ...overrides,
  };
}

describe('timetableUtils', () => {
  it('timeToMinutes parses HH:MM and falls back to 09:00 on invalid input', () => {
    expect(timeToMinutes('10:30')).toBe(630);
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('invalid')).toBe(540);
  });

  it('getDefaultSelectedDay returns weekday as-is and maps weekends to MON', () => {
    expect(getDefaultSelectedDay(new Date('2026-12-09T12:00:00'))).toBe('WED');
    expect(getDefaultSelectedDay(new Date('2026-12-12T12:00:00'))).toBe('MON');
    expect(getDefaultSelectedDay(new Date('2026-12-13T12:00:00'))).toBe('MON');
  });

  it('getLocationBadge distinguishes floor(including B1), building, and none', () => {
    expect(getLocationBadge(makeCourse({ location: null }))).toEqual({
      label: '위치 미연결',
      tone: 'none',
    });
    expect(
      getLocationBadge(
        makeCourse({
          location: {
            buildingId: 1,
            buildingName: '신공학관',
            floor: 4,
            placeId: 101,
            placeName: '신공학관 4층',
            precision: 'FLOOR',
          },
        })
      )
    ).toEqual({ label: '4층 안내', tone: 'floor' });
    expect(
      getLocationBadge(
        makeCourse({
          location: {
            buildingId: 2,
            buildingName: '문화관',
            floor: -1,
            placeId: 102,
            placeName: '문화관 B1층',
            precision: 'FLOOR',
          },
        })
      )
    ).toEqual({ label: 'B1층 안내', tone: 'floor' });
    expect(
      getLocationBadge(
        makeCourse({
          location: {
            buildingId: 3,
            buildingName: '명진관',
            floor: null,
            placeId: 103,
            placeName: '명진관',
            precision: 'BUILDING',
          },
        })
      )
    ).toEqual({ label: '건물 안내', tone: 'building' });
  });

  it('formatCourseRoom prioritizes building+roomNumber, then room, roomDescription, fallback', () => {
    expect(formatCourseRoom(makeCourse())).toBe('신공학관 5145');
    expect(
      formatCourseRoom(
        makeCourse({
          buildingName: null,
          roomNumber: null,
          room: '신공-5145',
        })
      )
    ).toBe('신공-5145');
    expect(
      formatCourseRoom(
        makeCourse({
          buildingName: null,
          roomNumber: null,
          room: null,
          roomDescription: '실습실',
        })
      )
    ).toBe('실습실');
    expect(
      formatCourseRoom(
        makeCourse({
          buildingName: null,
          roomNumber: null,
          room: null,
          roomDescription: null,
        })
      )
    ).toBe('강의실 미지정');
  });

  it('getVisibleDays returns MON-FRI by default and appends SAT/SUN when present', () => {
    expect(getVisibleDays([])).toEqual(['MON', 'TUE', 'WED', 'THU', 'FRI']);
    expect(
      getVisibleDays([
        makeCourse({ day: 'SAT' }),
        makeCourse({ id: 2, day: 'SUN' }),
      ])
    ).toEqual(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
  });

  it('getTimetableHourRange defaults to 9..18 and clamps within 7..23', () => {
    expect(getTimetableHourRange([])).toEqual({
      startHour: 9,
      endHour: 18,
      hours: [9, 10, 11, 12, 13, 14, 15, 16, 17],
    });
    const expanded = getTimetableHourRange([
      makeCourse({ startTime: '08:00', endTime: '20:30' }),
    ]);
    expect(expanded.startHour).toBe(8);
    expect(expanded.endHour).toBe(21);
    expect(expanded.hours[0]).toBe(8);
    expect(expanded.hours[expanded.hours.length - 1]).toBe(20);
  });

  it('buildCourseShadeMap assigns consistent 0..5 shade indices by trimmed course name', () => {
    const courses = [
      makeCourse({ id: 1, name: '알고리즘' }),
      makeCourse({ id: 2, name: ' 알고리즘 ' }),
      makeCourse({ id: 3, name: '운영체제' }),
    ];
    const map = buildCourseShadeMap(courses);
    expect(map.get('알고리즘')).toBe(0);
    expect(map.get('운영체제')).toBe(1);
    expect(map.size).toBe(2);
  });
});
