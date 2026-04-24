/**
 * User Management Service — admin-only operations on user accounts.
 *
 * Every method writes to Firestore AND emits a specific, human-readable log entry.
 * AdminPanel must call these methods instead of accessing userProfileService directly.
 */

import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { logService } from './logService';
import { COLLECTIONS } from '../config/collections';
import { SCHEMA } from '../config/schemaConfig';
import type { UserProfile } from '../types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function adminEmail(): string {
  return auth.currentUser?.email ?? 'system';
}

function adminUid(): string {
  return auth.currentUser?.uid ?? 'system';
}

async function writeAndLog(
  uid: string,
  payload: Record<string, any>,
  detail: string,
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.users, uid), {
    ...payload,
    [SCHEMA.common.updatedAt]: serverTimestamp(),
  });
  await logService.logAction({
    type: 'UPDATE',
    collection: COLLECTIONS.users,
    targetId: uid,
    detail,
  });
}

// ─── Service ─────────────────────────────────────────────────────────────────

export const userManagementService = {
  /**
   * Approve a pending account — sets status to active and stamps approvedAt / approvedBy.
   */
  async approveUser(uid: string, name: string): Promise<void> {
    await writeAndLog(uid, {
      [SCHEMA.users.status]:     'active',
      [SCHEMA.users.approvedAt]: serverTimestamp(),
      [SCHEMA.users.approvedBy]: adminUid(),
    }, `核准帳號：${name}（by ${adminEmail()}）`);
  },

  /**
   * Suspend an active account.
   */
  async suspendUser(uid: string, name: string): Promise<void> {
    await writeAndLog(uid, {
      [SCHEMA.users.status]: 'suspended',
    }, `暫停帳號：${name}（by ${adminEmail()}）`);
  },

  /**
   * Force the user to re-enroll TOTP 2FA on next login.
   */
  async resetUserMFA(uid: string, name: string): Promise<void> {
    await writeAndLog(uid, {
      [SCHEMA.users.mfaResetRequired]: true,
      [SCHEMA.users.mfaEnabled]:       false,
    }, `強制重設 2FA：${name}（by ${adminEmail()}）`);
  },

  /**
   * Bulk-update editable user fields.
   * Computes a human-readable diff for the log entry.
   * Only writes fields that actually changed vs. the original profile.
   */
  async updateUserFields(
    uid: string,
    original: UserProfile,
    updates: Partial<UserProfile>,
  ): Promise<void> {
    const payload: Record<string, any> = {};
    const changes: string[] = [];

    if (updates.status !== undefined && updates.status !== original.status) {
      payload[SCHEMA.users.status] = updates.status;
      changes.push(`狀態 ${original.status} → ${updates.status}`);
    }

    if (updates.role !== undefined && updates.role !== original.role) {
      payload[SCHEMA.users.role] = updates.role;
      changes.push(`角色 ${original.role} → ${updates.role}`);
    }

    if (updates.isLifetime !== undefined && updates.isLifetime !== (original.isLifetime ?? false)) {
      payload[SCHEMA.users.isLifetime] = updates.isLifetime;
      changes.push(updates.isLifetime ? '設為永久授權' : '取消永久授權');
    }

    // Always sync expireAt when isLifetime is being toggled off or expireAt explicitly set
    const newExpire = updates.isLifetime ? null : (updates.expireAt || null);
    if (newExpire !== (original.expireAt ?? null)) {
      payload[SCHEMA.users.expireAt] = newExpire;
      changes.push(newExpire ? `授權至 ${newExpire}` : '清除授權效期');
    }

    if (updates.permissions !== undefined) {
      payload[SCHEMA.users.permissions] = updates.permissions;
      changes.push(`權限（${updates.permissions.length} 項）`);
    }

    if (Object.keys(payload).length === 0) return; // nothing changed

    await writeAndLog(
      uid,
      payload,
      `管理員編輯 ${original.name}：${changes.join('、')}（by ${adminEmail()}）`,
    );
  },
};
