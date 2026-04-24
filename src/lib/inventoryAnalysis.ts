import { useMemo } from 'react';
import { format, subDays, isAfter, parseISO, startOfDay } from 'date-fns';
import { getServerNow } from './serverTime';

/**
 * 計算平均日銷量
 * @param {Array} salesData - 銷售紀錄 [{ date: "2026-04-01", qty: 10 }, ...]
 * @param {number} days - 計算天數（預設7天）
 * @returns {number} avgDailySales
 */
export const getAvgSales = (salesData = [], days = 7) => {
  if (!salesData || salesData.length === 0) return 0;

  const cutoffDate = startOfDay(subDays(getServerNow(), days));
  
  // 篩選最近 N 天的銷量
  const recentSales = salesData.filter(item => {
    const saleDate = typeof item.date === 'string' ? parseISO(item.date) : item.date;
    return isAfter(startOfDay(saleDate), cutoffDate) || format(saleDate, 'yyyy-MM-dd') === format(getServerNow(), 'yyyy-MM-dd');
  });

  if (recentSales.length === 0) return 0;

  const totalQty = recentSales.reduce((sum, item) => sum + (item.qty || 0), 0);
  
  // 實際計算天數（若資料不足則以現有天數計算，至少為1避免除以0）
  const actualDays = Math.max(1, days);
  return Number((totalQty / actualDays).toFixed(2));
};

/**
 * 補貨需求分析
 */
export const getRestockAnalysis = (currentStock, avgDailySales, leadTimeDays = 5, safetyDays = 3) => {
  const demand = avgDailySales * (leadTimeDays + safetyDays);
  const shouldRestock = currentStock < demand;
  const restockQty = shouldRestock ? Math.ceil(demand - currentStock) : 0;

  return { demand, shouldRestock, restockQty };
};

/**
 * 爆單偵測
 */
export const checkSalesSpike = (salesData = [], avgDailySales) => {
  const todayStr = format(getServerNow(), 'yyyy-MM-dd');
  const todaySales = salesData.find(s => s.date === todayStr)?.qty || 0;
  
  return avgDailySales > 0 && todaySales > avgDailySales * 1.8;
};

/**
 * 核心分析函數
 */
export const analyzeInventory = (product, config = { leadTimeDays: 5, safetyDays: 3 }) => {
  const { currentStock, salesData = [] } = product;
  
  const avgDailySales = getAvgSales(salesData, 7);
  const { shouldRestock, restockQty } = getRestockAnalysis(currentStock, avgDailySales, config.leadTimeDays, config.safetyDays);
  
  // 避免除以 0
  const daysToStockout = avgDailySales > 0 ? Math.floor(currentStock / avgDailySales) : Infinity;
  const isSpike = checkSalesSpike(salesData, avgDailySales);

  // 定義 UI 狀態
  let status = 'normal';
  let statusLabel = '✅ 庫存正常';
  let warning = '';

  if (daysToStockout <= 3 && avgDailySales > 0) {
    status = 'danger';
    statusLabel = '⚠️ 即將缺貨';
    warning = `預計 ${daysToStockout} 天後售罄`;
  } else if (isSpike) {
    status = 'trending';
    statusLabel = '🔥 熱賣中';
    warning = '今日銷量異常增長';
  } else if (shouldRestock) {
    status = 'warning';
    statusLabel = '📦 建議補貨';
  }

  return {
    avgDailySales,
    daysToStockout,
    shouldRestock,
    restockQty,
    isSpike,
    status,
    statusLabel,
    warning
  };
};

/**
 * React Hook: useInventoryAnalysis
 */
export const useInventoryAnalysis = (product, config) => {
  return useMemo(() => analyzeInventory(product, config), [product, config]);
};
