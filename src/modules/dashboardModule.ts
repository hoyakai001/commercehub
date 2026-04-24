import { reportEngine } from '../services/reportEngine';
import { inventoryModule } from './inventoryModule';
import { format, subDays, startOfDay, isAfter } from 'date-fns';
import { getServerNow } from '../lib/serverTime';

/**
 * 儀表板模組 (Dashboard Module)
 */
export const dashboardModule = {
  /**
   * 獲取儀表板統計數據
   */
  getStats: (products: any[], sales: any[], customers: any[]) => {
    const now = getServerNow();
    const today = startOfDay(now);
    const thisWeek = startOfDay(subDays(now, 7));
    const thisMonth = startOfDay(subDays(now, 30));

    const filterSales = (start: Date) => sales.filter(s => isAfter(new Date(s.saleDate), start));

    const stats = {
      today: dashboardModule.calculatePeriodStats(filterSales(today)),
      week: dashboardModule.calculatePeriodStats(filterSales(thisWeek)),
      month: dashboardModule.calculatePeriodStats(filterSales(thisMonth)),
      inventory: dashboardModule.getInventoryAlerts(products, sales),
      customers: dashboardModule.getCustomerStats(customers, sales)
    };

    return stats;
  },

  calculatePeriodStats: (periodSales: any[]) => {
    const revenue = periodSales.reduce((sum, s) => sum + (s.totalPrice || 0), 0);
    const orderCount = new Set(periodSales.map(s => s.orderId)).size;
    return {
      revenue,
      orderCount,
      avgOrderValue: orderCount > 0 ? revenue / orderCount : 0
    };
  },

  getInventoryAlerts: (products: any[], sales: any[]) => {
    const alerts = products.map(p => {
      const pSales = sales.filter(s => s.productId === p.id);
      const salesData = dashboardModule.formatSalesForAnalysis(pSales);
      return {
        id: p.id,
        name: p.name,
        ...inventoryModule.analyzeProduct(p, salesData)
      };
    });

    const report: any = reportEngine.generateReport('sales', sales);
    const salesData = report.data || [];

    return {
      stockout: alerts.filter(a => a.daysToStockout <= 3),
      spikes: alerts.filter(a => a.isSpike),
      restock: alerts.filter(a => a.shouldRestock),
      topSellers: alerts.sort((a, b) => b.avgDailySales - a.avgDailySales).slice(0, 5)
    };
  },

  getCustomerStats: (customers: any[], sales: any[]) => {
    const report: any = reportEngine.generateReport('customer', customers, { sales });
    const customerData = Array.isArray(report) ? report : (report.data || []);
    return {
      vip: customerData.filter((c: any) => c.isVIP).length,
      churned: customerData.filter((c: any) => c.isChurned).length,
      new: customerData.filter((c: any) => c.isNew).length
    };
  },

  formatSalesForAnalysis: (pSales: any[]) => {
    const map = pSales.reduce((acc, s) => {
      const d = format(new Date(s.saleDate), 'yyyy-MM-dd');
      acc[d] = (acc[d] || 0) + s.quantity;
      return acc;
    }, {} as Record<string, number>);
    return Object.entries(map).map(([date, qty]) => ({ date, qty }));
  }
};
