import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
  getDoc,
  onSnapshot,
  increment,
} from 'firebase/firestore';
import { db } from '../firebase';
import { handleFirestoreError } from '../lib/firestoreUtils';
import { OperationType } from '../types';
import { logService } from './logService';
import { COLLECTIONS } from '../config/collections';
import { SCHEMA } from '../config/schemaConfig';

/**
 * 統一資料層 (Firestore Service)
 */
export class FirestoreService {
  private col: string;
  private label: string;

  constructor(collectionName: string, label: string = '資料') {
    this.col = collectionName;
    this.label = label;
  }

  /**
   * 獲取所有資料 (排除已刪除)
   */
  async getCollection(includeDeleted: boolean = false) {
    return this.getAll(includeDeleted);
  }

  /**
   * 新增資料
   */
  async addData(data: any) {
    return this.save(data);
  }

  /**
   * 更新資料
   */
  async updateData(id: string, data: any) {
    return this.save(data, id);
  }

  /**
   * 刪除資料
   */
  async deleteData(id: string, hard: boolean = false) {
    if (hard) return this.delete(id);
    return this.softDelete(id);
  }

  /**
   * 獲取所有資料 (核心方法)
   */
  async getAll(includeDeleted: boolean = false) {
    try {
      let q = query(collection(db, this.col));
      
      // 注意：使用 != true 在 Firestore 中會排查所有非 true 的值 (包含欄位不存在的情況)
      // 為了穩定性，我們建立索引或確保預設值為 false
      if (!includeDeleted) {
        q = query(q, where(SCHEMA.common.deleted, '==', false));
      }
      
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.getAll`);
      handleFirestoreError(error, OperationType.LIST, this.col);
      return [];
    }
  }

  /**
   * 根據 ID 獲取資料
   */
  async getById(id: string) {
    try {
      const snap = await getDoc(doc(db, this.col, id));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.getById`);
      handleFirestoreError(error, OperationType.GET, `${this.col}/${id}`);
      return null;
    }
  }

  /**
   * 儲存資料 (新增或更新)
   */
  async save(data: any, id?: string) {
    try {
      if (id) {
        const snap = await getDoc(doc(db, this.col, id));
        const before = snap.exists() ? snap.data() : undefined;
        await updateDoc(doc(db, this.col, id), { ...data, updatedAt: serverTimestamp() });
        await logService.logAction({
          type: 'UPDATE',
          collection: this.col,
          targetId: id,
          detail: `更新${this.label}: ${data.name || id}`,
          before,
          after: data,
        });
        return id;
      } else {
        const payload = { ...data, deleted: false, createdAt: serverTimestamp() };
        const ref = await addDoc(collection(db, this.col), payload);
        await logService.logAction({
          type: 'CREATE',
          collection: this.col,
          targetId: ref.id,
          detail: `新增${this.label}: ${data.name || ref.id}`,
          after: data,
        });
        return ref.id;
      }
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.save`);
      handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, this.col);
      throw error;
    }
  }

  /**
   * 部分更新欄位
   */
  async updateFields(id: string, fields: any) {
    try {
      const snap = await getDoc(doc(db, this.col, id));
      const before = snap.exists() ? snap.data() : undefined;
      await updateDoc(doc(db, this.col, id), { ...fields, updatedAt: serverTimestamp() });
      await logService.logAction({
        type: 'UPDATE',
        collection: this.col,
        targetId: id,
        detail: `更新${this.label}欄位: ${id}`,
        before,
        after: fields,
      });
      return id;
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.updateFields`);
      handleFirestoreError(error, OperationType.UPDATE, `${this.col}/${id}`);
      throw error;
    }
  }

  /**
   * 硬刪除資料 (徹底移除)
   */
  async delete(id: string) {
    try {
      await deleteDoc(doc(db, this.col, id));
      
      await logService.logAction({
        type: 'DELETE',
        collection: this.col,
        targetId: id,
        detail: `永久刪除${this.label}: ${id}`
      });
      
      console.log("刪除成功:", id);
      return { success: true, message: '資料已永久刪除' };
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.delete`);
      handleFirestoreError(error, OperationType.DELETE, `${this.col}/${id}`);
      return { success: false, message: '永久刪除失敗' };
    }
  }

  /**
   * 軟刪除資料 (標記為已刪除)
   */
  async softDelete(id: string) {
    try {
      await updateDoc(doc(db, this.col, id), {
        deleted: true,
        deletedAt: serverTimestamp()
      });
      
      await logService.logAction({
        type: 'DELETE',
        collection: this.col,
        targetId: id,
        detail: `標記刪除${this.label}: ${id} (Soft Delete)`
      });
      
      console.log("軟刪除成功:", id);
      return { success: true, message: '資料已移至資源回收桶' };
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.softDelete`);
      handleFirestoreError(error, OperationType.UPDATE, `${this.col}/${id}`);
      return { success: false, message: '標記刪除失敗' };
    }
  }

  /**
   * 還原資料 (標記為未刪除)
   */
  async restore(id: string) {
    try {
      await updateDoc(doc(db, this.col, id), {
        deleted: false,
        deletedAt: null
      });
      
      await logService.logAction({
        type: 'RESTORE',
        collection: this.col,
        targetId: id,
        detail: `還原${this.label}: ${id}`
      });
      
      return { success: true, message: '資料已成功還原' };
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.restore`);
      handleFirestoreError(error, OperationType.UPDATE, `${this.col}/${id}`);
      return { success: false, message: '還原失敗' };
    }
  }

  /**
   * 批次刪除資料
   */
  async deleteMultiple(ids: string[]) {
    try {
      const batch = writeBatch(db);
      for (const id of ids) {
        batch.delete(doc(db, this.col, id));
      }
      await batch.commit();
      
      for (const id of ids) {
        await logService.logAction({
          type: 'DELETE',
          collection: this.col,
          targetId: id,
          detail: `批次永久刪除${this.label}: ${id}`
        });
      }
      
      return { success: true, count: ids.length };
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.deleteMultiple`);
      handleFirestoreError(error, OperationType.DELETE, this.col);
      return { success: false, count: 0 };
    }
  }

  /**
   * 檢查是否存在關聯資料 (計算數量)
   */
  async countByField(field: string, value: any, excludeDeleted: boolean = true) {
    try {
      let q = query(collection(db, this.col), where(field, '==', value));
      if (excludeDeleted) {
        q = query(q, where(SCHEMA.common.deleted, '==', false));
      }
      const snap = await getDocs(q);
      return snap.size;
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.countByField`);
      console.error(`Error counting ${this.col} by ${field}:`, error);
      return 0;
    }
  }

  /**
   * 取得所有文件（依欄位排序，不過濾 deleted — 適用 users 等無 deleted 欄位集合）
   */
  async getOrderedAll(orderField: string = 'createdAt'): Promise<any[]> {
    try {
      const q = query(collection(db, this.col), orderBy(orderField, 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (error: any) {
      await logService.logError(error.message, `${this.col}.getOrderedAll`);
      handleFirestoreError(error, OperationType.LIST, this.col);
      return [];
    }
  }

  /**
   * Firestore atomic increment on a numeric field
   */
  async incrementField(id: string, field: string, delta: number) {
    return this.updateFields(id, { [field]: increment(delta) });
  }

  /**
   * 即時監聽單一文件，當文件變更時自動呼叫 callback
   */
  subscribeById(id: string, callback: (data: any | null) => void): () => void {
    const ref = doc(db, this.col, id);
    return onSnapshot(ref, (snap) => {
      callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    }, (error) => {
      logService.logError(error.message, `${this.col}.subscribeById`);
      callback(null);
    });
  }

  /**
   * 即時監聽
   */
  subscribe(callback: (data: any[]) => void, options: { orderField?: string, includeDeleted?: boolean } = {}) {
    const { orderField = 'createdAt', includeDeleted = false } = options;
    
    let q = query(collection(db, this.col));
    
    if (orderField) {
      q = query(q, orderBy(orderField, 'desc'));
    }

    console.log(`[FirestoreService] Subscribing to ${this.col}, includeDeleted: ${includeDeleted}`);

    return onSnapshot(q, (snap) => {
      let data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      
      if (!includeDeleted) {
        data = data.filter((item: any) => item.deleted !== true);
      }
      
      callback(data);
    }, (error) => {
      logService.logError(error.message, `${this.col}.subscribe`);
      handleFirestoreError(error, OperationType.LIST, this.col);
    });
  }
}

export const productService     = new FirestoreService(COLLECTIONS.products,  '商品');
export const saleService        = new FirestoreService(COLLECTIONS.sales,     '訂單');

/** Semantic wrapper: decrement product stock by qty (atomic) */
export const decrementProductStock = (productId: string, qty: number) =>
  productService.incrementField(productId, SCHEMA.products.stock, -qty);
export const customerService    = new FirestoreService(COLLECTIONS.customers, '客戶');
export const agentService       = new FirestoreService(COLLECTIONS.agents,    '代理商');
export const backupService      = new FirestoreService(COLLECTIONS.backups,   '備份');
export const userLogService     = new FirestoreService(COLLECTIONS.logs,      '日誌');
export const errorLogService    = new FirestoreService(COLLECTIONS.errorLogs, '錯誤');
export const userProfileService = new FirestoreService(COLLECTIONS.users,     '用戶');
