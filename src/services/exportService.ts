import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import type { Sale, Product, Agent, Customer } from '../types';
import { ENV } from '../config/env';
import { SYSTEM_CONFIG } from '../config/systemConfig';
import { calculateCommission } from './agentCommissionService';
import { enrichSale as _enrichSale, type SaleCalc } from '../lib/saleCalc';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ExportState = 'idle' | 'exporting' | 'success' | 'error';

export type SaleExportRow     = SaleCalc;
export type ProductExportRow  = Product  & { totalSold: number; revenue: number; profit: number; agentName: string };
export type CustomerExportRow = Customer & { totalSpent: number; orderCount: number; avgOrder: number };
export type AgentExportRow    = Agent    & { revenue: number; profit: number; orderCount: number };

// ─── Column definitions ───────────────────────────────────────────────────────

interface ColDef { label: string; width: number; numFmt?: string }

const CURRENCY = '#,##0';
const PCT      = '0.00%';

const SALE_COLS: ColDef[] = [
  { label: '交易日期',   width: 16 },
  { label: '訂單編號',   width: 20 },
  { label: '產品名稱',   width: 22 },
  { label: 'SKU',        width: 12 },
  { label: '客戶名稱',   width: 14 },
  { label: '代理商',     width: 14 },
  { label: '銷售通路',   width: 10 },
  { label: '訂單狀態',   width: 10 },
  { label: '取貨方式',   width: 10 },
  { label: '發貨狀態',   width: 10 },
  { label: '數量',       width: 8,  numFmt: '#,##0' },
  { label: '單位售價',   width: 12, numFmt: CURRENCY },
  { label: '單位成本',   width: 12, numFmt: CURRENCY },
  { label: '折扣',       width: 10, numFmt: CURRENCY },
  { label: '運費',       width: 10, numFmt: CURRENCY },
  { label: '運費負擔',   width: 10 },
  { label: '銷售金額',   width: 14, numFmt: CURRENCY },
  { label: '銷售成本',   width: 14, numFmt: CURRENCY },
  { label: '毛利潤',     width: 14, numFmt: CURRENCY },
  { label: '毛利率',     width: 10, numFmt: PCT },
];

const PRODUCT_COLS: ColDef[] = [
  { label: '商品名稱',   width: 24 },
  { label: 'SKU',        width: 14 },
  { label: '分類',       width: 12 },
  { label: '代理商',     width: 14 },
  { label: '庫存數量',   width: 10, numFmt: '#,##0' },
  { label: '已售量',     width: 10, numFmt: '#,##0' },
  { label: '庫存金額',   width: 14, numFmt: CURRENCY },
  { label: '單位進貨價', width: 12, numFmt: CURRENCY },
  { label: '代理價',     width: 12, numFmt: CURRENCY },
  { label: '零售價',     width: 12, numFmt: CURRENCY },
  { label: '銷售收入',   width: 14, numFmt: CURRENCY },
  { label: '銷售毛利',   width: 14, numFmt: CURRENCY },
  { label: '毛利率',     width: 10, numFmt: PCT },
];

const CUSTOMER_COLS: ColDef[] = [
  { label: '客戶名稱',   width: 16 },
  { label: '分類',       width: 10 },
  { label: '電話',       width: 14 },
  { label: 'Email',      width: 22 },
  { label: '地址',       width: 24 },
  { label: '加入時間',   width: 14 },
  { label: '累計消費',   width: 14, numFmt: CURRENCY },
  { label: '訂單數',     width: 10, numFmt: '#,##0' },
  { label: '平均客單價', width: 14, numFmt: CURRENCY },
];

const AGENT_COLS: ColDef[] = [
  { label: '代理商名稱', width: 16 },
  { label: '等級',       width: 8  },
  { label: '負責區域',   width: 12 },
  { label: '聯絡資訊',   width: 20 },
  { label: '佣金率(%)',  width: 10, numFmt: '0.00' },
  { label: '固定佣金',   width: 12, numFmt: CURRENCY },
  { label: '累計銷售額', width: 14, numFmt: CURRENCY },
  { label: '累計成本',   width: 14, numFmt: CURRENCY },
  { label: '累計毛利',   width: 14, numFmt: CURRENCY },
  { label: '毛利率',     width: 10, numFmt: PCT },
  { label: '訂單數',     width: 10, numFmt: '#,##0' },
  { label: '比率佣金',   width: 12, numFmt: CURRENCY },
  { label: '固定佣金應付', width: 14, numFmt: CURRENCY },
  { label: '應付佣金合計', width: 14, numFmt: CURRENCY },
];

const CHANNEL_COLS: ColDef[] = [
  { label: '通路',     width: 12 },
  { label: '訂單數',   width: 10, numFmt: '#,##0' },
  { label: '銷售金額', width: 14, numFmt: CURRENCY },
  { label: '銷售成本', width: 14, numFmt: CURRENCY },
  { label: '毛利潤',   width: 14, numFmt: CURRENCY },
  { label: '毛利率',   width: 10, numFmt: PCT },
  { label: '佔總營收', width: 10, numFmt: PCT },
];

const SUMMARY_COLS: ColDef[] = [
  { label: '財務指標', width: 22 },
  { label: '數值',     width: 20 },
  { label: '備註',     width: 28 },
];

const INVENTORY_COLS: ColDef[] = [
  { label: '分類',       width: 14 },
  { label: '品項數',     width: 10, numFmt: '#,##0' },
  { label: '總庫存量',   width: 12, numFmt: '#,##0' },
  { label: '庫存金額',   width: 14, numFmt: CURRENCY },
  { label: '低庫存品項', width: 14, numFmt: '#,##0' },
  { label: '總銷售收入', width: 14, numFmt: CURRENCY },
];

const CUSTOMER_TIER_COLS: ColDef[] = [
  { label: '客戶分類', width: 12 },
  { label: '客戶數',   width: 10, numFmt: '#,##0' },
  { label: '累計消費', width: 14, numFmt: CURRENCY },
  { label: '佔總消費', width: 10, numFmt: PCT },
  { label: '平均消費', width: 14, numFmt: CURRENCY },
  { label: '總訂單數', width: 10, numFmt: '#,##0' },
];

const AGENT_LEVEL_COLS: ColDef[] = [
  { label: '代理商等級', width: 14 },
  { label: '代理商數',   width: 10, numFmt: '#,##0' },
  { label: '累計銷售額', width: 14, numFmt: CURRENCY },
  { label: '累計毛利',   width: 14, numFmt: CURRENCY },
  { label: '毛利率',     width: 10, numFmt: PCT },
  { label: '佔總營收',   width: 10, numFmt: PCT },
  { label: '訂單數',     width: 10, numFmt: '#,##0' },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmtDt  = (iso: string) => { try { return format(new Date(iso), 'yyyy-MM-dd HH:mm'); } catch { return iso; } };
const fmtD   = (iso: string) => { try { return format(new Date(iso), 'yyyy-MM-dd');       } catch { return iso; } };
const pct    = (n: number, d: number) => d === 0 ? 0 : n / d;
const sumOf  = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
const fmtPct = (n: number, d: number) => `${d === 0 ? '0.00' : (n / d * 100).toFixed(2)}%`;

function applyFormats(ws: XLSX.WorkSheet, cols: ColDef[]): void {
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let R = range.s.r + 1; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const def = cols[C - range.s.c];
      if (!def?.numFmt) continue;
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (cell && cell.t === 'n') cell.z = def.numFmt;
    }
  }
  ws['!cols'] = cols.map(c => ({ wch: c.width }));
}

function makeWs(rows: Record<string, unknown>[], cols: ColDef[]): XLSX.WorkSheet {
  const ws = XLSX.utils.json_to_sheet(rows);
  applyFormats(ws, cols);
  return ws;
}

function saveXlsx(wb: XLSX.WorkBook, name: string): void {
  XLSX.writeFile(wb, `${name}_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
}

// ─── Profit enrichment (delegates to saleCalc — single source of truth) ─────

export function enrichSale(s: Sale): SaleExportRow {
  return _enrichSale(s);
}

// ─── Row builders ─────────────────────────────────────────────────────────────

function salesDetailRows(
  sales: SaleExportRow[],
  products: Array<Pick<Product, 'id' | 'sku'>>,
): Record<string, unknown>[] {
  const prodMap = new Map(products.map(p => [p.id, p]));
  const rows: Record<string, unknown>[] = sales.map(s => ({
    '交易日期': fmtDt(s.saleDate),
    '訂單編號': s.orderId || '-',
    '產品名稱': s.productName,
    'SKU':      prodMap.get(s.productId)?.sku || '-',
    '客戶名稱': s.customerName || '散客',
    '代理商':   s.agentName   || '無',
    '銷售通路': s.channel,
    '訂單狀態': s.status,
    '取貨方式': s.deliveryMethod,
    '發貨狀態': s.shippingStatus,
    '數量':     s.quantity,
    '單位售價': s.unitPrice,
    '單位成本': s.distributorPrice,
    '折扣':     s.discount    || 0,
    '運費':     s.shippingFee || 0,
    '運費負擔': s.shippingFeeType,
    '銷售金額': s.totalPrice,
    '銷售成本': s.salesCost,
    '毛利潤':   s.profit,
    '毛利率':   s.grossMargin,
  }));

  const totRev    = sumOf(sales.map(s => s.totalPrice));
  const totCost   = sumOf(sales.map(s => s.salesCost));
  const totProfit = sumOf(sales.map(s => s.profit));
  rows.push({
    '交易日期': '──── 合計 ────', '訂單編號': `共 ${sales.length} 筆`,
    '產品名稱': '', 'SKU': '', '客戶名稱': '', '代理商': '',
    '銷售通路': '', '訂單狀態': '', '取貨方式': '', '發貨狀態': '',
    '數量':     sumOf(sales.map(s => s.quantity)),
    '單位售價': '', '單位成本': '', '折扣': '', '運費': '', '運費負擔': '',
    '銷售金額': totRev,
    '銷售成本': totCost,
    '毛利潤':   totProfit,
    '毛利率':   pct(totProfit, totRev),
  });
  return rows;
}

function salesSummaryRows(
  sales: SaleExportRow[],
  dateRange: { start: string; end: string },
): Record<string, unknown>[] {
  const totRev    = sumOf(sales.map(s => s.totalPrice));
  const totCost   = sumOf(sales.map(s => s.salesCost));
  const totProfit = sumOf(sales.map(s => s.profit));
  const orders    = new Set(sales.map(s => s.orderId || s.id)).size;
  return [
    { '財務指標': '系統名稱',       '數值': ENV.appTitle, '備註': '' },
    { '財務指標': '報表期間',       '數值': `${dateRange.start} ～ ${dateRange.end}`, '備註': '' },
    { '財務指標': '',               '數值': '', '備註': '' },
    { '財務指標': '── 銷售概況 ──', '數值': '', '備註': '' },
    { '財務指標': '總銷售筆數',     '數值': sales.length, '備註': '筆（含多品項）' },
    { '財務指標': '不重複訂單數',   '數值': orders,       '備註': '筆' },
    { '財務指標': '',               '數值': '', '備註': '' },
    { '財務指標': '── 損益分析 ──', '數值': '', '備註': '' },
    { '財務指標': '總銷售金額',     '數值': totRev,     '備註': 'NTD' },
    { '財務指標': '總銷售成本',     '數值': totCost,    '備註': 'NTD（進貨成本合計）' },
    { '財務指標': '毛利潤',         '數值': totProfit,  '備註': 'NTD（銷售金額 - 成本）' },
    { '財務指標': '毛利率',         '數值': fmtPct(totProfit, totRev), '備註': '' },
    { '財務指標': '',               '數值': '', '備註': '' },
    { '財務指標': '── 客單分析 ──', '數值': '', '備註': '' },
    { '財務指標': '平均訂單金額',   '數值': orders > 0 ? Math.round(totRev    / orders) : 0, '備註': 'NTD' },
    { '財務指標': '平均訂單毛利',   '數值': orders > 0 ? Math.round(totProfit / orders) : 0, '備註': 'NTD' },
    { '財務指標': '',               '數值': '', '備註': '' },
    { '財務指標': '報表生成時間',   '數值': format(new Date(), 'yyyy-MM-dd HH:mm'), '備註': '' },
  ];
}

function channelRows(sales: SaleExportRow[]): Record<string, unknown>[] {
  const totRev  = sumOf(sales.map(s => s.totalPrice));
  const groups  = new Map<string, SaleExportRow[]>();
  sales.forEach(s => { const g = groups.get(s.channel) ?? []; g.push(s); groups.set(s.channel, g); });

  const rows: Record<string, unknown>[] = [];
  groups.forEach((items, channel) => {
    const rev    = sumOf(items.map(s => s.totalPrice));
    const cost   = sumOf(items.map(s => s.salesCost));
    const profit = sumOf(items.map(s => s.profit));
    rows.push({ '通路': channel, '訂單數': items.length, '銷售金額': rev, '銷售成本': cost,
                '毛利潤': profit, '毛利率': pct(profit, rev), '佔總營收': pct(rev, totRev) });
  });
  rows.sort((a, b) => (b['銷售金額'] as number) - (a['銷售金額'] as number));

  const totCost   = sumOf(sales.map(s => s.salesCost));
  const totProfit = sumOf(sales.map(s => s.profit));
  rows.push({ '通路': '── 合計 ──', '訂單數': sales.length, '銷售金額': totRev,
               '銷售成本': totCost, '毛利潤': totProfit, '毛利率': pct(totProfit, totRev), '佔總營收': 1 });
  return rows;
}

function productDetailRows(products: ProductExportRow[]): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = products.map(p => ({
    '商品名稱': p.name, 'SKU': p.sku || '-', '分類': p.category || '未分類', '代理商': p.agentName,
    '庫存數量': p.stock, '已售量': p.totalSold,
    '庫存金額': p.distributorPrice * p.stock,
    '單位進貨價': p.distributorPrice, '代理價': p.agentPrice, '零售價': p.sellingPrice,
    '銷售收入': p.revenue, '銷售毛利': p.profit, '毛利率': pct(p.profit, p.revenue),
  }));
  const totRev    = sumOf(products.map(p => p.revenue));
  const totProfit = sumOf(products.map(p => p.profit));
  rows.push({
    '商品名稱': '── 合計 ──', 'SKU': '', '分類': '', '代理商': '',
    '庫存數量': sumOf(products.map(p => p.stock)), '已售量': sumOf(products.map(p => p.totalSold)),
    '庫存金額': sumOf(products.map(p => p.distributorPrice * p.stock)),
    '單位進貨價': '', '代理價': '', '零售價': '',
    '銷售收入': totRev, '銷售毛利': totProfit, '毛利率': pct(totProfit, totRev),
  });
  return rows;
}

function inventoryRows(products: ProductExportRow[]): Record<string, unknown>[] {
  const groups = new Map<string, ProductExportRow[]>();
  products.forEach(p => { const cat = p.category || '未分類'; const g = groups.get(cat) ?? []; g.push(p); groups.set(cat, g); });

  const rows: Record<string, unknown>[] = [];
  groups.forEach((items, category) => {
    rows.push({
      '分類': category, '品項數': items.length,
      '總庫存量': sumOf(items.map(p => p.stock)),
      '庫存金額': sumOf(items.map(p => p.distributorPrice * p.stock)),
      '低庫存品項': items.filter(p => p.stock < SYSTEM_CONFIG.inventory.lowStockThreshold).length,
      '總銷售收入': sumOf(items.map(p => p.revenue)),
    });
  });
  rows.sort((a, b) => (b['庫存金額'] as number) - (a['庫存金額'] as number));
  rows.push({
    '分類': '── 合計 ──', '品項數': products.length,
    '總庫存量': sumOf(products.map(p => p.stock)),
    '庫存金額': sumOf(products.map(p => p.distributorPrice * p.stock)),
    '低庫存品項': products.filter(p => p.stock < SYSTEM_CONFIG.inventory.lowStockThreshold).length,
    '總銷售收入': sumOf(products.map(p => p.revenue)),
  });
  return rows;
}

function customerDetailRows(customers: CustomerExportRow[]): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = customers.map(c => ({
    '客戶名稱': c.name, '分類': c.category, '電話': c.phone || '-',
    'Email': c.email || '-', '地址': c.address || '-',
    '加入時間': c.createdAt ? fmtD(c.createdAt) : '-',
    '累計消費': c.totalSpent, '訂單數': c.orderCount, '平均客單價': Math.round(c.avgOrder),
  }));
  const totSpent  = sumOf(customers.map(c => c.totalSpent));
  const totOrders = sumOf(customers.map(c => c.orderCount));
  rows.push({
    '客戶名稱': '── 合計 ──', '分類': '', '電話': '', 'Email': '', '地址': '', '加入時間': '',
    '累計消費': totSpent, '訂單數': totOrders,
    '平均客單價': customers.length > 0 ? Math.round(totSpent / customers.length) : 0,
  });
  return rows;
}

function customerTierRows(customers: CustomerExportRow[]): Record<string, unknown>[] {
  const totSpent = sumOf(customers.map(c => c.totalSpent));
  const groups   = new Map<string, CustomerExportRow[]>();
  customers.forEach(c => { const g = groups.get(c.category) ?? []; g.push(c); groups.set(c.category, g); });

  const rows: Record<string, unknown>[] = [];
  groups.forEach((items, category) => {
    const spent = sumOf(items.map(c => c.totalSpent));
    rows.push({ '客戶分類': category, '客戶數': items.length, '累計消費': spent,
                '佔總消費': pct(spent, totSpent),
                '平均消費': items.length > 0 ? Math.round(spent / items.length) : 0,
                '總訂單數': sumOf(items.map(c => c.orderCount)) });
  });
  rows.sort((a, b) => (b['累計消費'] as number) - (a['累計消費'] as number));
  rows.push({ '客戶分類': '── 合計 ──', '客戶數': customers.length, '累計消費': totSpent,
               '佔總消費': 1,
               '平均消費': customers.length > 0 ? Math.round(totSpent / customers.length) : 0,
               '總訂單數': sumOf(customers.map(c => c.orderCount)) });
  return rows;
}

function agentDetailRows(agents: AgentExportRow[]): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = agents.map(a => {
    const cost = a.revenue - a.profit;
    const { byRate, fixed, total } = calculateCommission(a, a.revenue, a.orderCount);
    return { '代理商名稱': a.name, '等級': a.level || '一般', '負責區域': a.region || '-',
             '聯絡資訊': a.contact || '-', '佣金率(%)': a.commissionRate || 0,
             '固定佣金': a.commissionAmount || 0, '累計銷售額': a.revenue,
             '累計成本': cost, '累計毛利': a.profit, '毛利率': pct(a.profit, a.revenue),
             '訂單數': a.orderCount,
             '比率佣金': Math.round(byRate), '固定佣金應付': Math.round(fixed), '應付佣金合計': Math.round(total) };
  });
  const totRev    = sumOf(agents.map(a => a.revenue));
  const totProfit = sumOf(agents.map(a => a.profit));
  rows.push({ '代理商名稱': '── 合計 ──', '等級': '', '負責區域': '', '聯絡資訊': '',
               '佣金率(%)': '', '固定佣金': '', '累計銷售額': totRev,
               '累計成本': totRev - totProfit, '累計毛利': totProfit,
               '毛利率': pct(totProfit, totRev), '訂單數': sumOf(agents.map(a => a.orderCount)) });
  return rows;
}

function agentLevelRows(agents: AgentExportRow[]): Record<string, unknown>[] {
  const totRev  = sumOf(agents.map(a => a.revenue));
  const groups  = new Map<string, AgentExportRow[]>();
  agents.forEach(a => { const lv = a.level || '一般'; const g = groups.get(lv) ?? []; g.push(a); groups.set(lv, g); });

  const rows: Record<string, unknown>[] = [];
  (['VIP', '總代', '一般'] as const).forEach(level => {
    const items = groups.get(level);
    if (!items) return;
    const rev    = sumOf(items.map(a => a.revenue));
    const profit = sumOf(items.map(a => a.profit));
    rows.push({ '代理商等級': level, '代理商數': items.length, '累計銷售額': rev,
                '累計毛利': profit, '毛利率': pct(profit, rev),
                '佔總營收': pct(rev, totRev), '訂單數': sumOf(items.map(a => a.orderCount)) });
  });
  const totProfit = sumOf(agents.map(a => a.profit));
  rows.push({ '代理商等級': '── 合計 ──', '代理商數': agents.length, '累計銷售額': totRev,
               '累計毛利': totProfit, '毛利率': pct(totProfit, totRev), '佔總營收': 1,
               '訂單數': sumOf(agents.map(a => a.orderCount)) });
  return rows;
}

// ─── Export functions ─────────────────────────────────────────────────────────

export async function exportSalesReport(opts: {
  sales: SaleExportRow[];
  products: Array<Pick<Product, 'id' | 'sku'>>;
  dateRange: { start: string; end: string };
  onState?: (s: ExportState) => void;
}): Promise<void> {
  const { sales, products, dateRange, onState } = opts;
  onState?.('exporting');
  try {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, makeWs(salesDetailRows(sales, products), SALE_COLS),    '銷售明細');
    XLSX.utils.book_append_sheet(wb, makeWs(salesSummaryRows(sales, dateRange), SUMMARY_COLS), '財務摘要');
    XLSX.utils.book_append_sheet(wb, makeWs(channelRows(sales), CHANNEL_COLS),               '通路分析');
    saveXlsx(wb, `${ENV.exportPrefix}_銷售報表`);
    onState?.('success');
  } catch (err) {
    console.error('[exportService] exportSalesReport:', err);
    onState?.('error');
  }
}

export async function exportProductReport(opts: {
  products: ProductExportRow[];
  onState?: (s: ExportState) => void;
}): Promise<void> {
  const { products, onState } = opts;
  onState?.('exporting');
  try {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, makeWs(productDetailRows(products), PRODUCT_COLS),    '商品明細');
    XLSX.utils.book_append_sheet(wb, makeWs(inventoryRows(products),     INVENTORY_COLS),  '庫存統計');
    saveXlsx(wb, `${ENV.exportPrefix}_商品報表`);
    onState?.('success');
  } catch (err) {
    console.error('[exportService] exportProductReport:', err);
    onState?.('error');
  }
}

export async function exportCustomerReport(opts: {
  customers: CustomerExportRow[];
  onState?: (s: ExportState) => void;
}): Promise<void> {
  const { customers, onState } = opts;
  onState?.('exporting');
  try {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, makeWs(customerDetailRows(customers), CUSTOMER_COLS),       '客戶明細');
    XLSX.utils.book_append_sheet(wb, makeWs(customerTierRows(customers),   CUSTOMER_TIER_COLS),  '客戶分類統計');
    saveXlsx(wb, `${ENV.exportPrefix}_客戶報表`);
    onState?.('success');
  } catch (err) {
    console.error('[exportService] exportCustomerReport:', err);
    onState?.('error');
  }
}

export async function exportAgentReport(opts: {
  agents: AgentExportRow[];
  onState?: (s: ExportState) => void;
}): Promise<void> {
  const { agents, onState } = opts;
  onState?.('exporting');
  try {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, makeWs(agentDetailRows(agents), AGENT_COLS),            '代理商明細');
    XLSX.utils.book_append_sheet(wb, makeWs(agentLevelRows(agents),  AGENT_LEVEL_COLS),      '等級績效統計');
    saveXlsx(wb, `${ENV.exportPrefix}_代理商報表`);
    onState?.('success');
  } catch (err) {
    console.error('[exportService] exportAgentReport:', err);
    onState?.('error');
  }
}

export async function exportFullWorkbook(opts: {
  salesRows:    SaleExportRow[];
  productRows:  ProductExportRow[];
  customerRows: CustomerExportRow[];
  agentRows:    AgentExportRow[];
  dateRange: { start: string; end: string };
  onState?: (s: ExportState) => void;
}): Promise<void> {
  const { salesRows, productRows, customerRows, agentRows, dateRange, onState } = opts;
  onState?.('exporting');
  try {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, makeWs(salesDetailRows(salesRows, productRows), SALE_COLS),       '銷售明細');
    XLSX.utils.book_append_sheet(wb, makeWs(salesSummaryRows(salesRows, dateRange),  SUMMARY_COLS),    '財務摘要');
    XLSX.utils.book_append_sheet(wb, makeWs(channelRows(salesRows),                  CHANNEL_COLS),    '通路分析');
    XLSX.utils.book_append_sheet(wb, makeWs(productDetailRows(productRows),          PRODUCT_COLS),    '商品明細');
    XLSX.utils.book_append_sheet(wb, makeWs(inventoryRows(productRows),              INVENTORY_COLS),  '庫存統計');
    XLSX.utils.book_append_sheet(wb, makeWs(customerDetailRows(customerRows),        CUSTOMER_COLS),   '客戶明細');
    XLSX.utils.book_append_sheet(wb, makeWs(customerTierRows(customerRows),          CUSTOMER_TIER_COLS), '客戶分類統計');
    XLSX.utils.book_append_sheet(wb, makeWs(agentDetailRows(agentRows),              AGENT_COLS),      '代理商明細');
    XLSX.utils.book_append_sheet(wb, makeWs(agentLevelRows(agentRows),               AGENT_LEVEL_COLS), '代理商等級統計');
    saveXlsx(wb, `${ENV.exportPrefix}_完整營運報表`);
    onState?.('success');
  } catch (err) {
    console.error('[exportService] exportFullWorkbook:', err);
    onState?.('error');
  }
}

// ─── CSV (shared transformation, lightweight backup) ─────────────────────────

function toCSV(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map(r => headers.map(h => esc(r[h])).join(','))].join('\n');
}

function downloadCSV(csv: string, filename: string): void {
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `${filename}_${format(new Date(), 'yyyyMMdd')}.csv`;
  a.click(); URL.revokeObjectURL(url);
}

export function exportSalesCSV(sales: SaleExportRow[], products: Array<Pick<Product, 'id' | 'sku'>>): void {
  downloadCSV(toCSV(salesDetailRows(sales, products)), `${ENV.exportPrefix}_銷售紀錄`);
}
export function exportProductCSV(products: ProductExportRow[]): void {
  downloadCSV(toCSV(productDetailRows(products)), `${ENV.exportPrefix}_商品資料`);
}
export function exportCustomerCSV(customers: CustomerExportRow[]): void {
  downloadCSV(toCSV(customerDetailRows(customers)), `${ENV.exportPrefix}_客戶資料`);
}
export function exportAgentCSV(agents: AgentExportRow[]): void {
  downloadCSV(toCSV(agentDetailRows(agents)), `${ENV.exportPrefix}_代理商資料`);
}
