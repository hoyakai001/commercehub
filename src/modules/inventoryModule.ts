import { SYSTEM_CONFIG } from '../config/systemConfig';
import { startOfDay, subDays, isAfter, parseISO, format } from 'date-fns';
import { getServerNow } from '../lib/serverTime';

/**
 * 庫存與補貨模組 (Inventory Module)
 */
export const inventoryModule = {
  /**
   * 分析單個商品
   */
  analyzeProduct: (product: any, salesData: any[] = []) => {
    const config = SYSTEM_CONFIG.inventory;
    
    // 1. 計算平均日銷量
    const avgDailySales = inventoryModule.calculateAvgDailySales(salesData);
    
    // 2. 補貨建議
    const demand = avgDailySales * (config.leadTimeDays + config.safetyDays);
    const shouldRestock = product.stock < demand;
    const restockQty = shouldRestock ? Math.ceil(demand - product.stock) : 0;
    
    // 3. 缺貨預測
    const daysToStockout = avgDailySales > 0 ? Math.floor(product.stock / avgDailySales) : Infinity;
    
    // 4. 爆單偵測
    const todayStr = format(getServerNow(), 'yyyy-MM-dd');
    const todayQty = salesData.find(s => s.date === todayStr)?.qty || 0;
    const isSpike = avgDailySales > 0 && todayQty > avgDailySales * config.spikeThreshold;

    return {
      avgDailySales,
      shouldRestock,
      restockQty,
      daysToStockout,
      isSpike,
      status: inventoryModule.getStatus(daysToStockout, isSpike, shouldRestock)
    };
  },

  calculateAvgDailySales: (salesData: any[]) => {
    const days = SYSTEM_CONFIG.inventory.analysisDays;
    const cutoff = startOfDay(subDays(getServerNow(), days));
    
    const recent = salesData.filter(s => {
      const d = typeof s.date === 'string' ? parseISO(s.date) : s.date;
      return isAfter(startOfDay(d), cutoff);
    });

    const total = recent.reduce((sum, s) => sum + (s.qty || 0), 0);
    return Number((total / days).toFixed(2));
  },

  getStatus: (days: number, spike: boolean, restock: boolean) => {
    if (days <= 3) return { label: '⚠️ 即將缺貨', color: 'red' };
    if (spike) return { label: '🔥 銷量暴增', color: 'orange' };
    if (restock) return { label: '📦 建議補貨', color: 'yellow' };
    return { label: '✅ 庫存充足', color: 'green' };
  }
};
