import { useCallback, useEffect, useRef, useState } from "react";

const LAST_ACTIVITY_KEY = "mackinac:lastActivityAt";
const ACTIVITY_THROTTLE_MS = 1000;

const ACTIVITY_EVENTS = [
  "mousemove",
  "keydown",
  "click",
  "scroll",
  "touchstart",
] as const;

function parsePositiveMinutes(
  value: string | undefined,
  fallback: number
): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getConfig() {
  const timeoutMinutes = parsePositiveMinutes(
    import.meta.env.VITE_INACTIVITY_TIMEOUT_MINUTES,
    60
  );
  const warningMinutes = Math.min(
    parsePositiveMinutes(
      import.meta.env.VITE_INACTIVITY_WARNING_MINUTES,
      5
    ),
    timeoutMinutes - 1
  );

  return {
    timeoutMs: timeoutMinutes * 60 * 1000,
    warningMs: (timeoutMinutes - warningMinutes) * 60 * 1000,
    warningMinutes,
  };
}

function readLastActivityAt(): number {
  const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function writeLastActivityAt(timestamp: number) {
  localStorage.setItem(LAST_ACTIVITY_KEY, String(timestamp));
}

interface UseInactivityTimeoutOptions {
  enabled: boolean;
  onTimeout: () => void;
}

export function useInactivityTimeout({
  enabled,
  onTimeout,
}: UseInactivityTimeoutOptions) {
  const [showWarning, setShowWarning] = useState(false);
  const [minutesRemaining, setMinutesRemaining] = useState(0);

  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null
  );
  const lastThrottleRef = useRef(0);
  const onTimeoutRef = useRef(onTimeout);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  const clearTimers = useCallback(() => {
    if (warningTimerRef.current) {
      clearTimeout(warningTimerRef.current);
      warningTimerRef.current = null;
    }
    if (logoutTimerRef.current) {
      clearTimeout(logoutTimerRef.current);
      logoutTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const scheduleTimers = useCallback(() => {
    if (!enabled) return;

    clearTimers();
    setShowWarning(false);

    const { timeoutMs, warningMs, warningMinutes } = getConfig();
    const lastActivityAt = readLastActivityAt();
    const now = Date.now();
    const elapsed = now - lastActivityAt;
    const warningDelay = Math.max(warningMs - elapsed, 0);
    const logoutDelay = Math.max(timeoutMs - elapsed, 0);

    const updateCountdown = () => {
      const remaining = Math.max(
        Math.ceil((timeoutMs - (Date.now() - readLastActivityAt())) / 60000),
        1
      );
      setMinutesRemaining(remaining);
    };

    warningTimerRef.current = setTimeout(() => {
      setShowWarning(true);
      setMinutesRemaining(warningMinutes);
      updateCountdown();
      countdownIntervalRef.current = setInterval(updateCountdown, 30_000);
    }, warningDelay);

    logoutTimerRef.current = setTimeout(() => {
      clearTimers();
      setShowWarning(false);
      onTimeoutRef.current();
    }, logoutDelay);
  }, [clearTimers, enabled]);

  const resetActivity = useCallback(() => {
    writeLastActivityAt(Date.now());
    scheduleTimers();
  }, [scheduleTimers]);

  useEffect(() => {
    if (!enabled) {
      clearTimers();
      setShowWarning(false);
      return;
    }

    writeLastActivityAt(Date.now());
    scheduleTimers();

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastThrottleRef.current < ACTIVITY_THROTTLE_MS) return;
      lastThrottleRef.current = now;
      resetActivity();
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LAST_ACTIVITY_KEY) return;
      scheduleTimers();
    };

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, handleActivity, { passive: true });
    }
    window.addEventListener("storage", handleStorage);

    return () => {
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, handleActivity);
      }
      window.removeEventListener("storage", handleStorage);
      clearTimers();
    };
  }, [clearTimers, enabled, resetActivity, scheduleTimers]);

  const dismissWarning = useCallback(() => {
    resetActivity();
    setShowWarning(false);
  }, [resetActivity]);

  return {
    showWarning,
    minutesRemaining,
    dismissWarning,
  };
}
