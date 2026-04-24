/**
 * Pure authorization rule engine — no React, no side effects.
 *
 * Single source of truth for all expiry / lock / lifetime decisions.
 * Every part of the app that needs to know "is this user allowed?"
 * must go through resolveAuthState(), never recompute inline.
 */

import { differenceInSeconds, parseISO } from 'date-fns';
import type { AppUser } from './normalizeUser';
import { SUBSCRIPTION_UI } from '../config/env';

// ─── Public types ────────────────────────────────────────────────────────────

export type LockReason = 'pending' | 'expired' | 'suspended';

export type Feature =
  | 'dashboard'
  | 'sales'
  | 'products'
  | 'customers'
  | 'reports'
  | 'export'
  | 'agents'
  | 'advanced_reports'
  | 'bulk_ops'
  | 'system'
  | 'logs'
  | 'admin'
  | 'debug';

export interface AuthState {
  // Identity
  isAdmin: boolean;
  isLifetime: boolean;

  // Expiry
  expireAt: Date | null;
  isExpired: boolean;
  isExpiringSoon: boolean;

  // Countdown (all pre-computed; never recalculate in UI)
  daysLeft: number;
  hoursLeft: number;
  minutesLeft: number;
  secondsLeft: number;
  totalSecondsLeft: number;

  // Gate
  isLocked: boolean;
  lockReason: LockReason | null;

  // Feature access
  canUseFeature: (feature: Feature) => boolean;
}

// ─── Private helpers ─────────────────────────────────────────────────────────

const ALLOW_ALL: (f: Feature) => boolean = () => true;
const DENY_ALL:  (f: Feature) => boolean = () => false;

const WARN_THRESHOLD_S = SUBSCRIPTION_UI.warningThresholdMs / 1000;

const ADMIN_STATE: AuthState = {
  isAdmin:        true,
  isLifetime:     true,
  expireAt:       null,
  isExpired:      false,
  isExpiringSoon: false,
  daysLeft:       9999,
  hoursLeft:      0,
  minutesLeft:    0,
  secondsLeft:    0,
  totalSecondsLeft: Infinity,
  isLocked:       false,
  lockReason:     null,
  canUseFeature:  ALLOW_ALL,
};

function makeLocked(reason: LockReason, expireAt: Date | null = null): AuthState {
  return {
    isAdmin:        false,
    isLifetime:     false,
    expireAt,
    isExpired:      reason === 'expired',
    isExpiringSoon: false,
    daysLeft:       0,
    hoursLeft:      0,
    minutesLeft:    0,
    secondsLeft:    0,
    totalSecondsLeft: 0,
    isLocked:       true,
    lockReason:     reason,
    canUseFeature:  DENY_ALL,
  };
}

function makeActiveUnlimited(isLifetime: boolean): AuthState {
  return {
    isAdmin:        false,
    isLifetime,
    expireAt:       null,
    isExpired:      false,
    isExpiringSoon: false,
    daysLeft:       9999,
    hoursLeft:      0,
    minutesLeft:    0,
    secondsLeft:    0,
    totalSecondsLeft: Infinity,
    isLocked:       false,
    lockReason:     null,
    canUseFeature:  ALLOW_ALL,
  };
}

// ─── Countdown formatter ─────────────────────────────────────────────────────

/**
 * Returns a human-readable countdown string for sidebar / status display.
 * All format decisions live here — UI components must not branch on daysLeft/hoursLeft.
 *
 * Returns '' for admin, lifetime, locked, or no-expiry states.
 */
export function formatCountdown(state: AuthState): string {
  if (state.totalSecondsLeft === Infinity || state.totalSecondsLeft === 0) return '';
  if (state.isLocked) return '';

  const { totalSecondsLeft, daysLeft, hoursLeft, minutesLeft, secondsLeft } = state;
  const { dayThresholdSec, hourThresholdSec } = SUBSCRIPTION_UI.countdownTiers;

  if (totalSecondsLeft > dayThresholdSec) return `${daysLeft} 天 ${hoursLeft} 時`;
  if (totalSecondsLeft > hourThresholdSec) return `${hoursLeft} 時 ${minutesLeft} 分`;
  return `${minutesLeft} 分 ${secondsLeft} 秒`;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Resolve the full authorization state for a user at a given point in time.
 *
 * @param user  - Normalized AppUser (or null when not logged in)
 * @param now   - Current time from getServerNow() — callers must supply this
 */
export function resolveAuthState(user: AppUser | null, now: Date): AuthState {
  if (!user)                return ADMIN_STATE;
  if (user.role === 'admin') return ADMIN_STATE;

  const { status, expireAt: expireStr, isLifetime } = user;

  // Status-based locks take priority over time
  if (status === 'pending')   return makeLocked('pending');
  if (status === 'suspended') return makeLocked('suspended');
  if (status === 'expired')   return makeLocked('expired');

  // Permanent access — never check time
  if (isLifetime) return makeActiveUnlimited(true);

  // No expiry configured → treat as active indefinitely
  if (!expireStr) return makeActiveUnlimited(false);

  // Time-based check against caller-supplied server time
  let expireAt: Date;
  try {
    expireAt = parseISO(expireStr);
  } catch {
    return makeLocked('expired');
  }

  const totalSeconds = Math.max(0, differenceInSeconds(expireAt, now));
  if (totalSeconds === 0) return makeLocked('expired', expireAt);

  const daysLeft    = Math.floor(totalSeconds / 86400);
  const hoursLeft   = Math.floor((totalSeconds % 86400) / 3600);
  const minutesLeft = Math.floor((totalSeconds % 3600) / 60);
  const secondsLeft = totalSeconds % 60;

  return {
    isAdmin:          false,
    isLifetime:       false,
    expireAt,
    isExpired:        false,
    isExpiringSoon:   totalSeconds <= WARN_THRESHOLD_S,
    daysLeft,
    hoursLeft,
    minutesLeft,
    secondsLeft,
    totalSecondsLeft: totalSeconds,
    isLocked:         false,
    lockReason:       null,
    canUseFeature:    ALLOW_ALL,
  };
}
