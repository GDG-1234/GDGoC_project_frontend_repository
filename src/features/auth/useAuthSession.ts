import { useCallback, useEffect, useRef, useState } from 'react';
import {
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
} from '../../shared/api/firebaseAuth';
import { fetchMe, PortalApiError } from '../../shared/api/portalApi';
import { clearSessionQueryCache } from '../../shared/api/queryClient';
import { useWorkspaceUiStore } from '../../shared/store/useWorkspaceUiStore';
import type { UserResponse } from '../../shared/types/portal';

const REMAINING_QUOTA_STORAGE_KEY = 'akobot_remaining_today_v1';

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readStoredRemainingToday(userId: number): number | null {
  try {
    const raw = window.sessionStorage.getItem(REMAINING_QUOTA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      userId?: number;
      date?: string;
      count?: number;
    };
    if (
      parsed.userId === userId &&
      parsed.date === getLocalDateKey() &&
      typeof parsed.count === 'number'
    ) {
      return parsed.count;
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

function writeStoredRemainingToday(userId: number, count: number): void {
  try {
    window.sessionStorage.setItem(
      REMAINING_QUOTA_STORAGE_KEY,
      JSON.stringify({ userId, date: getLocalDateKey(), count })
    );
  } catch {
    // ignore storage write error
  }
}

function clearStoredRemainingToday(): void {
  try {
    window.sessionStorage.removeItem(REMAINING_QUOTA_STORAGE_KEY);
  } catch {
    // ignore storage remove error
  }
}

interface UseAuthSessionOptions {
  onSignedIn?: () => void;
  onSignedOut?: () => void;
  onSessionReset?: () => void;
}

export function useAuthSession({
  onSignedIn,
  onSignedOut,
  onSessionReset,
}: UseAuthSessionOptions = {}) {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);

  const isLogoutConfirmOpen = useWorkspaceUiStore((s) => s.isLogoutConfirmOpen);
  const setIsLogoutConfirmOpen = useWorkspaceUiStore(
    (s) => s.setIsLogoutConfirmOpen
  );
  const clearArtifactHistory = useWorkspaceUiStore(
    (s) => s.clearArtifactHistory
  );

  const hadSignedInUserRef = useRef(false);
  const callbacksRef = useRef({ onSignedIn, onSignedOut, onSessionReset });
  useEffect(() => {
    callbacksRef.current = { onSignedIn, onSignedOut, onSessionReset };
  }, [onSignedIn, onSignedOut, onSessionReset]);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuthState((fbUser) => {
      if (!fbUser) {
        if (!active) return;
        setCurrentUser(null);
        setRemainingToday(null);
        clearStoredRemainingToday();
        clearArtifactHistory();
        if (hadSignedInUserRef.current) {
          // 토큰 만료·타 탭 로그아웃·EMAIL_NOT_ALLOWED 등 비자발적 세션 종료 시에도 전체 상태 초기화
          hadSignedInUserRef.current = false;
          callbacksRef.current.onSessionReset?.();
          clearSessionQueryCache();
        } else {
          callbacksRef.current.onSignedOut?.();
        }
        setAuthLoading(false);
        return;
      }

      hadSignedInUserRef.current = true;
      setAuthLoading(true);
      setAuthError(null);
      void (async () => {
        try {
          const me = await fetchMe();
          if (!active) return;
          setCurrentUser(me);
          setRemainingToday(readStoredRemainingToday(me.id));
          callbacksRef.current.onSignedIn?.();
        } catch (err) {
          if (!active) return;
          if (err instanceof PortalApiError) {
            setAuthError(err.message);
            if (
              err.code === 'EMAIL_NOT_ALLOWED' ||
              err.code === 'UNAUTHORIZED'
            ) {
              void signOutFirebase();
            }
          } else {
            setAuthError('사용자 정보를 불러오지 못했어요. 다시 로그인해 주세요.');
          }
          setCurrentUser(null);
        } finally {
          if (active) setAuthLoading(false);
        }
      })();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [clearArtifactHistory]);

  useEffect(() => {
    if (!isLogoutConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLogoutConfirmOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLogoutConfirmOpen, setIsLogoutConfirmOpen]);

  const updateRemainingToday = useCallback((userId: number, count: number) => {
    setRemainingToday(count);
    writeStoredRemainingToday(userId, count);
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthLoading(false);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        return;
      }
      setAuthError(
        'Google 로그인에 실패했어요. 팝업 차단을 해제하고 다시 시도해 주세요.'
      );
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setIsLogoutConfirmOpen(false);
    setAuthError(null);
    setRemainingToday(null);
    clearStoredRemainingToday();
    hadSignedInUserRef.current = false;
    callbacksRef.current.onSessionReset?.();
    clearSessionQueryCache();
    await signOutFirebase();
  }, [setIsLogoutConfirmOpen]);

  return {
    currentUser,
    authLoading,
    authError,
    remainingToday,
    updateRemainingToday,
    handleSignIn,
    handleSignOut,
  };
}
