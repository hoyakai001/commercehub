import { isAdminFinal, type DevState } from '../lib/devControl';
import type { AppUser } from '../lib/normalizeUser';

// Single source of truth for admin-only tab IDs — used by sidebar filter AND route guard
export const ADMIN_ONLY_TABS = new Set(['system', 'logs', 'admin', 'debug']);

export interface AccessState {
  isAdmin: boolean;
  roleLabel: string;
  /** Tab-level gate: false for admin-only tabs when role is staff */
  canAccessTab: (tab: string) => boolean;
  /**
   * Operation-level gate.
   * Admin: always true.
   * Staff: true only when the permission key is in user.permissions[].
   * Use assertPermission() in services for throws; use this for UI visibility.
   */
  canDo: (permission: string) => boolean;
}

/**
 * Single RBAC entry point — tab access AND operation-level permission checks.
 * Access is determined by role === 'admin' (full access) or
 * user.permissions[] (staff granular access).
 */
export function useAccess(
  user: AppUser | null,
  devState: DevState,
): AccessState {
  const isAdmin = isAdminFinal(user?.role, devState);

  const roleLabel: string = (() => {
    if (isAdmin) return '管理者';
    switch (user?.status) {
      case 'pending':   return '審核中';
      case 'expired':   return '已到期';
      case 'suspended': return '已暫停';
      default:          return '一般用戶';
    }
  })();

  const canAccessTab = (tab: string): boolean => {
    if (ADMIN_ONLY_TABS.has(tab)) return isAdmin;
    return true;
  };

  const canDo = (permission: string): boolean => {
    if (isAdmin) return true;
    return user?.permissions?.includes(permission) ?? false;
  };

  return { isAdmin, roleLabel, canAccessTab, canDo };
}
