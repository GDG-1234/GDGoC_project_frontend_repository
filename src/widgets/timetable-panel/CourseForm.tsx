import React, { useMemo } from 'react';
import { BuildingSummary } from '../../shared/types/api';
import { Day } from '../../shared/types/timetable';
import { Icon } from '../../shared/ui/Icon';
import { CourseFormState, DAY_LABELS, DAY_ORDER } from './timetableUtils';

interface CourseFormProps {
  isEditing: boolean;
  form: CourseFormState;
  formError: string | null;
  saving: boolean;
  buildings: BuildingSummary[];
  onChangeForm: React.Dispatch<React.SetStateAction<CourseFormState>>;
  onSubmit: (e: React.FormEvent) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export const CourseForm: React.FC<CourseFormProps> = ({
  isEditing,
  form,
  formError,
  saving,
  buildings,
  onChangeForm,
  onSubmit,
  onDelete,
  onClose,
}) => {
  const sortedBuildingNames = useMemo(() => {
    const names = buildings.map((b) => b.name);
    if (form.buildingName && !names.includes(form.buildingName)) {
      return [form.buildingName, ...names];
    }
    return names;
  }, [buildings, form.buildingName]);

  return (
    <form className="timetable-form" onSubmit={onSubmit}>
      <div className="timetable-form-head">
        <strong>{isEditing ? '수업 수정' : '새 수업 추가'}</strong>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="입력 폼 닫기"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {formError && (
        <p className="timetable-form-error" role="alert">
          {formError}
        </p>
      )}

      <label className="timetable-field">
        <span>과목명 *</span>
        <input
          type="text"
          value={form.name}
          onChange={(e) =>
            onChangeForm((prev) => ({ ...prev, name: e.target.value }))
          }
          placeholder="예: 소프트웨어공학"
          maxLength={100}
          required
        />
      </label>

      <div className="timetable-field-row timetable-field-row-3">
        <label className="timetable-field">
          <span>요일 *</span>
          <select
            value={form.day}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                day: e.target.value as Day,
              }))
            }
          >
            {DAY_ORDER.map((d) => (
              <option key={d} value={d}>
                {DAY_LABELS[d]}요일
              </option>
            ))}
          </select>
        </label>
        <label className="timetable-field">
          <span>시작 *</span>
          <input
            type="time"
            value={form.startTime}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                startTime: e.target.value,
              }))
            }
            required
          />
        </label>
        <label className="timetable-field">
          <span>종료 *</span>
          <input
            type="time"
            value={form.endTime}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                endTime: e.target.value,
              }))
            }
            required
          />
        </label>
      </div>

      <div className="timetable-field-row">
        <label className="timetable-field">
          <span>건물 (길안내 연결)</span>
          <select
            value={form.buildingName}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                buildingName: e.target.value,
              }))
            }
          >
            <option value="">선택 안 함</option>
            {sortedBuildingNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="timetable-field">
          <span>호실</span>
          <input
            type="text"
            value={form.roomNumber}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                roomNumber: e.target.value,
              }))
            }
            placeholder="예: 5145"
          />
        </label>
      </div>

      <label className="timetable-field">
        <span>강의실 메모 (선택)</span>
        <input
          type="text"
          value={form.roomDescription}
          onChange={(e) =>
            onChangeForm((prev) => ({
              ...prev,
              roomDescription: e.target.value,
            }))
          }
          placeholder="예: 실습실, 교수님 연구실 옆"
        />
      </label>

      <div className="timetable-form-actions">
        {isEditing && onDelete && (
          <button
            type="button"
            className="timetable-btn-danger-ghost"
            disabled={saving}
            onClick={onDelete}
          >
            삭제
          </button>
        )}
        <div className="timetable-form-actions-right">
          <button
            type="button"
            className="timetable-btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            취소
          </button>
          <button
            type="submit"
            className="timetable-btn-primary"
            disabled={saving}
          >
            {saving ? '저장 중...' : isEditing ? '수정 저장' : '수업 등록'}
          </button>
        </div>
      </div>
    </form>
  );
};
