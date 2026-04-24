import { useState, useEffect, useMemo } from 'react';
import type { AppUser } from '../lib/normalizeUser';
import { getServerNow } from '../lib/serverTime';
import { resolveAuthState } from '../lib/authorizationRule';

// Re-export types so existing imports don't need to change
export type { AuthState as SubscriptionState, Feature, LockReason } from '../lib/authorizationRule';

/**
 * Thin React wrapper around resolveAuthState().
 * Provides a 1-second server-time tick; all expiry logic lives in authorizationRule.ts.
 */
export function useSubscription(user: AppUser | null) {
  const [serverNow, setServerNow] = useState<Date>(getServerNow);

  useEffect(() => {
    const id = setInterval(() => setServerNow(getServerNow()), 1000);
    return () => clearInterval(id);
  }, []);

  return useMemo(
    () => resolveAuthState(user, serverNow),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.uid, user?.role, user?.status, user?.expireAt, user?.isLifetime, serverNow],
  );
}
