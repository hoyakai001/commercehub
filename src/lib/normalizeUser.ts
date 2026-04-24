import type { UserProfile, AccountStatus } from '../types';

/**
 * App-internal user model. All fields are guaranteed non-undefined.
 * This is the only type that RBAC, subscription, and UI layers should depend on.
 * Firebase schema changes only require updating normalizeUser() below.
 */
export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'staff';
  status: AccountStatus;
  expireAt: string | null;    // ISO date; null = no expiry set
  isLifetime: boolean;         // true = permanent access, ignores expireAt
  permissions: string[];
  mfaEnabled: boolean;
}

/**
 * Converts a raw Firestore UserProfile into a guaranteed-clean AppUser.
 * All optional fields receive safe defaults here — never in business logic.
 * Handles legacy `expiryDate` field transparently.
 */
export function normalizeUser(raw: UserProfile): AppUser {
  return {
    uid:          raw.uid,
    email:        raw.email,
    displayName:  raw.name,
    role:         raw.role       ?? 'staff',
    status:       raw.status     ?? 'pending',
    expireAt:     raw.expireAt   ?? (raw as any).expiryDate ?? null,
    isLifetime:   raw.isLifetime ?? false,
    permissions:  raw.permissions ?? [],
    mfaEnabled:   raw.mfaEnabled  ?? false,
  };
}
