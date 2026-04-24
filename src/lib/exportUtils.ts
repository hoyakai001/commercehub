import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { Product, Agent, Sale, Customer } from '../types';
import { ENV } from '../config/env';

// Helper to save workbook
const saveWorkbook = (wb: XLSX.WorkBook, fileName: string) => {
  XLSX.writeFile(wb, `${fileName}_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
};

/**
 * Safely convert any date-like value to a formatted string.
 * Handles: Firestore Timestamp (has .toDate()), Date, ISO string, Unix ms number.
 * Returns '-' if the value is absent or unparseable.
 */
function safeFormatDate(value: unknown, fmt: string): string {
  if (value == null) return '-';
  try {
    let d: Date;
    if (typeof (value as any).toDate === 'function') {
      d = (value as any).toDate();
    } else {
      d = new Date(value as any);
    }
    if (isNaN(d.getTime())) return '-';
    return format(d, fmt);
  } catch {
    return '-';
  }
}

export function exportFullReport(products: Product[], agents: Agent[], sales: Sale[], customers: Customer[]) {
  try {
  const wb = XLSX.utils.book_new();

  // 1. 銷售明細 (Sales Report)
  const salesData = sales.map(s => {
    const cost = s.distributorPrice || 0;
    const profit = s.totalPrice - (cost * s.quantity);
    const margin = s.totalPrice > 0 ? (profit / s.totalPrice * 100).toFixed(2) + '%' : '0%';

    return {
      '銷售日期': safeFormatDate(s.saleDate, 'yyyy-MM-dd HH:mm'),
      '銷售通路': s.channel || '實體',
      '狀態': s.status || '已完成',
      '取貨方式': s.deliveryMethod || '實體',
      '發貨狀態': s.shippingStatus || '無須發貨',
      '產品名稱': s.productName,
      'SKU': products.find(p => p.id === s.productId)?.sku || '-',
      '客戶名稱': s.customerName || '散客',
      '代理商': s.agentName || '無',
      '數量': s.quantity,
      '單位成本': cost,
      '單位售價': s.unitPrice,
      '折扣': s.discount || 0,
      '運費': s.shippingFee || 0,
      '運費支付': s.shippingFeeType || '買家付',
      '總銷售額': s.totalPrice,
      '總成本': cost * s.quantity,
      '淨利潤': profit,
      '毛利率': margin,
    };
  });
  const wsSales = XLSX.utils.json_to_sheet(salesData);
  XLSX.utils.book_append_sheet(wb, wsSales, "銷售明細");

  // 2. 庫存報表 (Inventory Report)
  const inventoryData = products.map(p => {
    const agent = agents.find(a => a.id === p.agentId);
    return {
      '產品名稱': p.name,
      'SKU': p.sku || '-',
      '分類': p.category || '未分類',
      '當前庫存': p.stock,
      '單位進貨價': p.distributorPrice,
      '代理價': p.agentPrice,
      '零售價': p.sellingPrice,
      '庫存總價值': p.distributorPrice * p.stock,
      '所屬代理商': agent?.name || '無',
      '備註': p.description || '-',
    };
  });
  const wsInventory = XLSX.utils.json_to_sheet(inventoryData);
  XLSX.utils.book_append_sheet(wb, wsInventory, "庫存清單");

  // 3. 代理商績效 (Agent Performance)
  const agentPerformance = agents.map(a => {
    const agentSales = sales.filter(s => s.agentId === a.id);
    const totalRevenue = agentSales.reduce((sum, s) => sum + s.totalPrice, 0);
    const totalQty = agentSales.reduce((sum, s) => sum + s.quantity, 0);
    const totalProfit = agentSales.reduce((sum, s) => sum + (s.totalPrice - (s.distributorPrice * s.quantity)), 0);
    
    return {
      '代理商名稱': a.name,
      '等級': a.level || '一般',
      '負責區域': a.region || '-',
      '聯絡資訊': a.contact || '-',
      '佣金率(%)': a.commissionRate || 0,
      '固定佣金': a.commissionAmount || 0,
      '累計銷售額': totalRevenue,
      '累計銷售量': totalQty,
      '累計貢獻利潤': totalProfit,
    };
  });
  const wsAgents = XLSX.utils.json_to_sheet(agentPerformance);
  XLSX.utils.book_append_sheet(wb, wsAgents, "代理商績效");

  // 4. 客戶資料 (Customer Data)
  const customerData = customers.map(c => {
    const customerSales = sales.filter(s => s.customerId === c.id);
    const totalSpent = customerSales.reduce((sum, s) => sum + s.totalPrice, 0);
    return {
      '客戶名稱': c.name,
      '客戶分類': c.category || '散戶',
      '電話': c.phone || '-',
      'Email': c.email || '-',
      '地址': c.address || '-',
      '累計消費額': totalSpent,
      '訂單總數': customerSales.length,
      '加入時間': safeFormatDate(c.createdAt, 'yyyy-MM-dd HH:mm')
    };
  });
  const wsCustomers = XLSX.utils.json_to_sheet(customerData);
  XLSX.utils.book_append_sheet(wb, wsCustomers, "客戶資料");

  // 5. 財務摘要 (Financial Summary)
  const totalSalesVal = sales.reduce((acc, s) => acc + s.totalPrice, 0);
  const totalCostVal = sales.reduce((acc, s) => acc + (s.distributorPrice * s.quantity), 0);
  const totalProfitVal = totalSalesVal - totalCostVal;
  const inventoryValue = products.reduce((acc, p) => acc + (p.distributorPrice * p.stock), 0);

  const summaryData = [
    { '項目': '總銷售額', '數值': totalSalesVal, '說明': '所有銷售紀錄的總成交金額' },
    { '項目': '總銷售成本', '數值': totalCostVal, '說明': '已售出產品的累計進貨成本' },
    { '項目': '累計淨利潤', '數值': totalProfitVal, '說明': '總銷售額 - 總銷售成本' },
    { '項目': '平均毛利率', '數值': totalSalesVal > 0 ? (totalProfitVal / totalSalesVal * 100).toFixed(2) + '%' : '0%', '說明': '利潤佔營收比例' },
    { '項目': '庫存資產價值', '數值': inventoryValue, '說明': '目前庫存產品的總進貨價值' },
    { '項目': '報表生成時間', '數值': format(new Date(), 'yyyy-MM-dd HH:mm'), '說明': '' },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, "財務摘要");

  saveWorkbook(wb, `${ENV.exportPrefix}_完整營運報表`);
  } catch (err) {
    console.error('[exportUtils] exportFullReport 失敗:', err);
    throw err;
  }
}

export function exportProducts(products: Product[], agents: Agent[]) {
  const data = products.map(p => ({
    '產品名稱': p.name,
    'SKU': p.sku || '-',
    '分類': p.category || '未分類',
    '庫存': p.stock,
    '成本': p.distributorPrice,
    '代理價': p.agentPrice,
    '零售價': p.sellingPrice,
    '代理商': agents.find(a => a.id === p.agentId)?.name || '無',
    '備註': p.description || '-',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "產品清單");
  saveWorkbook(wb, `${ENV.exportPrefix}_產品資料`);
}

export function exportAgents(agents: Agent[], sales: Sale[]) {
  const data = agents.map(a => {
    const agentSales = sales.filter(s => s.agentId === a.id);
    return {
      '代理商': a.name,
      '等級': a.level || '一般',
      '區域': a.region || '-',
      '聯絡資訊': a.contact || '-',
      '佣金率(%)': a.commissionRate || 0,
      '固定佣金': a.commissionAmount || 0,
      '銷售總額': agentSales.reduce((sum, s) => sum + s.totalPrice, 0),
    };
  });
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "代理商清單");
  saveWorkbook(wb, `${ENV.exportPrefix}_代理商資料`);
}

export function exportCustomers(customers: Customer[], sales: Sale[]) {
  const data = customers.map(c => {
    const customerSales = sales.filter(s => s.customerId === c.id);
    return {
      '客戶名稱': c.name,
      '客戶分類': c.category || '散戶',
      '電話': c.phone || '-',
      'Email': c.email || '-',
      '地址': c.address || '-',
      '累計消費': customerSales.reduce((sum, s) => sum + s.totalPrice, 0),
      '訂單數': customerSales.length,
    };
  });
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "客戶清單");
  saveWorkbook(wb, `${ENV.exportPrefix}_客戶資料`);
}

export function exportSales(sales: Sale[]) {
  const data = sales.map(s => ({
    '訂單編號': s.orderId || '-',
    '日期': safeFormatDate(s.saleDate, 'yyyy-MM-dd HH:mm'),
    '銷售通路': s.channel || '實體',
    '狀態': s.status || '已完成',
    '取貨方式': s.deliveryMethod || '實體',
    '發貨狀態': s.shippingStatus || '無須發貨',
    '產品': s.productName,
    '客戶': s.customerName || '散客',
    '代理': s.agentName || '-',
    '數量': s.quantity,
    '單價': s.unitPrice,
    '折扣': s.discount || 0,
    '運費': s.shippingFee || 0,
    '運費支付': s.shippingFeeType || '買家付',
    '總額': s.totalPrice,
    '利潤': s.totalPrice - (s.distributorPrice * s.quantity) - (s.shippingFeeType === '賣家付' ? s.shippingFee : 0),
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "銷售紀錄");
  saveWorkbook(wb, `${ENV.exportPrefix}_銷售紀錄`);
}

export function downloadBackup(data: any) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ENV.exportPrefix}_全系統備份_${format(new Date(), 'yyyyMMdd_HHmm')}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
