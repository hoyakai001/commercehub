import {
  collection, getDocs, addDoc, deleteDoc,
  doc, getDoc, query, orderBy, Timestamp,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { BACKUP_CONFIG } from '../config/env';
import { getServerNow } from '../lib/serverTime';

// ─── Constants ──────────────────────────────────────────────────────────────

export const BACKUP_COLLECTIONS = [
  'customers', 'products', 'sales', 'agents', 'subscriptions', 'reports',
] as const;

export type BackupCollection = typeof BACKUP_COLLECTIONS[number];

const BACKUP_STORE = '_backups';

// Firestore document size hard limit is 1 MB. Warn at 800 KB.
const SIZE_WARN_BYTES  = 800_000;
const SIZE_LIMIT_BYTES = 950_000;

// ─── Types ───────────────────────────────────────────────────────────────────

export interface BackupVersion {
  id:           string;
  label:        string;
  createdAt:    string;   // ISO string
  createdBy:    string;
  collections:  string[];
  totalRecords: number;
  sizeBytes:    number;
  trigger:      'manual' | 'auto';
}

export interface BackupResult {
  success: boolean;
  message: string;
  version?: BackupVersion;
}

// ─── Create ──────────────────────────────────────────────────────────────────

export const createBackupVersion = async (options: {
  label?:       string;
  collections?: BackupCollection[];
  trigger?:     'manual' | 'auto';
} = {}): Promise<BackupResult> => {
  const cols      = options.collections ?? [...BACKUP_COLLECTIONS];
  const trigger   = options.trigger ?? 'manual';
  const createdBy = auth.currentUser?.email ?? 'system';
  const label     = options.label?.trim() || `備份 ${getServerNow().toLocaleString('zh-TW')}`;

  try {
    const data: Record<string, unknown[]> = {};
    let totalRecords = 0;

    for (const colName of cols) {
      const snap = await getDocs(collection(db, colName));
      data[colName] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      totalRecords += snap.size;
    }

    const sizeBytes = new TextEncoder().encode(JSON.stringify(data)).length;

    if (sizeBytes > SIZE_LIMIT_BYTES) {
      return {
        success: false,
        message: `備份資料過大（${(sizeBytes / 1024).toFixed(0)} KB），超過 Firestore 單文件限制。請聯絡管理員升級儲存方案。`,
      };
    }

    if (sizeBytes > SIZE_WARN_BYTES) {
      console.warn(`[backupService] Backup size ${(sizeBytes / 1024).toFixed(0)} KB is approaching limit`);
    }

    const docRef = await addDoc(collection(db, BACKUP_STORE), {
      label,
      createdAt:    serverTimestamp(),
      createdBy,
      collections:  cols,
      totalRecords,
      sizeBytes,
      trigger,
      data,
    });

    const version: BackupVersion = {
      id: docRef.id,
      label,
      createdAt:    getServerNow().toISOString(),
      createdBy,
      collections:  cols,
      totalRecords,
      sizeBytes,
      trigger,
    };

    return { success: true, message: `備份建立成功：共 ${totalRecords} 筆資料`, version };
  } catch (error: any) {
    console.error('[backupService] createBackupVersion failed:', error);
    return { success: false, message: `備份失敗：${error.message}` };
  }
};

// ─── List ────────────────────────────────────────────────────────────────────

export const listBackupVersions = async (): Promise<BackupVersion[]> => {
  try {
    const q    = query(collection(db, BACKUP_STORE), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const raw = d.data();
      const ts  = raw.createdAt as Timestamp | null;
      return {
        id:           d.id,
        label:        raw.label        ?? '未命名備份',
        createdAt:    ts ? ts.toDate().toISOString() : getServerNow().toISOString(),
        createdBy:    raw.createdBy    ?? 'unknown',
        collections:  raw.collections  ?? [],
        totalRecords: raw.totalRecords ?? 0,
        sizeBytes:    raw.sizeBytes    ?? 0,
        trigger:      raw.trigger      ?? 'manual',
      } as BackupVersion;
    });
  } catch (error: any) {
    console.error('[backupService] listBackupVersions failed:', error);
    return [];
  }
};

// ─── Download ────────────────────────────────────────────────────────────────

export const downloadBackupVersion = async (versionId: string): Promise<BackupResult> => {
  try {
    const snap = await getDoc(doc(db, BACKUP_STORE, versionId));
    if (!snap.exists()) return { success: false, message: '找不到此備份版本' };

    const raw    = snap.data();
    const ts     = raw.createdAt as Timestamp | null;
    const dateStr = ts ? ts.toDate().toISOString().split('T')[0] : getServerNow().toISOString().split('T')[0];
    const filename = `backup_${dateStr}_${versionId.slice(0, 6)}.json`;

    const blob = new Blob([JSON.stringify(raw.data, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href     = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);

    return { success: true, message: `已下載：${raw.label}` };
  } catch (error: any) {
    console.error('[backupService] downloadBackupVersion failed:', error);
    return { success: false, message: `下載失敗：${error.message}` };
  }
};

// ─── Delete ──────────────────────────────────────────────────────────────────

export const deleteBackupVersion = async (versionId: string): Promise<BackupResult> => {
  try {
    await deleteDoc(doc(db, BACKUP_STORE, versionId));
    return { success: true, message: '備份版本已刪除' };
  } catch (error: any) {
    console.error('[backupService] deleteBackupVersion failed:', error);
    return { success: false, message: `刪除失敗：${error.message}` };
  }
};

// ─── Prune ───────────────────────────────────────────────────────────────────

export const pruneOldVersions = async (): Promise<{ deleted: number }> => {
  const versions = await listBackupVersions();
  const excess   = versions.slice(BACKUP_CONFIG.maxVersionsRetained);
  let deleted    = 0;
  for (const v of excess) {
    const res = await deleteBackupVersion(v.id);
    if (res.success) deleted++;
  }
  return { deleted };
};

// ─── Auto-backup gate ────────────────────────────────────────────────────────

/**
 * Auto-backup entry point. No-op unless VITE_BACKUP_AUTO_ENABLED=true.
 * Safe to call unconditionally — all automation is gated behind the ENV flag.
 */
export const triggerAutoBackupIfEnabled = async (): Promise<void> => {
  if (!BACKUP_CONFIG.autoBackupEnabled) return;
  console.log('[backupService] Auto-backup triggered');
  const result = await createBackupVersion({ trigger: 'auto' });
  if (result.success) {
    await pruneOldVersions();
  } else {
    console.warn('[backupService] Auto-backup failed:', result.message);
  }
};
