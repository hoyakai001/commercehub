/**
 * Global access gate — single entry point for all interception decisions.
 *
 * Rules (evaluated in priority order):
 *   1. loading        → wait, render nothing
 *   2. unauthenticated → show login screen
 *   3. subscription locked (pending / expired / suspended) → show block screen
 *   4. open           → render main app
 *
 * No component should duplicate this logic. All routing/rendering decisions
 * must read gate.stage, not re-check subscription or user state independently.
 */

import type { User } from 'firebase/auth';
import type { AuthState, LockReason } from '../lib/authorizationRule';

// ─── Types ───────────────────────────────────────────────────────────────────

export type GateStage = 'loading' | 'unauthenticated' | 'locked' | 'open';

export type GateState =
  | { stage: 'loading' }
  | { stage: 'unauthenticated' }
  | { stage: 'locked'; reason: LockReason }
  | { stage: 'open' };

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useGate(
  loading: boolean,
  user: User | null,
  subscription: AuthState,
): GateState {
  if (loading)  return { stage: 'loading' };
  if (!user)    return { stage: 'unauthenticated' };
  if (subscription.isLocked) return { stage: 'locked', reason: subscription.lockReason! };
  return { stage: 'open' };
}
