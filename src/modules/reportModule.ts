import { SYSTEM_CONFIG } from '../config/systemConfig';
import { inventoryModule } from './inventoryModule';
import { format } from 'date-fns';

/**
 * 報表引擎模組 (Report Module)
 */
export const reportModule = {
  /**
   * 生成銷售報表
   */
  generateSalesReport: (sales = []) => {
    const totalRevenue = sales.reduce((sum, s) => sum + (s.totalPrice || 0), 0);
    const totalProfit = sales.reduce((sum, s) => sum + (s.totalPrice - (s.distributorPrice * s.quantity)), 0);
    const orderCount = new Set(sales.map(s => s.orderId)).size;
    const avgOrderValue = orderCount > 0 ? totalRevenue / orderCount : 0;

    return {
      summary: {
        totalRevenue,
        totalProfit,
        orderCount,
        avgOrderValue,
      },
      data: sales.map(s => ({
        ...s,
        profit: s.totalPrice - (s.distributorPrice * s.quantity)
      }))
    };
  },

  /**
   * 生成商品報表 (含庫存分析)
   */
  generateProductReport: (products = [], sales = []) => {
    return products.map(product => {
      const productSales = sales.filter(s => s.productId === product.id);
      
      // 轉換銷售數據格式供分析使用
      const salesDataMap = productSales.reduce((acc, sale) => {
        const date = format(new Date(sale.saleDate), 'yyyy-MM-dd');
        acc[date] = (acc[date] || 0) + sale.quantity;
        return acc;
      }, {} as Record<string, number>);
      const salesData = Object.entries(salesDataMap).map(([date, qty]) => ({ date, qty }));
      
      const analysis = inventoryModule.analyzeProduct(product, salesData);
      const totalSold = productSales.reduce((sum, s) => sum + s.quantity, 0);
      const revenue = productSales.reduce((sum, s) => sum + s.totalPrice, 0);

      return {
        ...product,
        ...analysis,
        totalSold,
        revenue
      };
    });
  },

  /**
   * 生成客戶報表
   */
  generateCustomerReport: (customers = [], sales = []) => {
    return customers.map(customer => {
      const customerSales = sales.filter(s => s.customerId === customer.id);
      const totalSpent = customerSales.reduce((sum, s) => sum + s.totalPrice, 0);
      const orderCount = new Set(customerSales.map(s => s.orderId)).size;
      const avgOrderValue = orderCount > 0 ? totalSpent / orderCount : 0;
      
      const isVIP = totalSpent >= SYSTEM_CONFIG.report.vipThreshold;

      return {
        ...customer,
        totalSpent,
        orderCount,
        avgOrderValue,
        level: isVIP ? '💎 VIP' : '👤 一般',
      };
    });
  }
};
