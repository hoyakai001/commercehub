/**
 * Service-layer RBAC guard.
 *
 * Services call assertPermission() before executing any write operation.
 * This ensures the check lives in the service layer, not only in UI buttons.
 *
 * Usage in a service:
 *   assertPermission('sales.delete', access);   // throws if denied
 *   await saleService.delete(id);
 *
 * The thrown PermissionDeniedError carries isAdmin so the catch site can
 * format the message correctly via formatRbacError(err.isAdmin).
 */

import { RBAC_MESSAGES } from '../config/env';
import type { AccessState } from '../hooks/useAccess';

// ─── Error type ───────────────────────────────────────────────────────────────

export class PermissionDeniedError extends Error {
  readonly permission: string;
  readonly isAdmin: boolean;

  constructor(permission: string, isAdmin: boolean) {
    super(isAdmin ? RBAC_MESSAGES.deniedAdmin : RBAC_MESSAGES.deniedStaff);
    this.name = 'PermissionDeniedError';
    this.permission = permission;
    this.isAdmin = isAdmin;
  }
}

// ─── Guard ────────────────────────────────────────────────────────────────────

/**
 * Throws PermissionDeniedError if the current access state does not allow
 * the given permission key.  Call at the top of any service write method.
 */
export function assertPermission(permission: string, access: AccessState): void {
  if (!access.canDo(permission)) {
    throw new PermissionDeniedError(permission, access.isAdmin);
  }
}

/**
 * Returns true if the error is a PermissionDeniedError.
 * Useful in catch blocks to distinguish permission failures from other errors.
 */
export function isPermissionDenied(err: unknown): err is PermissionDeniedError {
  return err instanceof PermissionDeniedError;
}
