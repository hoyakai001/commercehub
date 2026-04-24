import { collection, addDoc, serverTimestamp, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { getServerNow } from '../lib/serverTime';
import { AppLog, ErrorLog } from '../types';
import { COLLECTIONS } from '../config/collections';
import { SCHEMA } from '../config/schemaConfig';
import { fetchUserIP } from './networkService';

// Client-side rate limit: same type+collection+targetId within 300ms → skip duplicate
const _lastLog = new Map<string, number>();
const LOG_DEBOUNCE_MS = 300;

function isRateLimited(key: string): boolean {
  const now = getServerNow().getTime();
  const last = _lastLog.get(key) ?? 0;
  if (now - last < LOG_DEBOUNCE_MS) return true;
  _lastLog.set(key, now);
  return false;
}

/**
 * 操作日誌與錯誤日誌服務
 */
export const logService = {
  /**
   * 記錄操作行為
   */
  async logAction(log: Omit<AppLog, 'createdAt' | 'user'>) {
    const rateKey = `${log.type}:${log.collection}:${log.targetId}`;
    if (isRateLimited(rateKey)) return;
    try {
      const userEmail = auth.currentUser?.email || 'System';
      // Race IP fetch against an 800ms deadline — cached after first call so subsequent
      // writes are instant. Never blocks the primary operation.
      const ipAddress = await Promise.race([
        fetchUserIP(),
        new Promise<string>(resolve => setTimeout(() => resolve('Unknown IP'), 800)),
      ]);
      const docRef = await addDoc(collection(db, COLLECTIONS.logs), {
        ...log,
        user: userEmail,
        [SCHEMA.logs.ipAddress]: ipAddress,
        createdAt: serverTimestamp(),
      });
      console.log(`[logAction] ${log.type} on ${log.collection}: ${log.detail} (doc: ${docRef.id})`);
    } catch (error) {
      console.error('[logAction] FAILED to write log:', error);
    }
  },

  /**
   * 記錄系統錯誤
   */
  async logError(errorMessage: string, functionName: string, stack?: string) {
    try {
      const userEmail = auth.currentUser?.email || 'Anonymous';
      await addDoc(collection(db, COLLECTIONS.errorLogs), {
        errorMessage,
        functionName,
        stack,
        user: userEmail,
        createdAt: serverTimestamp()
      });
      console.error(`[Error Log] Error in ${functionName}: ${errorMessage}`);
    } catch (error) {
      console.error('Failed to write error log:', error);
    }
  },

  /**
   * 清理舊日誌
   */
  async cleanOldLogs(days: number) {
    const { getDocs, query, collection, where, writeBatch, Timestamp } = await import('firebase/firestore');
    const cutoff = getServerNow();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffTimestamp = Timestamp.fromDate(cutoff);

    const collections = [COLLECTIONS.logs, COLLECTIONS.errorLogs];
    let totalDeleted = 0;

    for (const colName of collections) {
      const q = query(collection(db, colName), where('createdAt', '<', cutoffTimestamp));
      const snap = await getDocs(q);
      
      if (snap.empty) continue;

      const batch = writeBatch(db);
      snap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
      totalDeleted += snap.size;
      console.log(`[cleanOldLogs] Deleted ${snap.size} docs from ${colName}`);
    }

    return totalDeleted;
  },

  subscribeLogs(callback: (logs: AppLog[]) => void, limitCount = 200): () => void {
    const q = query(
      collection(db, COLLECTIONS.logs),
      orderBy(SCHEMA.common.createdAt, 'desc'),
      limit(limitCount),
    );
    return onSnapshot(q, snap => {
      callback(snap.docs.map(d => {
        const data = d.data();
        return { id: d.id, ...data,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt),
        } as AppLog;
      }));
    });
  },

  subscribeErrorLogs(callback: (logs: ErrorLog[]) => void, limitCount = 100): () => void {
    const q = query(
      collection(db, COLLECTIONS.errorLogs),
      orderBy(SCHEMA.common.createdAt, 'desc'),
      limit(limitCount),
    );
    return onSnapshot(q, snap => {
      callback(snap.docs.map(d => {
        const data = d.data();
        return { id: d.id, ...data,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt),
        } as ErrorLog;
      }));
    });
  },
};
