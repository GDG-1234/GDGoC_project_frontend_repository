import { Course, Day } from '../../shared/types/timetable';

export const DAY_ORDER: Day[] = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
];

export const DAY_LABELS: Record<Day, string> = {
  MON: '월',
  TUE: '화',
  WED: '수',
  THU: '목',
  FRI: '금',
  SAT: '토',
  SUN: '일',
};

export const HOUR_HEIGHT_PX = 48;

export interface CourseFormState {
  name: string;
  day: Day;
  startTime: string;
  endTime: string;
  buildingName: string;
  roomNumber: string;
  roomDescription: string;
}

export const EMPTY_COURSE_FORM: CourseFormState = {
  name: '',
  day: 'MON',
  startTime: '10:30',
  endTime: '12:00',
  buildingName: '',
  roomNumber: '',
  roomDescription: '',
};

export function getDefaultSelectedDay(date: Date = new Date()): Day {
  const map: Day[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const today = map[date.getDay()];
  return today === 'SAT' || today === 'SUN' ? 'MON' : today;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9 * 60;
  return h * 60 + m;
}

export function getLocationBadge(course: Course): {
  label: string;
  tone: 'floor' | 'building' | 'none';
} {
  if (!course.location) {
    return { label: '위치 미연결', tone: 'none' };
  }
  if (course.location.precision === 'FLOOR' && course.location.floor !== null) {
    return {
      label: `${course.location.floor < 0 ? `B${Math.abs(course.location.floor)}` : course.location.floor}층 안내`,
      tone: 'floor',
    };
  }
  return { label: '건물 안내', tone: 'building' };
}

export function formatCourseRoom(course: Course): string {
  const parts: string[] = [];
  if (course.buildingName) parts.push(course.buildingName);
  if (course.roomNumber) parts.push(course.roomNumber);
  if (parts.length > 0) return parts.join(' ');
  if (course.room) return course.room;
  if (course.roomDescription) return course.roomDescription;
  return '강의실 미지정';
}

export function getVisibleDays(courses: Course[]): Day[] {
  const base: Day[] = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  if (courses.some((c) => c.day === 'SAT')) base.push('SAT');
  if (courses.some((c) => c.day === 'SUN')) base.push('SUN');
  return base;
}

export function getTimetableHourRange(courses: Course[]): {
  startHour: number;
  endHour: number;
  hours: number[];
} {
  let minH = 9;
  let maxH = 18;
  for (const c of courses) {
    const s = Math.floor(timeToMinutes(c.startTime) / 60);
    const e = Math.ceil(timeToMinutes(c.endTime) / 60);
    if (s < minH) minH = s;
    if (e > maxH) maxH = e;
  }
  const startHour = Math.max(7, minH);
  const endHour = Math.min(23, Math.max(minH + 4, maxH));
  const hours: number[] = [];
  for (let h = startHour; h < endHour; h += 1) hours.push(h);
  return { startHour, endHour, hours };
}

export function buildCourseShadeMap(courses: Course[]): Map<string, number> {
  const map = new Map<string, number>();
  let idx = 0;
  for (const c of courses) {
    const key = c.name.trim();
    if (!map.has(key)) {
      map.set(key, idx % 6);
      idx += 1;
    }
  }
  return map;
}
