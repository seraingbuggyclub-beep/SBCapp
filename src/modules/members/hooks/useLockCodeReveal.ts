'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getMemberClubLockCode } from '@/modules/payments/actions';

export const LOCK_CODE_REVEAL_SECONDS = 5;

export function useLockCodeReveal() {
  const [revealedCode, setRevealedCode] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimers = useCallback(() => {
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
    if (tickIntervalRef.current) {
      clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }, []);

  const hideCode = useCallback(() => {
    clearTimers();
    setIsVisible(false);
    setRevealedCode(null);
    setSecondsLeft(0);
    setErrorMsg(null);
  }, [clearTimers]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const toggleReveal = useCallback(async () => {
    if (isLoading) return;

    if (isVisible) {
      hideCode();
      return;
    }

    clearTimers();
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const res = await getMemberClubLockCode();
      const code = res.lockCode?.trim() || null;

      if (!code) {
        setErrorMsg(res.error || 'Non configuré');
        return;
      }

      setRevealedCode(code);
      setIsVisible(true);
      setSecondsLeft(LOCK_CODE_REVEAL_SECONDS);

      tickIntervalRef.current = setInterval(() => {
        setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
      }, 1000);

      hideTimeoutRef.current = setTimeout(() => {
        hideCode();
      }, LOCK_CODE_REVEAL_SECONDS * 1000);
    } catch {
      setErrorMsg('Impossible de charger le code');
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, isVisible, hideCode, clearTimers]);

  return {
    revealedCode,
    isVisible,
    isLoading,
    errorMsg,
    secondsLeft,
    toggleReveal,
    hideCode,
  };
}
