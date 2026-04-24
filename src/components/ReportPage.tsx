import { useState, useMemo, useCallback } from 'react';
import { useOperationCooldown } from '../hooks/useOperationCooldown';
import { Product, Agent, Sale, Customer } from '../types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Download, FileSpreadsheet, TrendingUp, Package, Users, ShoppingCart, Filter, FileText } from 'lucide-react';
import { format, subDays, startOfMonth, parseISO } from 'date-fns';
import { getServerNow } from '../lib/serverTime';
import { SEARCH_CONFIG } from '../config/searchConfig';
import { filterSalesByDateRange, filterSalesByText, filterProductsByText, filterCustomersByText, filterAgentsByText } from '../services/searchService';
import {
  exportSalesReport, exportProductReport, exportCustomerReport, exportAgentReport,
  exportFullWorkbook, exportSalesCSV, exportProductCSV, exportCustomerCSV, exportAgentCSV,
  enrichSale, type ExportState,
} from '../services/exportService';

interface ReportPageProps {
  sales: Sale[];
  products: Product[];
  agents: Agent[];
  customers: Customer[];
}

type ReportTab = 'sales' | 'products' | 'customers' | 'agents';

export default function ReportPage({ sales, products, agents, customers }: ReportPageProps) {
  const [activeTab, setActiveTab]     = useState<ReportTab>('sales');
  const [startDate, setStartDate]     = useState(() => format(subDays(getServerNow(), 30), 'yyyy-MM-dd'));
  const [endDate, setEndDate]         = useState(() => format(getServerNow(), 'yyyy-MM-dd'));
  const [searchTerm, setSearchTerm]   = useState('');
  const [exportState, setExportState] = useState<ExportState>('idle');
  const exportCooldown = useOperationCooldown(8000);

  const filteredSales = useMemo(
    () => filterSalesByDateRange(sales, startDate, endDate),
    [sales, startDate, endDate],
  );

  const salesTableData = useMemo(() => {
    return filterSalesByText(filteredSales, searchTerm).map(s => ({
      ...s,
      profit: s.totalPrice - (s.distributorPrice * s.quantity) - (s.shippingFeeType === '賣家付' ? s.shippingFee : 0),
    }));
  }, [filteredSales, searchTerm]);

  const productTableData = useMemo(() => {
    return filterProductsByText(products, searchTerm)
      .map(p => {
        const pSales = filteredSales.filter(s => s.productId === p.id);
        const totalSold = pSales.reduce((sum, s) => sum + s.quantity, 0);
        const revenue = pSales.reduce((sum, s) => sum + s.totalPrice, 0);
        const cost = pSales.reduce((sum, s) => sum + (s.distributorPrice * s.quantity), 0);
        return {
          ...p,
          totalSold,
          revenue,
          profit: revenue - cost,
          agentName: agents.find(a => a.id === p.agentId)?.name || '無'
        };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [products, filteredSales, agents, searchTerm]);

  const customerTableData = useMemo(() => {
    return filterCustomersByText(customers, searchTerm)
      .map(c => {
        const cSales = filteredSales.filter(s => s.customerId === c.id);
        const totalSpent = cSales.reduce((sum, s) => sum + s.totalPrice, 0);
        const orderCount = new Set(cSales.map(s => s.orderId || s.id)).size;
        return { ...c, totalSpent, orderCount, avgOrder: orderCount > 0 ? totalSpent / orderCount : 0 };
      })
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [customers, filteredSales, searchTerm]);

  const agentTableData = useMemo(() => {
    return filterAgentsByText(agents, searchTerm)
      .map(a => {
        const aSales = filteredSales.filter(s => s.agentId === a.id);
        const revenue = aSales.reduce((sum, s) => sum + s.totalPrice, 0);
        const profit = aSales.reduce((sum, s) => sum + (s.totalPrice - s.distributorPrice * s.quantity), 0);
        return { ...a, revenue, profit, orderCount: new Set(aSales.map(s => s.orderId || s.id)).size };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [agents, filteredSales, searchTerm]);

  const handleExportCurrentTab = useCallback(async () => {
    if (exportCooldown.isBlocked) return;
    const dr = { start: startDate, end: endDate };
    exportCooldown.setIsRunning(true);
    if (activeTab === 'sales') {
      await exportSalesReport({ sales: salesTableData, products, dateRange: dr, onState: setExportState });
    } else if (activeTab === 'products') {
      await exportProductReport({ products: productTableData, onState: setExportState });
    } else if (activeTab === 'customers') {
      await exportCustomerReport({ customers: customerTableData, onState: setExportState });
    } else {
      await exportAgentReport({ agents: agentTableData, onState: setExportState });
    }
    exportCooldown.setIsRunning(false);
    exportCooldown.startCooldown();
  }, [activeTab, startDate, endDate, salesTableData, productTableData, customerTableData, agentTableData, products, exportCooldown]);

  const handleExportFull = useCallback(async () => {
    if (exportCooldown.isBlocked) return;
    exportCooldown.setIsRunning(true);
    await exportFullWorkbook({
      salesRows:    filteredSales.map(enrichSale),
      productRows:  productTableData,
      customerRows: customerTableData,
      agentRows:    agentTableData,
      dateRange: { start: startDate, end: endDate },
      onState: setExportState,
    });
    exportCooldown.setIsRunning(false);
    exportCooldown.startCooldown();
  }, [filteredSales, productTableData, customerTableData, agentTableData, startDate, endDate, exportCooldown]);

  const handleExportCSV = useCallback(() => {
    if (exportCooldown.isBlocked) return;
    if (activeTab === 'sales')          exportSalesCSV(salesTableData, products);
    else if (activeTab === 'products')  exportProductCSV(productTableData);
    else if (activeTab === 'customers') exportCustomerCSV(customerTableData);
    else                                exportAgentCSV(agentTableData);
    exportCooldown.startCooldown();
  }, [activeTab, salesTableData, productTableData, customerTableData, agentTableData, products, exportCooldown]);

  const totalRevenue = filteredSales.reduce((sum, s) => sum + s.totalPrice, 0);
  const totalCost = filteredSales.reduce((sum, s) => sum + s.distributorPrice * s.quantity, 0);
  const totalProfit = totalRevenue - totalCost;
  const totalOrders = new Set(filteredSales.map(s => s.orderId || s.id)).size;

  const quickPeriods = [
    { label: '7天', fn: () => { const now = getServerNow(); setStartDate(format(subDays(now, 7), 'yyyy-MM-dd')); setEndDate(format(now, 'yyyy-MM-dd')); } },
    { label: '30天', fn: () => { const now = getServerNow(); setStartDate(format(subDays(now, 30), 'yyyy-MM-dd')); setEndDate(format(now, 'yyyy-MM-dd')); } },
    { label: '本月', fn: () => { const now = getServerNow(); setStartDate(format(startOfMonth(now), 'yyyy-MM-dd')); setEndDate(format(now, 'yyyy-MM-dd')); } },
  ];

  const tabs: { id: ReportTab; label: string; Icon: typeof ShoppingCart }[] = [
    { id: 'sales', label: '銷售報表', Icon: ShoppingCart },
    { id: 'products', label: '商品分析', Icon: Package },
    { id: 'customers', label: '客戶分析', Icon: Users },
    { id: 'agents', label: '代理商績效', Icon: TrendingUp },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">報表分析中心</h2>
          <p className="text-slate-500 text-sm">篩選並匯出各模組業績數據</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={handleExportCSV} variant="outline" disabled={exportState === 'exporting' || exportCooldown.isBlocked} className="h-10 rounded-xl border-slate-200 text-slate-500 font-bold hover:bg-slate-50">
            <FileText className="mr-2 h-4 w-4" /> CSV
          </Button>
          <Button onClick={handleExportCurrentTab} variant="outline" disabled={exportState === 'exporting' || exportCooldown.isBlocked} className="h-10 rounded-xl border-accent/30 text-accent font-bold hover:bg-accent/5">
            <FileSpreadsheet className="mr-2 h-4 w-4" />
            {exportState === 'exporting' ? '匯出中…' : '匯出本頁 Excel'}
          </Button>
          <Button onClick={handleExportFull} disabled={exportState === 'exporting' || exportCooldown.isBlocked} className="btn-natural h-10 rounded-xl">
            <Download className="mr-2 h-4 w-4" /> 全模組匯出
          </Button>
        </div>
      </div>

      {/* Filters + Summary */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card className="card-natural lg:col-span-2">
          <CardContent className="pt-4 space-y-3">
            <p className="text-xs font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
              <Filter className="h-3 w-3" /> 日期範圍篩選
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] text-text-muted mb-1">開始日期</p>
                <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9 text-sm" />
              </div>
              <div>
                <p className="text-[10px] text-text-muted mb-1">結束日期</p>
                <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9 text-sm" />
              </div>
            </div>
            <div className="flex gap-1">
              {quickPeriods.map(({ label, fn }) => (
                <button key={label} onClick={fn} className="px-3 py-1 text-[10px] font-bold rounded-lg bg-slate-100 hover:bg-accent/10 hover:text-accent transition-colors">
                  {label}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {[
          { label: '總銷售額', value: `$${totalRevenue.toLocaleString()}`, color: 'text-blue-600', sub: `${totalOrders} 筆訂單` },
          { label: '總利潤', value: `$${totalProfit.toLocaleString()}`, color: 'text-green-600', sub: `毛利率 ${totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : 0}%` },
          { label: '期間銷售筆數', value: `${salesTableData.length} 筆`, color: 'text-purple-600', sub: `${startDate} ~ ${endDate}` },
        ].map(({ label, value, color, sub }) => (
          <Card key={label} className="card-natural">
            <CardContent className="pt-4">
              <p className="text-xs font-bold text-text-muted uppercase tracking-wider">{label}</p>
              <p className={`text-2xl font-black mt-1 ${color}`}>{value}</p>
              <p className="text-[10px] text-text-muted mt-1">{sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tab Nav + Search */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex bg-slate-100 p-1 rounded-xl">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => { setActiveTab(id); setSearchTerm(''); }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                activeTab === id ? 'bg-white text-accent shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        <Input
          placeholder="搜尋..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="h-9 w-48 rounded-xl"
        />
      </div>

      {/* Data Table */}
      <Card className="card-natural overflow-hidden">
        <div className="overflow-x-auto" style={{ maxHeight: '600px', overflowY: 'auto' }}>
          {activeTab === 'sales' && (
            salesTableData.length === 0
              ? <EmptyState label="此期間無銷售紀錄" />
              : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                    <tr>
                      {['日期', '產品', '客戶', '代理商', '通路', '數量', '總額', '利潤', '狀態'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {salesTableData.slice(0, SEARCH_CONFIG.reports.salesTableLimit).map(s => (
                      <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{format(parseISO(s.saleDate), 'MM/dd')}</td>
                        <td className="px-4 py-3 font-medium">{s.productName}</td>
                        <td className="px-4 py-3 text-slate-600">{s.customerName || '散客'}</td>
                        <td className="px-4 py-3 text-slate-500">{s.agentName || '-'}</td>
                        <td className="px-4 py-3"><Badge variant="outline" className="text-[10px]">{s.channel}</Badge></td>
                        <td className="px-4 py-3 font-mono text-center">{s.quantity}</td>
                        <td className="px-4 py-3 font-bold">${s.totalPrice.toLocaleString()}</td>
                        <td className={`px-4 py-3 font-bold ${s.profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {s.profit >= 0 ? '+' : ''}${s.profit.toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                            s.shippingStatus === '已送達' ? 'bg-green-100 text-green-700' :
                            s.shippingStatus === '待發貨' ? 'bg-amber-100 text-amber-700' :
                            s.shippingStatus === '已發貨' ? 'bg-blue-100 text-blue-700' :
                            'bg-slate-100 text-slate-600'
                          }`}>{s.shippingStatus}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
          )}

          {activeTab === 'products' && (
            productTableData.length === 0
              ? <EmptyState label="無商品數據" />
              : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                    <tr>
                      {['#', '商品名稱', 'SKU', '代理商', '庫存', '已售量', '銷售收入', '利潤', '成本', '零售價'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {productTableData.map((p, i) => (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 text-slate-400 font-mono text-xs">{i + 1}</td>
                        <td className="px-4 py-3 font-medium">{p.name}</td>
                        <td className="px-4 py-3 font-mono text-slate-400 text-xs">{p.sku || '-'}</td>
                        <td className="px-4 py-3 text-slate-500">{p.agentName}</td>
                        <td className="px-4 py-3">
                          <span className={`font-bold ${p.stock < SEARCH_CONFIG.dashboard.lowStockThreshold ? 'text-red-600' : 'text-slate-900'}`}>{p.stock}</span>
                          {p.stock < SEARCH_CONFIG.dashboard.lowStockThreshold && <span className="ml-1 text-[9px] bg-red-100 text-red-600 px-1 rounded">低庫存</span>}
                        </td>
                        <td className="px-4 py-3 font-mono text-center">{p.totalSold}</td>
                        <td className="px-4 py-3 font-bold">${p.revenue.toLocaleString()}</td>
                        <td className="px-4 py-3 font-bold text-green-600">+${p.profit.toLocaleString()}</td>
                        <td className="px-4 py-3 text-slate-400">${p.distributorPrice}</td>
                        <td className="px-4 py-3 text-slate-600">${p.sellingPrice}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
          )}

          {activeTab === 'customers' && (
            customerTableData.length === 0
              ? <EmptyState label="無客戶數據" />
              : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                    <tr>
                      {['#', '客戶名稱', '分類', '電話', '累計消費', '訂單數', '平均客單價'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {customerTableData.map((c, i) => (
                      <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 text-slate-400 font-mono text-xs">{i + 1}</td>
                        <td className="px-4 py-3 font-medium">{c.name}</td>
                        <td className="px-4 py-3"><Badge variant="secondary" className="text-[10px]">{c.category}</Badge></td>
                        <td className="px-4 py-3 text-slate-500 font-mono text-xs">{c.phone || '-'}</td>
                        <td className="px-4 py-3 font-bold text-blue-600">${c.totalSpent.toLocaleString()}</td>
                        <td className="px-4 py-3 font-mono text-center">{c.orderCount}</td>
                        <td className="px-4 py-3 font-bold">${Math.round(c.avgOrder).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
          )}

          {activeTab === 'agents' && (
            agentTableData.length === 0
              ? <EmptyState label="無代理商數據" />
              : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                    <tr>
                      {['#', '代理商', '等級', '區域', '銷售額', '利潤', '訂單數'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {agentTableData.map((a, i) => (
                      <tr key={a.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 text-slate-400 font-mono text-xs">{i + 1}</td>
                        <td className="px-4 py-3 font-medium">{a.name}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            a.level === 'VIP' ? 'bg-purple-100 text-purple-700' :
                            a.level === '總代' ? 'bg-blue-100 text-blue-700' :
                            'bg-slate-100 text-slate-600'
                          }`}>{a.level || '一般'}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{a.region || '-'}</td>
                        <td className="px-4 py-3 font-bold">${a.revenue.toLocaleString()}</td>
                        <td className="px-4 py-3 font-bold text-green-600">+${a.profit.toLocaleString()}</td>
                        <td className="px-4 py-3 font-mono text-center">{a.orderCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
          )}
        </div>

        <div className="px-4 py-3 border-t bg-slate-50/50 text-xs text-slate-400 font-medium flex items-center justify-between">
          <span>
            {activeTab === 'sales' && `顯示 ${Math.min(300, salesTableData.length)} / ${salesTableData.length} 筆`}
            {activeTab === 'products' && `${productTableData.length} 項商品`}
            {activeTab === 'customers' && `${customerTableData.length} 位客戶`}
            {activeTab === 'agents' && `${agentTableData.length} 位代理商`}
          </span>
          <button onClick={handleExportCurrentTab} disabled={exportState === 'exporting' || exportCooldown.isBlocked} className="flex items-center gap-1 text-accent hover:underline font-bold text-[10px] disabled:opacity-40">
            <FileText className="h-3 w-3" /> 匯出此表格
          </button>
        </div>
      </Card>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-slate-300">
      <FileSpreadsheet className="h-12 w-12 mb-3" />
      <p className="text-sm font-medium text-slate-400">{label}</p>
    </div>
  );
}
