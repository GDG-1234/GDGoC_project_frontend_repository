import React, { useMemo } from 'react';
import { Course } from '../../shared/types/timetable';
import {
  buildCourseShadeMap,
  DAY_LABELS,
  formatCourseRoom,
  getTimetableHourRange,
  getVisibleDays,
  HOUR_HEIGHT_PX,
  timeToMinutes,
} from './timetableUtils';

interface TimetableWeekGridProps {
  courses: Course[];
  isVisible: boolean;
  onSelectCourse: (course: Course) => void;
}

export const TimetableWeekGrid: React.FC<TimetableWeekGridProps> = ({
  courses,
  isVisible,
  onSelectCourse,
}) => {
  const visibleDays = useMemo(() => getVisibleDays(courses), [courses]);

  const { startHour, hours } = useMemo(
    () => getTimetableHourRange(courses),
    [courses]
  );

  const courseShadeMap = useMemo(() => buildCourseShadeMap(courses), [courses]);

  return (
    <div
      className={
        isVisible ? 'timetable-grid-wrap' : 'timetable-grid-wrap is-hidden'
      }
    >
      <div
        className="timetable-grid-header"
        style={{
          gridTemplateColumns: `42px repeat(${visibleDays.length}, minmax(0, 1fr))`,
        }}
      >
        <span />
        {visibleDays.map((day) => (
          <strong key={day}>{DAY_LABELS[day]}</strong>
        ))}
      </div>
      <div
        className="timetable-grid-body"
        style={{
          gridTemplateColumns: `42px repeat(${visibleDays.length}, minmax(0, 1fr))`,
          height: `${hours.length * HOUR_HEIGHT_PX}px`,
        }}
      >
        <div className="timetable-time-col">
          {hours.map((h) => (
            <div
              key={h}
              className="timetable-time-slot"
              style={{ height: `${HOUR_HEIGHT_PX}px` }}
            >
              {String(h).padStart(2, '0')}
            </div>
          ))}
        </div>

        {visibleDays.map((day) => {
          const items = courses.filter((c) => c.day === day);
          return (
            <div key={day} className="timetable-day-col">
              {hours.map((h) => (
                <div
                  key={h}
                  className="timetable-hour-cell"
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                />
              ))}
              {items.map((course, idx) => {
                const startMin = timeToMinutes(course.startTime);
                const endMin = timeToMinutes(course.endTime);
                const top =
                  ((startMin - startHour * 60) / 60) * HOUR_HEIGHT_PX;
                const height = Math.max(
                  28,
                  ((endMin - startMin) / 60) * HOUR_HEIGHT_PX - 2
                );
                const shadeIdx = courseShadeMap.get(course.name.trim()) ?? 0;
                return (
                  <button
                    key={course.id ?? `${day}-${idx}`}
                    type="button"
                    className={`timetable-course-block shade-${shadeIdx}`}
                    style={{ top: `${top}px`, height: `${height}px` }}
                    onClick={() => onSelectCourse(course)}
                    title={`${course.name} (${course.startTime}~${course.endTime}) · ${formatCourseRoom(course)}`}
                  >
                    <strong className="timetable-block-name">
                      {course.name}
                    </strong>
                    <span className="timetable-block-room">
                      {formatCourseRoom(course)}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};
