/**
 * 系統全域配置 (Config-driven)
 */
export const SYSTEM_CONFIG = {
  // 庫存分析配置
  inventory: {
    leadTimeDays: 5,      // 進貨天數
    safetyDays: 3,        // 安全庫存天數
    analysisDays: 7,      // 分析最近 N 天銷量
    lowStockThreshold: 10, // 低庫存警告閾值
    spikeThreshold: 1.8,   // 爆單偵測倍率 (今日銷量 > 平均 * 1.8)
  },
  
  // 維運與清理配置
  maintenance: {
    backupRetentionDays: 7,   // 備份保留天數
    orderArchiveDays: 90,     // 訂單封存天數
    inactiveProductDays: 30,  // 無效商品判斷天數 (0庫存且30天無銷量)
    logRetentionDays: 7,      // 日誌保留天數
    batchSize: 50,            // 批次處理數量
  },
  
  // 報表與分析配置
  report: {
    vipThreshold: 50000,      // VIP 判定金額 (總消費)
    churnDays: 30,            // 流失客戶判定天數 (30天未購買)
    newCustomerDays: 7,       // 新客戶判定天數 (註冊 7 天內)
  },
  
  // 系統版本
  version: '2.0.0',
};

// ─── Permission Registry ────────────────────────────────────────────────────
// All available permissions. Admin always has full access and bypasses this list.
// Staff permissions are stored as string[] on UserProfile.permissions in Firestore.
export const PERMISSIONS: { key: string; label: string; group: string }[] = [
  { key: 'sales.view',          label: '查看銷售',    group: '銷售' },
  { key: 'sales.create',        label: '新增銷售',    group: '銷售' },
  { key: 'sales.edit',          label: '編輯銷售',    group: '銷售' },
  { key: 'sales.delete',        label: '刪除銷售',    group: '銷售' },
  { key: 'products.view',       label: '查看商品',    group: '商品' },
  { key: 'products.create',     label: '新增商品',    group: '商品' },
  { key: 'products.edit',       label: '編輯商品',    group: '商品' },
  { key: 'products.delete',     label: '刪除商品',    group: '商品' },
  { key: 'customers.view',      label: '查看客戶',    group: '客戶' },
  { key: 'customers.create',    label: '新增客戶',    group: '客戶' },
  { key: 'customers.edit',      label: '編輯客戶',    group: '客戶' },
  { key: 'customers.delete',    label: '刪除客戶',    group: '客戶' },
  { key: 'agents.view',         label: '查看代理商',  group: '代理商' },
  { key: 'agents.manage',       label: '管理代理商',  group: '代理商' },
  { key: 'reports.view',        label: '查看報表',    group: '報表' },
  { key: 'reports.export',      label: '匯出報表',    group: '報表' },
  { key: 'system.logs',         label: '查看日誌',    group: '系統' },
  { key: 'system.maintenance',  label: '系統維護',    group: '系統' },
];
