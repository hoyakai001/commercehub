import {
  productService,
  saleService,
  customerService,
  agentService
} from './firestoreService';
import { deleteConfig } from '../config/deleteConfig';
import { logService } from './logService';
import { assertPermission, isPermissionDenied } from '../lib/rbacGuard';
import type { AccessState } from '../hooks/useAccess';

export interface DeletionResult {
  success: boolean;
  message: string;
  type: "soft" | "force" | "blocked" | "restore";
  canForce: boolean;
  details?: string[];
}

/**
 * 核心刪除系統 (Logic Layer)
 * 遵循 Config-driven 模式，處理關聯與軟/硬刪除邏輯
 */
export const deletionService = {
  /**
   * 獲取對應的 Service
   */
  getService(type: string) {
    switch (type) {
      case 'product': return productService;
      case 'sale': return saleService;
      case 'customer': return customerService;
      case 'agent': return agentService;
      default: throw new Error(`Unknown type: ${type}`);
    }
  },

  /**
   * 檢查關聯資料
   */
  async checkRelations(type: string, id: string) {
    const config = deleteConfig.collections[type];
    if (!config) return { hasRelation: false, total: 0, details: [] };

    const details: string[] = [];
    let total = 0;

    for (const rel of config.related) {
      // 根據 rel.collection 找到對應 service 並計算
      const serviceName = rel.collection; 
      // 直接使用 collection 名稱來找 service 可能不準，我們從 config 映射
      // 但為了簡單起見，我們假設 service 變數名與 collection 名稱一致 (除了末尾的 s)
      const serviceKey = Object.keys(deleteConfig.collections).find(
        k => deleteConfig.collections[k].collectionName === rel.collection
      );
      
      if (serviceKey) {
        const service = this.getService(serviceKey);
        const count = await service.countByField(rel.field, id);
        if (count > 0) {
          total += count;
          details.push(`${rel.label}: ${count} 筆`);
        }
      }
    }

    return {
      hasRelation: total > 0,
      total,
      details
    };
  },

  /**
   * 執行刪除
   * Pass `access` to enforce service-layer permission check (recommended).
   * Without it the guard is skipped — rely on UI-layer canDo() as a fallback only.
   */
  async deleteItem(type: string, id: string, options: { force?: boolean; access?: AccessState } = {}): Promise<DeletionResult> {
    const { force = false, access } = options;

    const config = deleteConfig.collections[type];
    if (access && config) {
      try {
        assertPermission(config.deletePermission, access);
      } catch (err) {
        if (isPermissionDenied(err)) {
          return { success: false, message: err.message, type: 'blocked', canForce: false };
        }
        throw err;
      }
    }

    console.log(`[deletionService] 開始刪除 ID: ${id}, 類型: ${type}, 模式: ${force ? '強制' : '標準'}`);
    const service = this.getService(type);

    try {
      // 1. 檢查關聯
      console.log('[deletionService] 執行關聯檢查...');
      const relation = await this.checkRelations(type, id);
      console.log(`[deletionService] 關聯檢查結果:`, relation);

      // 2. 處理封鎖邏輯
      if (relation.hasRelation && !force) {
        console.warn(`[deletionService] 刪除被封鎖: 存在關聯數據且未標記強制刪除`);
        return {
          success: false,
          message: `無法刪除：此項目已被引用 (${relation.details.join(', ')})`,
          type: "blocked",
          canForce: true,
          details: relation.details
        };
      }

      console.log(`[deletionService] 準備執行刪除操作...`);
      // 3. 執行軟刪除或硬刪除
      if (force) {
        console.log(`[deletionService] 執行硬刪除 (Force Delete)...`);
        const res = await service.delete(id);
        return {
          success: res.success,
          message: res.success ? `[強制] ${config.label} 已永久刪除` : res.message,
          type: "force",
          canForce: false
        };
      } else if (deleteConfig.softDelete) {
        console.log(`[deletionService] 執行軟刪除 (Soft Delete)...`);
        const res = await service.softDelete(id);
        return {
          success: res.success,
          message: res.success ? `${config.label} 已移至回收桶` : res.message,
          type: "soft",
          canForce: true
        };
      } else {
        console.log(`[deletionService] 執行標準硬刪除...`);
        const res = await service.delete(id);
        return {
          success: res.success,
          message: res.success ? `${config.label} 已成功刪除` : res.message,
          type: "force",
          canForce: false
        };
      }
    } catch (error) {
      console.error(`Deletion system error [${type}]:`, error);
      logService.logError(error instanceof Error ? error.message : String(error), `deletionService.deleteItem(${type})`);
      return {
        success: false,
        message: "系統處理刪除時出錯",
        type: "blocked",
        canForce: false
      };
    }
  },

  /**
   * 純刪除測試 function (確認 Firebase 權限與連線)
   */
  async testDelete(collectionName: string, id: string) {
    console.log(`[testDelete] 嘗試直接刪除項目: ${collectionName}/${id}`);
    const { deleteDoc, doc } = await import('firebase/firestore');
    const { db } = await import('../firebase');
    try {
      const docRef = doc(db as any, collectionName, id);
      await deleteDoc(docRef);
      console.log(`[testDelete] SUCCESS: ${collectionName}/${id} 已被永久移除`);
      return true;
    } catch (error) {
      console.error(`[testDelete] FAILED:`, error);
      return false;
    }
  },

  /**
   * 還原項目
   */
  async restoreItem(type: string, id: string, access?: AccessState): Promise<DeletionResult> {
    const service = this.getService(type);
    const config = deleteConfig.collections[type];

    if (access && config) {
      try {
        assertPermission(config.restorePermission, access);
      } catch (err) {
        if (isPermissionDenied(err)) {
          return { success: false, message: err.message, type: 'restore', canForce: false };
        }
        throw err;
      }
    }

    try {
      const res = await service.restore(id);
      return {
        success: res.success,
        message: res.success ? `${config.label} 已還原` : res.message,
        type: "restore",
        canForce: false
      };
    } catch (error) {
      console.error(`Restore error [${type}]:`, error);
      logService.logError(error instanceof Error ? error.message : String(error), `deletionService.restoreItem(${type})`);
      return { success: false, message: "還原失敗", type: "restore", canForce: false };
    }
  }
};
