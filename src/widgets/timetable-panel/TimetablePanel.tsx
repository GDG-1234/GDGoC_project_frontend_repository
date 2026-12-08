import React, { useMemo, useState } from 'react';
import { TimetableApiError } from '../../shared/api/timetableApi';
import {
  invalidateTimetableAndNextCourse,
  useClearTimetableMutation,
  useCreateCourseMutation,
  useDeleteCourseMutation,
  useTimetableQuery,
  useUpdateCourseMutation,
} from '../../shared/api/useTimetableQueries';
import { BuildingSummary } from '../../shared/types/api';
import {
  Course,
  CourseInput,
  Day,
  NextCourseResponse,
} from '../../shared/types/timetable';
import { Icon } from '../../shared/ui/Icon';
import { CourseForm } from './CourseForm';
import {
  NextCourseBanner,
  NextCourseRouteOptions,
} from './NextCourseBanner';
import { TimetableDayList } from './TimetableDayList';
import { TimetablePasteSection } from './TimetablePasteSection';
import { TimetableWeekGrid } from './TimetableWeekGrid';
import {
  CourseFormState,
  EMPTY_COURSE_FORM,
  getDefaultSelectedDay,
  timeToMinutes,
} from './timetableUtils';

interface TimetablePanelProps {
  isAuthenticated: boolean;
  authLoading: boolean;
  buildings: BuildingSummary[];
  onSignIn: () => void;
  onClose: () => void;
  onOpenRouteOnMap: (
    info: NextCourseResponse,
    options: NextCourseRouteOptions
  ) => void;
}

export const TimetablePanel: React.FC<TimetablePanelProps> = ({
  isAuthenticated,
  authLoading,
  buildings,
  onSignIn,
  onClose,
  onOpenRouteOnMap,
}) => {
  const timetableQuery = useTimetableQuery(isAuthenticated);
  const createCourseMutation = useCreateCourseMutation();
  const updateCourseMutation = useUpdateCourseMutation();
  const deleteCourseMutation = useDeleteCourseMutation();
  const clearTimetableMutation = useClearTimetableMutation();

  const courses = useMemo(
    () => (isAuthenticated ? (timetableQuery.data?.courses ?? []) : []),
    [isAuthenticated, timetableQuery.data]
  );
  const updatedAt = isAuthenticated
    ? (timetableQuery.data?.updatedAt ?? null)
    : null;
  const loadStatus: 'idle' | 'loading' | 'loaded' | 'error' = !isAuthenticated
    ? 'idle'
    : timetableQuery.isError
    ? 'error'
    : timetableQuery.isPending
    ? 'loading'
    : 'loaded';
  const loading = isAuthenticated && timetableQuery.isPending;
  const saving =
    createCourseMutation.isPending ||
    updateCourseMutation.isPending ||
    deleteCourseMutation.isPending ||
    clearTimetableMutation.isPending;
  const [actionError, setActionError] = useState<string | null>(null);
  const queryErrorText = timetableQuery.error
    ? timetableQuery.error instanceof TimetableApiError
      ? timetableQuery.error.message
      : '시간표를 불러오지 못했어요.'
    : null;
  const errorText = actionError ?? queryErrorText;

  // 뷰 전환 & 모바일 요일 선택
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedDay, setSelectedDay] = useState<Day>(() =>
    getDefaultSelectedDay()
  );

  // 직접 입력 폼 (신규 추가 / 기존 수업 수정)
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [isPasteOpen, setIsPasteOpen] = useState<boolean>(false);
  const [editingCourseId, setEditingCourseId] = useState<number | null>(null);
  const [editingOriginals, setEditingOriginals] = useState<{
    weeks: string | null;
    room: string | null;
    buildingName: string;
    roomNumber: string;
  } | null>(null);
  const [form, setForm] = useState<CourseFormState>(EMPTY_COURSE_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  // 전체 삭제 확인
  const [confirmClearOpen, setConfirmClearOpen] = useState<boolean>(false);

  const openCreateForm = () => {
    setIsPasteOpen(false);
    setEditingCourseId(null);
    setEditingOriginals(null);
    setForm({ ...EMPTY_COURSE_FORM, day: selectedDay });
    setFormError(null);
    setIsFormOpen(true);
  };

  const openPastePanel = () => {
    closeForm();
    setIsPasteOpen((prev) => !prev);
  };

  const openEditForm = (course: Course) => {
    if (course.id === null) return;
    setIsPasteOpen(false);
    setEditingCourseId(course.id);
    setEditingOriginals({
      weeks: course.weeks ?? null,
      room: course.room ?? null,
      buildingName: course.buildingName || '',
      roomNumber: course.roomNumber || '',
    });
    setForm({
      name: course.name,
      day: course.day,
      startTime: course.startTime,
      endTime: course.endTime,
      buildingName: course.buildingName || '',
      roomNumber: course.roomNumber || '',
      roomDescription: course.roomDescription || '',
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingCourseId(null);
    setEditingOriginals(null);
    setFormError(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormError('과목명을 입력해 주세요.');
      return;
    }
    if (timeToMinutes(form.endTime) <= timeToMinutes(form.startTime)) {
      setFormError('종료 시간은 시작 시간보다 늦어야 해요.');
      return;
    }

    const nextBuilding = form.buildingName.trim();
    const nextRoomNumber = form.roomNumber.trim();
    const roomFieldsChanged =
      editingOriginals !== null &&
      (nextBuilding !== editingOriginals.buildingName.trim() ||
        nextRoomNumber !== editingOriginals.roomNumber.trim());

    const payload: CourseInput = {
      name: trimmedName,
      day: form.day,
      startTime: form.startTime,
      endTime: form.endTime,
      buildingName: nextBuilding || null,
      roomNumber: nextRoomNumber || null,
      roomDescription: form.roomDescription.trim() || null,
      ...(editingOriginals !== null
        ? {
            weeks: editingOriginals.weeks,
            room: roomFieldsChanged ? null : editingOriginals.room,
          }
        : {}),
    };

    setFormError(null);
    try {
      if (editingCourseId !== null) {
        await updateCourseMutation.mutateAsync({
          courseId: editingCourseId,
          payload,
        });
      } else {
        await createCourseMutation.mutateAsync(payload);
      }
      closeForm();
    } catch (err) {
      setFormError(
        err instanceof TimetableApiError
          ? err.message
          : '수업을 저장하지 못했어요.'
      );
    }
  };

  const handleDeleteCourse = async (courseId: number) => {
    setActionError(null);
    try {
      await deleteCourseMutation.mutateAsync(courseId);
      if (editingCourseId === courseId) {
        closeForm();
      }
    } catch (err) {
      setActionError(
        err instanceof TimetableApiError
          ? err.message
          : '수업을 삭제하지 못했어요.'
      );
    }
  };

  const handleClearAll = async () => {
    setActionError(null);
    try {
      await clearTimetableMutation.mutateAsync();
      setConfirmClearOpen(false);
      closeForm();
    } catch (err) {
      setActionError(
        err instanceof TimetableApiError
          ? err.message
          : '시간표를 비우지 못했어요.'
      );
    }
  };

  return (
    <aside className="artifact timetable-artifact" aria-label="내 시간표">
      <header className="artifact-header">
        <div>
          <h2>내 시간표</h2>
        </div>
        <div className="artifact-header-actions">
          {isAuthenticated && (
            <>
              <button
                type="button"
                className={
                  isPasteOpen
                    ? 'header-search-toggle active'
                    : 'header-search-toggle'
                }
                onClick={openPastePanel}
                disabled={saving}
                title="nDRIMS 엑셀 붙여넣기"
              >
                <Icon name="paste" size={14} />
                <span>엑셀</span>
              </button>
              <button
                type="button"
                className={
                  isFormOpen
                    ? 'header-search-toggle active'
                    : 'header-search-toggle'
                }
                onClick={openCreateForm}
                disabled={saving}
              >
                <Icon name="plus" size={14} />
                <span>수업 추가</span>
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="시간표 닫기"
          >
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div className="timetable-body">
        {!isAuthenticated ? (
          <div className="timetable-empty-state">
            <span className="timetable-eyebrow">MY TIMETABLE</span>
            <h3>로그인하고 내 시간표를 등록해 보세요</h3>
            <p>
              수업을 등록하면 강의실이 캠퍼스 지도와 자동으로 연결되고, 현재 시간
              기준으로 다음 수업 가는 길까지 바로 안내받을 수 있어요.
            </p>
            <button
              type="button"
              className="google-login-btn"
              disabled={authLoading}
              onClick={onSignIn}
            >
              <span>
                {authLoading ? '로그인 확인 중...' : 'Google 계정으로 로그인'}
              </span>
              <Icon name="arrow" size={16} />
            </button>
          </div>
        ) : (
          <>
            {errorText && (
              <div className="artifact-error-banner" role="alert">
                <div className="artifact-error-copy">
                  <strong>{errorText}</strong>
                </div>
                <button
                  type="button"
                  className="retry-btn"
                  onClick={() => {
                    setActionError(null);
                    void timetableQuery.refetch();
                  }}
                >
                  다시 시도
                </button>
              </div>
            )}

            <NextCourseBanner
              hasCourses={courses.length > 0}
              onOpenRouteOnMap={onOpenRouteOnMap}
            />

            {isPasteOpen && (
              <TimetablePasteSection
                existingCount={courses.length}
                existingStatus={loadStatus}
                onSaved={async () => {
                  await invalidateTimetableAndNextCourse();
                }}
                onClose={() => setIsPasteOpen(false)}
              />
            )}

            {isFormOpen && (
              <CourseForm
                isEditing={editingCourseId !== null}
                form={form}
                formError={formError}
                saving={saving}
                buildings={buildings}
                onChangeForm={setForm}
                onSubmit={handleSubmitForm}
                onDelete={
                  editingCourseId !== null
                    ? () => void handleDeleteCourse(editingCourseId)
                    : undefined
                }
                onClose={closeForm}
              />
            )}

            <div className="timetable-toolbar">
              <div className="timetable-toolbar-meta">
                <strong>등록된 수업 {courses.length}개</strong>
                {updatedAt && (
                  <span>
                    업데이트 {new Date(updatedAt).toLocaleDateString('ko-KR')}
                  </span>
                )}
              </div>
              <div className="timetable-toolbar-actions">
                <div
                  className="timetable-view-switch desktop-only-flex"
                  role="group"
                  aria-label="시간표 보기 방식"
                >
                  <button
                    type="button"
                    className={viewMode === 'grid' ? 'active' : ''}
                    onClick={() => setViewMode('grid')}
                  >
                    주간표
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'list' ? 'active' : ''}
                    onClick={() => setViewMode('list')}
                  >
                    목록
                  </button>
                </div>
                {courses.length > 0 && (
                  <button
                    type="button"
                    className="timetable-text-btn"
                    onClick={() => setConfirmClearOpen(true)}
                    disabled={saving}
                  >
                    전체 비우기
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="timetable-loading">시간표를 불러오는 중...</div>
            ) : courses.length === 0 ? (
              <div className="timetable-empty-state compact">
                <h3>아직 등록된 수업이 없어요</h3>
                <p>
                  수업을 하나씩 직접 추가하거나, nDRIMS 시간표 엑셀을 복사해
                  한 번에 불러올 수 있어요.
                </p>
                <div className="timetable-empty-actions">
                  <button
                    type="button"
                    className="timetable-btn-primary"
                    onClick={openCreateForm}
                  >
                    수업 직접 추가
                  </button>
                  <button
                    type="button"
                    className="timetable-btn-secondary"
                    onClick={() => {
                      closeForm();
                      setIsPasteOpen(true);
                    }}
                  >
                    nDRIMS 엑셀 붙여넣기
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* PC 주간 시간표 그리드 */}
                <TimetableWeekGrid
                  courses={courses}
                  isVisible={viewMode === 'grid'}
                  onSelectCourse={openEditForm}
                />

                {/* 모바일 기본 뷰 & PC 목록 뷰 */}
                <TimetableDayList
                  courses={courses}
                  selectedDay={selectedDay}
                  forceShow={viewMode === 'list'}
                  onSelectDay={setSelectedDay}
                  onEditCourse={openEditForm}
                  onDeleteCourse={(courseId) => void handleDeleteCourse(courseId)}
                />
              </>
            )}

            {confirmClearOpen && (
              <div
                className="confirm-modal-backdrop"
                role="presentation"
                onClick={() => setConfirmClearOpen(false)}
              >
                <div
                  className="confirm-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="clear-tt-title"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3 id="clear-tt-title">시간표를 모두 비울까요?</h3>
                  <p>
                    등록된 수업 {courses.length}개가 모두 삭제되며 되돌릴 수
                    없어요.
                  </p>
                  <div className="confirm-modal-actions">
                    <button
                      type="button"
                      className="confirm-btn-cancel"
                      onClick={() => setConfirmClearOpen(false)}
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      className="confirm-btn-danger"
                      disabled={saving}
                      onClick={() => void handleClearAll()}
                    >
                      {saving ? '삭제 중...' : '전체 삭제'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
