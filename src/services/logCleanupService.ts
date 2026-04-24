import { collection, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { LOG_CLEANUP_CONFIG } from '../config/logCleanupConfig';
import { logService } from './logService';

export type CleanupPhase = 'idle' | 'confirming' | 'deleting' | 'success' | 'error';

export interface CleanupDetail {
  collection: string;
  deleted:    number;
}

export interface CleanupResult {
  success: boolean;
  deleted: number;
  message: string;
  details: CleanupDetail[];
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function batchDeleteCollection(colName: string, batchSize: number): Promise<number> {
  const snap = await getDocs(collection(db, colName));
  if (snap.empty) return 0;
  for (const chunk of chunkArray(snap.docs, batchSize)) {
    const batch = writeBatch(db);
    chunk.forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
  return snap.size;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function getCollectionCount(colName: string): Promise<number> {
  const snap = await getDocs(collection(db, colName));
  return snap.size;
}

/**
 * Runs batch cleanup for each selected collection.
 *
 * @param selectedCollections - collection names chosen by the user
 * @param _preBackupHook      - reserved for future backup-before-cleanup integration;
 *                              only called when LOG_CLEANUP_CONFIG._futureHooks.preBackupEnabled === true
 */
export async function runLogCleanup(
  selectedCollections: string[],
  _preBackupHook?: () => Promise<void>,
): Promise<CleanupResult> {
  const { allowedCollections, batchSize, _futureHooks } = LOG_CLEANUP_CONFIG;

  const allowedSet = new Set(
    allowedCollections.filter(c => c.enabled).map(c => c.collection),
  );
  const targets = selectedCollections.filter(c => allowedSet.has(c));

  if (targets.length === 0) {
    return { success: false, deleted: 0, message: '未選擇任何允許清理的集合', details: [] };
  }

  if (_futureHooks.preBackupEnabled && _preBackupHook) {
    await _preBackupHook();
  }

  const details: CleanupDetail[] = [];
  let totalDeleted = 0;

  try {
    for (const colName of targets) {
      const deleted = await batchDeleteCollection(colName, batchSize);
      details.push({ collection: colName, deleted });
      totalDeleted += deleted;
    }

    // 清理行為本身寫一筆 log（不論是否清理了 logs 集合）
    await logService.logAction({
      type: 'DELETE',
      collection: 'logs',
      targetId: 'cleanup',
      detail: `日誌清理：${targets.join(', ')}，共刪除 ${totalDeleted} 筆`,
    }).catch(() => { /* log 寫入失敗不中斷回傳 */ });

    return {
      success: true,
      deleted: totalDeleted,
      message: `清理完成，共刪除 ${totalDeleted} 筆日誌`,
      details,
    };
  } catch (err: any) {
    return {
      success: false,
      deleted: totalDeleted,
      message: `清理失敗：${err.message}`,
      details,
    };
  }
}
