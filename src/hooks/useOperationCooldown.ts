import { useState, useCallback, useRef } from 'react';

/**
 * Prevents rapid repeated execution of an operation.
 * After startCooldown(), isOnCooldown stays true for `cooldownMs`.
 * While an operation is running (isRunning=true), the button is also disabled.
 */
export function useOperationCooldown(cooldownMs = 5000) {
  const [isOnCooldown, setIsOnCooldown]   = useState(false);
  const [isRunning,    setIsRunning]      = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startCooldown = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsOnCooldown(true);
    timerRef.current = setTimeout(() => setIsOnCooldown(false), cooldownMs);
  }, [cooldownMs]);

  const isBlocked = isRunning || isOnCooldown;

  return { isBlocked, isRunning, isOnCooldown, startCooldown, setIsRunning };
}
