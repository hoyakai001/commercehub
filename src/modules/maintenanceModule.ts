import {
  productService,
  saleService,
  customerService,
  agentService,
  backupService
} from '../services/firestoreService';
import { logService } from '../services/logService';
import { SYSTEM_CONFIG } from '../config/systemConfig';
import { subDays } from 'date-fns';
import { getServerNow } from '../lib/serverTime';
import { writeBatch, doc } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * 維護系統 (Maintenance Module)
 */
export const maintenanceModule = {
  /**
   * 清理舊訂單 (封存)
   */
  cleanOldOrders: async () => {
    const config = SYSTEM_CONFIG.maintenance;
    const cutoff = subDays(getServerNow(), config.orderArchiveDays);
    const sales = await saleService.getAll();
    
    const oldSales = sales.filter((s: any) => new Date(s.saleDate) < cutoff);
    
    // 這裡可以使用 batch 處理
    let count = 0;
    for (const s of oldSales) {
      // 實際專案中會先寫入 archive 集合再刪除
      await saleService.delete(s.id);
      count++;
    }
    return count;
  },

  /**
   * 清理重複訂單
   */
  cleanDuplicateOrders: async () => {
    const sales = await saleService.getAll();
    const seen = new Set();
    let count = 0;

    for (const s of sales) {
      const data: any = s;
      const key = `${data.productId}_${data.saleDate}_${data.quantity}_${data.customerId}`;
      if (seen.has(key)) {
        await saleService.delete(data.id);
        count++;
      } else {
        seen.add(key);
      }
    }
    return count;
  },

  /**
   * 執行全面維運
   */
  runMaintenance: async () => {
    console.log('Maintenance Started...');
    const results = {
      oldOrders: await maintenanceModule.cleanOldOrders(),
      duplicates: await maintenanceModule.cleanDuplicateOrders(),
      timestamp: getServerNow().toISOString(),
    };
    console.log('Maintenance Finished:', results);
    return results;
  }
};
