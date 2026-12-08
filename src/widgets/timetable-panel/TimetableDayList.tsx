import React, { useMemo } from 'react';
import { Course, Day } from '../../shared/types/timetable';
import { Icon } from '../../shared/ui/Icon';
import {
  DAY_LABELS,
  DAY_ORDER,
  formatCourseRoom,
  getLocationBadge,
} from './timetableUtils';

interface TimetableDayListProps {
  courses: Course[];
  selectedDay: Day;
  forceShow: boolean;
  onSelectDay: (day: Day) => void;
  onEditCourse: (course: Course) => void;
  onDeleteCourse: (courseId: number) => void;
}

export const TimetableDayList: React.FC<TimetableDayListProps> = ({
  courses,
  selectedDay,
  forceShow,
  onSelectDay,
  onEditCourse,
  onDeleteCourse,
}) => {
  const dayCourses = useMemo(
    () =>
      courses
        .filter((c) => c.day === selectedDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [courses, selectedDay]
  );

  return (
    <div
      className={
        forceShow ? 'timetable-list-wrap force-show' : 'timetable-list-wrap'
      }
    >
      <div className="timetable-day-tabs" role="tablist">
        {DAY_ORDER.map((day) => {
          const count = courses.filter((c) => c.day === day).length;
          if (
            (day === 'SAT' || day === 'SUN') &&
            count === 0 &&
            selectedDay !== day
          ) {
            return null;
          }
          return (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={selectedDay === day}
              className={
                selectedDay === day
                  ? 'timetable-day-tab active'
                  : 'timetable-day-tab'
              }
              onClick={() => onSelectDay(day)}
            >
              <span>{DAY_LABELS[day]}</span>
              {count > 0 && <small>{count}</small>}
            </button>
          );
        })}
      </div>

      {dayCourses.length === 0 ? (
        <p className="timetable-day-empty">
          {DAY_LABELS[selectedDay]}요일에는 등록된 수업이 없어요.
        </p>
      ) : (
        <ul className="timetable-course-list">
          {dayCourses.map((course, idx) => {
            const badge = getLocationBadge(course);
            return (
              <li
                key={course.id ?? `${course.day}-${idx}`}
                className="timetable-course-row"
              >
                <div className="timetable-course-row-main">
                  <span className="timetable-course-time">
                    {course.startTime} ~ {course.endTime}
                  </span>
                  <strong>{course.name}</strong>
                  <div className="timetable-course-meta">
                    <span>{formatCourseRoom(course)}</span>
                    <span
                      className={`timetable-loc-badge tone-${badge.tone}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </div>
                {course.id !== null && (
                  <div className="timetable-course-row-actions">
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => onEditCourse(course)}
                      aria-label={`${course.name} 수정`}
                      title="수정"
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => onDeleteCourse(course.id!)}
                      aria-label={`${course.name} 삭제`}
                      title="삭제"
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
