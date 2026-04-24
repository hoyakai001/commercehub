import { 
  collection, 
  getDocs, 
  addDoc, 
  deleteDoc, 
  doc, 
  query, 
  where, 
  orderBy, 
  limit, 
  writeBatch, 
  serverTimestamp,
  Timestamp,
  getDoc
} from 'firebase/firestore';
import { db } from '../firebase';
import { subDays, startOfDay, endOfDay } from 'date-fns';
import { getServerNow } from '../lib/serverTime';
import { COLLECTIONS } from '../config/collections';

/**
 * 系統維運模組 (Maintenance System)
 */

interface MaintenanceResult {
  success: boolean;
  message: string;
  affectedCount: number;
  details?: any;
}

// --- 一、資料備份系統 ---

/**
 * 手動備份：匯出 JSON
 */
export const exportBackup = async (): Promise<MaintenanceResult> => {
  try {
    const collections: string[] = [...RESTORABLE_COLLECTIONS];
    const backupData: any = {};

    for (const colName of collections) {
      const snapshot = await getDocs(collection(db, colName));
      backupData[colName] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();

    return { success: true, message: '手動備份匯出成功', affectedCount: Object.values(backupData).flat().length };
  } catch (error: any) {
    console.error('Export Backup Error:', error);
    return { success: false, message: `備份失敗: ${error.message}`, affectedCount: 0 };
  }
};

/**
 * 自動備份：存入 Firestore
 */
export const runAutoBackup = async (): Promise<MaintenanceResult> => {
  try {
    const collections = [COLLECTIONS.products, COLLECTIONS.sales, COLLECTIONS.customers, COLLECTIONS.agents];
    const backupData: any = {};

    for (const colName of collections) {
      const snapshot = await getDocs(collection(db, colName));
      backupData[colName] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    const docRef = await addDoc(collection(db, COLLECTIONS.backups), {
      createdAt: serverTimestamp(),
      data: backupData,
      type: 'auto'
    });

    console.log('Auto Backup Created:', docRef.id);
    return { success: true, message: '自動備份已存入資料庫', affectedCount: 1 };
  } catch (error: any) {
    console.error('Auto Backup Error:', error);
    return { success: false, message: `自動備份失敗: ${error.message}`, affectedCount: 0 };
  }
};

/**
 * 備份保留策略：只留 7 天
 */
export const cleanOldBackups = async (): Promise<MaintenanceResult> => {
  try {
    const sevenDaysAgo = subDays(getServerNow(), 7);
    const q = query(collection(db, COLLECTIONS.backups), where('createdAt', '<', Timestamp.fromDate(sevenDaysAgo)));
    const snapshot = await getDocs(q);
    
    let count = 0;
    const batch = writeBatch(db);
    snapshot.forEach(doc => {
      batch.delete(doc.ref);
      count++;
    });
    
    await batch.commit();
    console.log(`Cleaned ${count} old backups.`);
    return { success: true, message: `已清理 ${count} 筆舊備份`, affectedCount: count };
  } catch (error: any) {
    console.error('Clean Old Backups Error:', error);
    return { success: false, message: `清理備份失敗: ${error.message}`, affectedCount: 0 };
  }
};

/**
 * 還原功能
 */
export const restoreBackup = async (backupId: string): Promise<MaintenanceResult> => {
  try {
    const backupDoc = await getDoc(doc(db, COLLECTIONS.backups, backupId));
    if (!backupDoc.exists()) throw new Error('備份不存在');

    const backupData = backupDoc.data().data;
    const collections = Object.keys(backupData);

    for (const colName of collections) {
      // 1. 清空現有資料 (分批刪除)
      const currentSnap = await getDocs(collection(db, colName));
      const deleteBatch = writeBatch(db);
      currentSnap.forEach(d => deleteBatch.delete(d.ref));
      await deleteBatch.commit();

      // 2. 寫回備份資料
      const items = backupData[colName];
      const writeBatchInstance = writeBatch(db);
      items.forEach((item: any) => {
        const { id, ...data } = item;
        writeBatchInstance.set(doc(db, colName, id), data);
      });
      await writeBatchInstance.commit();
    }

    return { success: true, message: '系統還原成功', affectedCount: collections.length };
  } catch (error: any) {
    console.error('Restore Error:', error);
    return { success: false, message: `還原失敗: ${error.message}`, affectedCount: 0 };
  }
};

// --- 二、數據清理系統 ---

/**
 * 舊訂單清理 (90天)
 */
export const cleanOldOrders = async (days = 90): Promise<MaintenanceResult> => {
  try {
    const cutoffDate = subDays(getServerNow(), days);
    const q = query(collection(db, COLLECTIONS.sales), where('saleDate', '<', cutoffDate.toISOString()));
    const snapshot = await getDocs(q);

    let count = 0;
    for (const saleDoc of snapshot.docs) {
      const data = saleDoc.data();
      // 封存
      await addDoc(collection(db, COLLECTIONS.archiveSales), { ...data, archivedAt: serverTimestamp() });
      // 刪除原件
      await deleteDoc(saleDoc.ref);
      count++;
    }

    console.log(`Archived ${count} old sales.`);
    return { success: true, message: `已封存 ${count} 筆舊銷售紀錄`, affectedCount: count };
  } catch (error: any) {
    console.error('Clean Old Orders Error:', error);
    return { success: false, message: `清理舊訂單失敗: ${error.message}`, affectedCount: 0 };
  }
};

/**
 * 無效商品清理
 */
export const cleanInactiveProducts = async (): Promise<MaintenanceResult> => {
  try {
    // 條件：庫存為 0
    const q = query(collection(db, COLLECTIONS.products), where('stock', '==', 0));
    const snapshot = await getDocs(q);

    let count = 0;
    const thirtyDaysAgo = subDays(getServerNow(), 30).toISOString();

    for (const productDoc of snapshot.docs) {
      // 檢查 30 天內是否有銷售紀錄
      const salesQ = query(
        collection(db, COLLECTIONS.sales),
        where('productId', '==', productDoc.id),
        where('saleDate', '>', thirtyDaysAgo),
        limit(1)
      );
      const salesSnap = await getDocs(salesQ);

      if (salesSnap.empty) {
        // 封存並刪除
        await addDoc(collection(db, COLLECTIONS.archiveProducts), { ...productDoc.data(), archivedAt: serverTimestamp() });
        await deleteDoc(productDoc.ref);
        count++;
      }
    }

    return { success: true, message: `已清理 ${count} 個無效商品`, affectedCount: count };
  } catch (error: any) {
    console.error('Clean Inactive Products Error:', error);
    return { success: false, message: `清理商品失敗: ${error.message}`, affectedCount: 0 };
  }
};

/**
 * 重複訂單清理
 */
export const cleanDuplicateOrders = async (): Promise<MaintenanceResult> => {
  try {
    const snapshot = await getDocs(collection(db, COLLECTIONS.sales));
    const seen = new Set();
    let count = 0;

    const batch = writeBatch(db);
    snapshot.forEach(doc => {
      const data = doc.data();
      // 唯一鍵：商品 + 時間 + 數量
      const key = `${data.productId}_${data.saleDate}_${data.quantity}`;
      if (seen.has(key)) {
        batch.delete(doc.ref);
        count++;
      } else {
        seen.add(key);
      }
    });

    await batch.commit();
    return { success: true, message: `已刪除 ${count} 筆重複紀錄`, affectedCount: count };
  } catch (error: any) {
    console.error('Clean Duplicate Orders Error:', error);
    return { success: false, message: `清理重複訂單失敗: ${error.message}`, affectedCount: 0 };
  }
};

/**
 * 系統日誌清理
 */
export const cleanLogs = async (days = 7): Promise<MaintenanceResult> => {
  try {
    const cutoff = subDays(getServerNow(), days);
    const q = query(collection(db, COLLECTIONS.logs), where('timestamp', '<', Timestamp.fromDate(cutoff)));
    const snapshot = await getDocs(q);

    let count = 0;
    const batch = writeBatch(db);
    snapshot.forEach(doc => {
      batch.delete(doc.ref);
      count++;
    });
    await batch.commit();
    return { success: true, message: `已清理 ${count} 筆舊日誌`, affectedCount: count };
  } catch (error: any) {
    console.error('Clean Logs Error:', error);
    return { success: false, message: `清理日誌失敗: ${error.message}`, affectedCount: 0 };
  }
};

// --- 三、JSON 還原系統 ---

const RESTORABLE_COLLECTIONS = [
  COLLECTIONS.customers,
  COLLECTIONS.products,
  COLLECTIONS.sales,
  COLLECTIONS.agents,
  COLLECTIONS.subscriptions,
  COLLECTIONS.reports,
] as const;

export interface RestoreValidationResult {
  valid: boolean;
  error?: string;
  summary?: { collection: string; count: number }[];
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function validateBackupJSON(raw: unknown): RestoreValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'JSON 格式無效：必須是物件' };
  }
  const data = raw as Record<string, unknown>;
  const keys = Object.keys(data);
  if (keys.length === 0) {
    return { valid: false, error: 'JSON 內容為空' };
  }
  const invalidKeys = keys.filter(k => !(RESTORABLE_COLLECTIONS as readonly string[]).includes(k));
  if (invalidKeys.length > 0) {
    return { valid: false, error: `包含不允許的集合：${invalidKeys.join(', ')}` };
  }
  const summary: { collection: string; count: number }[] = [];
  for (const key of keys) {
    if (!Array.isArray(data[key])) {
      return { valid: false, error: `集合「${key}」必須是陣列` };
    }
    const items = data[key] as unknown[];
    for (let i = 0; i < items.length; i++) {
      const item = items[i] as Record<string, unknown>;
      if (!item || typeof item.id !== 'string' || !item.id) {
        return { valid: false, error: `集合「${key}」第 ${i + 1} 筆資料缺少有效的 id 欄位` };
      }
    }
    summary.push({ collection: key, count: items.length });
  }
  return { valid: true, summary };
}

export const restoreFromJSON = async (
  raw: unknown,
  collectionsToRestore?: string[],
): Promise<MaintenanceResult> => {
  const validation = validateBackupJSON(raw);
  if (!validation.valid) {
    return { success: false, message: validation.error!, affectedCount: 0 };
  }
  const data = raw as Record<string, Array<{ id: string; [key: string]: unknown }>>;
  const allKeys = Object.keys(data);
  const keys = collectionsToRestore
    ? allKeys.filter(k => collectionsToRestore.includes(k))
    : allKeys;
  if (keys.length === 0) {
    return { success: false, message: '未選擇任何 collection', affectedCount: 0 };
  }
  let totalAffected = 0;
  try {
    for (const colName of keys) {
      const items = data[colName];
      // Delete existing docs in chunks of 400
      const currentSnap = await getDocs(collection(db, colName));
      for (const ch of chunkArray(currentSnap.docs, 400)) {
        const b = writeBatch(db);
        ch.forEach(d => b.delete(d.ref));
        await b.commit();
      }
      // Write backup docs in chunks of 400
      for (const ch of chunkArray(items, 400)) {
        const b = writeBatch(db);
        ch.forEach(({ id, ...itemData }) => b.set(doc(db, colName, id), itemData));
        await b.commit();
      }
      totalAffected += items.length;
    }
    return { success: true, message: `還原完成，共寫入 ${totalAffected} 筆資料`, affectedCount: totalAffected };
  } catch (error: any) {
    console.error('Restore from JSON Error:', error);
    return { success: false, message: `還原失敗：${error.message}`, affectedCount: totalAffected };
  }
};

// --- 四、排程系統 ---

/**
 * 執行全面維運
 */
export const runMaintenance = async (): Promise<MaintenanceResult> => {
  console.log('Starting System Maintenance...');
  const results = [];
  
  results.push(await runAutoBackup());
  results.push(await cleanOldBackups());
  results.push(await cleanOldOrders());
  results.push(await cleanInactiveProducts());
  results.push(await cleanDuplicateOrders());
  results.push(await cleanLogs());

  const totalAffected = results.reduce((sum, r) => sum + r.affectedCount, 0);
  const allSuccess = results.every(r => r.success);

  return {
    success: allSuccess,
    message: allSuccess ? '全面維運執行完成' : '維運執行部分失敗',
    affectedCount: totalAffected,
    details: results
  };
};
