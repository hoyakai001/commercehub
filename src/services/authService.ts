import {
  signOut,
  signInWithPopup,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { UserProfile } from '../types';
import { logService } from './logService';
import { mapAuthError, ENV, AUTH_CONFIG } from '../config/env';
import { PERMISSIONS } from '../config/systemConfig';
import { COLLECTIONS } from '../config/collections';
import { SCHEMA } from '../config/schemaConfig';

const googleProvider = new GoogleAuthProvider();

// Reads ?adminKey=... from the current URL — never stored, never logged
function getBootstrapKey(): string {
  return new URLSearchParams(window.location.search).get('adminKey') ?? '';
}

function isAdminBootstrap(): boolean {
  const secret = ENV.adminBootstrapSecret;
  return secret.length > 0 && getBootstrapKey() === secret;
}

export const authService = {
  async loginWithGoogle() {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await this.syncUserProfile(result.user);
      await logService.logAction({
        type: 'UPDATE',
        collection: 'users',
        targetId: result.user.uid,
        detail: `Google 登入: ${result.user.email}`
      });
      return result.user;
    } catch (error: any) {
      await logService.logError(error.message, 'loginWithGoogle');
      throw new Error(mapAuthError(error.code));
    }
  },

  async registerWithEmail(email: string, pass: string, name: string) {
    try {
      const result = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(result.user, { displayName: name });
      await this.syncUserProfile(result.user);
      await logService.logAction({
        type: 'CREATE',
        collection: 'users',
        targetId: result.user.uid,
        detail: `Email 註冊: ${email} (${name})`
      });
      return result.user;
    } catch (error: any) {
      await logService.logError(error.message, 'registerWithEmail');
      throw new Error(mapAuthError(error.code));
    }
  },

  async loginWithEmail(email: string, pass: string) {
    try {
      const result = await signInWithEmailAndPassword(auth, email, pass);
      await logService.logAction({
        type: 'UPDATE',
        collection: 'users',
        targetId: result.user.uid,
        detail: `Email 登入: ${email}`
      });
      return result.user;
    } catch (error: any) {
      await logService.logError(error.message, 'loginWithEmail');
      throw new Error(mapAuthError(error.code));
    }
  },

  async resetPassword(email: string) {
    try {
      await sendPasswordResetEmail(auth, email);
      await logService.logAction({
        type: 'UPDATE',
        collection: 'users',
        targetId: 'auth',
        detail: `發送重設密碼信件至: ${email}`
      });
    } catch (error: any) {
      await logService.logError(error.message, 'resetPassword');
      throw new Error(mapAuthError(error.code));
    }
  },

  async logout() {
    try {
      const email = auth.currentUser?.email;
      await signOut(auth);
      await logService.logAction({
        type: 'UPDATE',
        collection: 'users',
        targetId: 'auth',
        detail: `用戶登出: ${email}`
      });
    } catch (error: any) {
      await logService.logError(error.message, 'logout');
      throw new Error(mapAuthError(error.code));
    }
  },

  async syncUserProfile(user: any) {
    try {
      const userRef = doc(db, COLLECTIONS.users, user.uid);
      const snap = await getDoc(userRef);

      if (!snap.exists()) {
        // ── First ever login: create profile ──────────────────────────────────
        // Bootstrap URL param (?adminKey=...) grants admin immediately.
        // All other new accounts start as pending — admin approval required.
        const bootstrap = isAdminBootstrap();
        const profile: UserProfile = {
          [SCHEMA.users.uid]:         user.uid,
          [SCHEMA.users.email]:       user.email,
          [SCHEMA.users.name]:        user.displayName || AUTH_CONFIG.fallbackDisplayName,
          [SCHEMA.users.role]:        bootstrap ? 'admin' : AUTH_CONFIG.newUserRole,
          [SCHEMA.users.status]:      bootstrap ? 'active' : AUTH_CONFIG.newUserStatus,
          [SCHEMA.users.isLifetime]:  bootstrap,
          [SCHEMA.users.permissions]: bootstrap ? PERMISSIONS.map(p => p.key) : [],
          [SCHEMA.common.createdAt]:  serverTimestamp(),
        } as unknown as UserProfile;
        await setDoc(userRef, profile);
      } else {
        // ── Re-login (Email or Google): refresh identity fields only ──────────
        // Never overwrite status, role, permissions, expireAt, or isLifetime.
        // This guarantees that an admin-approved account never reverts to pending.
        const existing = snap.data() as UserProfile;
        await setDoc(userRef, {
          [SCHEMA.users.email]:      user.email ?? existing.email,
          [SCHEMA.users.name]:       user.displayName || existing.name,
          [SCHEMA.common.updatedAt]: serverTimestamp(),
        }, { merge: true });
      }
    } catch (error: any) {
      await logService.logError(error.message, 'syncUserProfile');
    }
  },

  getCurrentUserId(): string | null {
    return auth.currentUser?.uid ?? null;
  },

  /** Semantic alias — sends a Firebase password-reset email to any address (admin use) */
  sendResetPasswordEmail(email: string) {
    return this.resetPassword(email);
  },

  /** Updates the current user's own password; throws with .code preserved for UI detection */
  async updateCurrentUserPassword(newPassword: string) {
    try {
      const user = auth.currentUser!;
      await updatePassword(user, newPassword);
      await logService.logAction({
        type: 'UPDATE',
        collection: 'users',
        targetId: user.uid,
        detail: '用戶自行修改密碼',
      });
    } catch (error: any) {
      await logService.logError(error.message, 'updateCurrentUserPassword');
      const err = new Error(mapAuthError(error.code)) as any;
      err.code = error.code; // preserve original code for UI branching
      throw err;
    }
  },

  /** Returns true if the current session was authenticated via Google */
  checkIsGoogleLogin(): boolean {
    return auth.currentUser?.providerData.some(p => p.providerId === 'google.com') ?? false;
  },

  async getUserRole(uid: string): Promise<'admin' | 'staff'> {
    try {
      const snap = await getDoc(doc(db, COLLECTIONS.users, uid));
      return snap.exists() ? (snap.data() as UserProfile)[SCHEMA.users.role] as 'admin' | 'staff' : AUTH_CONFIG.newUserRole;
    } catch {
      return AUTH_CONFIG.newUserRole;
    }
  }
};
