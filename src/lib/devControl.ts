import { createContext, useContext, useState, useEffect, createElement, type ReactNode } from 'react';
import { DEV_CONTROL } from '../config/env';
import type { UserProfile } from '../types';

export type RoleMock = 'admin' | 'trial' | 'expired' | null;

export interface DevState {
  adminMode: boolean;
  roleMock: RoleMock;
}

interface DevContextValue {
  state: DevState;
  setAdminMode: (v: boolean) => void;
  setRoleMock: (v: RoleMock) => void;
}

const PROD_CTX: DevContextValue = {
  state: { adminMode: false, roleMock: null },
  setAdminMode: () => {},
  setRoleMock:  () => {},
};

const DevContext = createContext<DevContextValue>(PROD_CTX);

export function DevControlProvider({ children }: { children: ReactNode }) {
  // In DEV: default to admin mock so developer sees full UI immediately.
  // VITE env vars can override. In PROD this provider is a no-op.
  const defaultAdminMode = import.meta.env.PROD ? false : (DEV_CONTROL.DEV_ADMIN_MODE || true);
  const defaultRoleMock: RoleMock = import.meta.env.PROD ? null : (DEV_CONTROL.DEV_ROLE_MOCK ?? 'admin');

  const [state, setState] = useState<DevState>({
    adminMode: defaultAdminMode,
    roleMock:  defaultRoleMock,
  });

  const value: DevContextValue = {
    state,
    setAdminMode: (v) => setState(s => ({ ...s, adminMode: v })),
    setRoleMock:  (v) => setState(s => ({ ...s, roleMock: v })),
  };

  // Only log when adminMode or roleMock actually changes — not on every render
  useEffect(() => {
    if (import.meta.env.DEV) {
      console.log(
        '%c[DevControl] state changed',
        'background:#f59e0b;color:#000;font-weight:bold;padding:2px 6px;border-radius:4px',
        `| adminMode=${state.adminMode} | roleMock=${state.roleMock} | isAdminFinal=${isAdminFinal('staff', state)}`
      );
    }
  }, [state.adminMode, state.roleMock]);

  return createElement(DevContext.Provider, { value }, children);
}

/** Safe to call anywhere — returns no-op in production. */
export function useDevControl(): DevContextValue {
  const ctx = useContext(DevContext);
  // In production always return the locked-down no-op context
  if (import.meta.env.PROD) return PROD_CTX;
  return ctx;
}

// ─── Logic helpers ────────────────────────────────────────────────────────────

/**
 * Single source of truth for "is this user admin?".
 * In production: role === 'admin' only.
 * In dev: also true when adminMode or roleMock === 'admin'.
 */
export function isAdminFinal(role: string | undefined, devState: DevState): boolean {
  if (import.meta.env.PROD) return role === 'admin';
  return devState.adminMode || devState.roleMock === 'admin' || role === 'admin';
}

/**
 * Returns a shallow-cloned profile with dev overrides applied.
 * Never mutates Firestore — only overrides in-memory.
 * In production: always returns the real profile unchanged.
 */
export function applyDevMock(
  profile: UserProfile | null,
  devState: DevState,
): UserProfile | null {
  if (import.meta.env.PROD || !profile) return profile;

  const { adminMode, roleMock } = devState;

  if (adminMode || roleMock === 'admin') {
    return { ...profile, role: 'admin' };
  }
  if (roleMock === 'trial') {
    return { ...profile, role: 'staff', status: 'active', expireAt: undefined, isLifetime: false };
  }
  if (roleMock === 'expired') {
    return { ...profile, role: 'staff', status: 'expired' };
  }
  // null → real backend data
  return profile;
}
