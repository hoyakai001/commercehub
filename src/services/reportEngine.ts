import { SYSTEM_CONFIG } from '../config/systemConfig';
import { differenceInDays, parseISO, startOfDay, isAfter, subDays, format } from 'date-fns';
import { getServerNow } from '../lib/serverTime';

/**
 * 報表引擎 (Report Engine)
 */
export const reportEngine = {
  /**
   * 生成報表主入口
   */
  generateReport: (type: 'sales' | 'product' | 'customer', data: any, context: any = {}) => {
    switch (type) {
      case 'sales':
        return reportEngine.processSalesReport(data);
      case 'product':
        return reportEngine.processProductReport(data, context.sales || []);
      case 'customer':
        return reportEngine.processCustomerReport(data, context.sales || []);
      default:
        throw new Error(`Unknown report type: ${type}`);
    }
  },

  /**
   * 銷售報表處理
   */
  processSalesReport: (sales: any[]) => {
    const totalRevenue = sales.reduce((sum, s) => sum + (s.totalPrice || 0), 0);
    const orderCount = new Set(sales.map(s => s.orderId)).size;
    const avgOrderValue = orderCount > 0 ? totalRevenue / orderCount : 0;

    // 計算成長率 (簡化版：本月 vs 上月)
    // 這裡假設傳入的 sales 已經是過濾後的數據

    return {
      totalRevenue,
      orderCount,
      avgOrderValue,
      data: sales
    };
  },

  /**
   * 商品報表處理
   */
  processProductReport: (products: any[], sales: any[]) => {
    return products.map(p => {
      const pSales = sales.filter(s => s.productId === p.id);
      const totalSold = pSales.reduce((sum, s) => sum + s.quantity, 0);
      const revenue = pSales.reduce((sum, s) => sum + s.totalPrice, 0);
      const cost = pSales.reduce((sum, s) => sum + (s.distributorPrice * s.quantity), 0);
      const profit = revenue - cost;

      return {
        ...p,
        totalSold,
        revenue,
        profit,
        stock: p.stock
      };
    });
  },

  /**
   * 客戶報表處理
   */
  processCustomerReport: (customers: any[], sales: any[]) => {
    const config = SYSTEM_CONFIG.report;
    const now = getServerNow();

    return customers.map(c => {
      const cSales = sales.filter(s => s.customerId === c.id);
      const totalSpent = cSales.reduce((sum, s) => sum + s.totalPrice, 0);
      const orderCount = new Set(cSales.map(s => s.orderId)).size;
      const lastOrderDate = cSales.length > 0 
        ? new Date(Math.max(...cSales.map(s => new Date(s.saleDate).getTime())))
        : null;

      const daysSinceLastOrder = lastOrderDate ? differenceInDays(now, lastOrderDate) : Infinity;
      
      return {
        ...c,
        totalSpent,
        orderCount,
        avgOrderValue: orderCount > 0 ? totalSpent / orderCount : 0,
        lastOrderDate: lastOrderDate ? format(lastOrderDate, 'yyyy-MM-dd') : '無購買紀錄',
        isVIP: totalSpent >= config.vipThreshold,
        isChurned: daysSinceLastOrder >= config.churnDays,
        isNew: differenceInDays(now, c.createdAt?.toDate?.() || now) <= config.newCustomerDays
      };
    });
  }
};
