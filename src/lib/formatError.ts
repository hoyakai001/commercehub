import { RBAC_MESSAGES } from '../config/env';

/**
 * Returns the error message appropriate for the viewer's role.
 * - Admin:  error code + original message + Firebase hint
 * - Staff:  friendly mapped message or generic fallback
 *
 * Services must still write all errors to error_logs regardless of what this returns.
 */
export function formatAuthError(error: any, isAdmin: boolean): string {
  if (isAdmin && error?.code) {
    const parts = [`錯誤代碼：${error.code}`];
    if (error.message) parts.push(error.message);
    parts.push(RBAC_MESSAGES.authHintAdmin);
    return parts.join('\n');
  }
  return error?.message || RBAC_MESSAGES.authFallbackStaff;
}

/**
 * Returns the permission-denied message for the viewer's role.
 * Call this whenever an RBAC check fails in the UI layer.
 * The service layer should throw PermissionDeniedError instead (see rbacGuard.ts).
 */
export function formatRbacError(isAdmin: boolean): string {
  return isAdmin ? RBAC_MESSAGES.deniedAdmin : RBAC_MESSAGES.deniedStaff;
}
