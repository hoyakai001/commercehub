import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Product, Agent, Sale, Customer } from '../types';
import { SEARCH_CONFIG } from '../config/searchConfig';
import { filterSalesByDateRange } from '../services/searchService';
import { DollarSign, Package, Users, TrendingUp, Download, ArrowUpRight, ArrowDownRight, ShoppingBag, AlertCircle, Calendar, CheckCircle2, ArrowRight, ClipboardList, Bug } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exportFullReport } from '../lib/exportUtils';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell, PieChart, Pie } from 'recharts';
import { format, startOfDay, endOfDay, isWithinInterval, parseISO } from 'date-fns';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { getServerNow } from '../lib/serverTime';
import { getPresetRange, type DatePreset } from '../lib/datePresets';

interface DashboardProps {
  products: Product[];
  agents: Agent[];
  sales: Sale[];
  customers: Customer[];
  logs?: any[];
  errorLogs?: any[];
  onNavigate?: (tab: string) => void;
  isAdmin?: boolean;
}

export default function Dashboard({ products, agents, sales, customers, logs = [], errorLogs = [], onNavigate, isAdmin = false }: DashboardProps) {
  const [dateRange, setDateRange] = useState<DatePreset | 'all' | 'custom'>('all');
  const [startDate, setStartDate] = useState(format(getServerNow(), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(getServerNow(), 'yyyy-MM-dd'));

  // Preset click: sync BOTH the active-button state AND the date inputs
  const handlePreset = (preset: DatePreset) => {
    const { start, end } = getPresetRange(preset);
    setDateRange(preset);
    setStartDate(format(start, 'yyyy-MM-dd'));
    setEndDate(format(end, 'yyyy-MM-dd'));
  };

  const getFilteredSales = () => {
    if (dateRange === 'all') return sales;
    return filterSalesByDateRange(sales, startDate, endDate);
  };

  const filteredSales = getFilteredSales();
  const totalSales = filteredSales.reduce((acc, sale) => acc + sale.totalPrice, 0);
  const totalCost = filteredSales.reduce((acc, sale) => acc + (sale.distributorPrice * sale.quantity) + (sale.shippingFeeType === '賣家付' ? sale.shippingFee : 0), 0);
  const totalProfit = totalSales - totalCost;
  const totalOrders = new Set(filteredSales.map(s => s.orderId || s.id)).size;

  // Reconciliation (對帳)
  const pendingShipping = filteredSales.filter(s => s.shippingStatus === '待發貨').length;
  const completedOrders = filteredSales.filter(s => s.shippingStatus === '已送達' || s.shippingStatus === '無須發貨').length;
  
  const totalStock = products.reduce((acc, product) => acc + product.stock, 0);
  const lowStockCount = products.filter(p => p.stock < SEARCH_CONFIG.dashboard.lowStockThreshold).length;

  // Prepare chart data for Sales Trend
  const salesByDate = filteredSales.reduce((acc: any, sale) => {
    const date = format(new Date(sale.saleDate), 'MM/dd');
    if (!acc[date]) acc[date] = { date, sales: 0, profit: 0 };
    acc[date].sales += sale.totalPrice;
    acc[date].profit += (sale.totalPrice - (sale.distributorPrice * sale.quantity));
    return acc;
  }, {});

  const chartData = Object.values(salesByDate).sort((a: any, b: any) => a.date.localeCompare(b.date)).slice(-SEARCH_CONFIG.dashboard.chartDays);

  // Top Selling Products
  const productSales = sales.reduce((acc: any, sale) => {
    if (!acc[sale.productId]) acc[sale.productId] = { name: sale.productName, qty: 0, revenue: 0 };
    acc[sale.productId].qty += sale.quantity;
    acc[sale.productId].revenue += sale.totalPrice;
    return acc;
  }, {});

  const topProducts = Object.values(productSales)
    .sort((a: any, b: any) => b.qty - a.qty)
    .slice(0, SEARCH_CONFIG.dashboard.topProductsLimit);

  // Agent Performance
  const agentPerformance = agents.map(agent => {
    const agentSales = sales.filter(s => s.agentId === agent.id);
    return {
      name: agent.name,
      revenue: agentSales.reduce((sum, s) => sum + s.totalPrice, 0),
      qty: agentSales.reduce((sum, s) => sum + s.quantity, 0)
    };
  }).sort((a, b) => b.revenue - a.revenue).slice(0, SEARCH_CONFIG.dashboard.topAgentsLimit);

  // Prepare chart data for Inventory Distribution
  const inventoryData = products.slice(0, SEARCH_CONFIG.dashboard.inventoryPreviewLimit).map(p => ({
    name: p.name.length > SEARCH_CONFIG.dashboard.inventoryNameMaxLength
      ? p.name.substring(0, SEARCH_CONFIG.dashboard.inventoryNameMaxLength) + '...'
      : p.name,
    stock: p.stock
  }));

  const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  const channelData = Object.entries(
    filteredSales.reduce((acc, sale) => {
      const channel = sale.channel || '實體';
      acc[channel] = (acc[channel] || 0) + sale.totalPrice;
      return acc;
    }, {} as Record<string, number>)
  ).map(([name, value]) => ({ name, value }));

  const customerCategoryData = Object.entries(
    customers.reduce((acc, customer) => {
      const category = customer.category || '散戶';
      acc[category] = (acc[category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>)
  ).map(([name, value]) => ({ name, value }));

  const todayStr = (dateRange === 'custom' || (dateRange !== 'all' && startDate !== endDate))
    ? `${startDate} ~ ${endDate}`
    : format(getServerNow(), 'yyyy年MM月dd日');

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-text-main">控制台總覽</h2>
          <p className="text-text-muted">{todayStr} | 即時監控庫存、銷售與利潤</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex bg-sidebar-bg p-1 rounded-lg border border-border-natural">
            <Button
              variant={dateRange === 'today' ? 'default' : 'ghost'}
              size="sm"
              className="text-xs h-8"
              onClick={() => handlePreset('today')}
            >今日</Button>
            <Button
              variant={dateRange === 'yesterday' ? 'default' : 'ghost'}
              size="sm"
              className="text-xs h-8"
              onClick={() => handlePreset('yesterday')}
            >昨日</Button>
            <Button
              variant={dateRange === 'week' ? 'default' : 'ghost'}
              size="sm"
              className="text-xs h-8"
              onClick={() => handlePreset('week')}
            >本週</Button>
            <Button
              variant={dateRange === 'month' ? 'default' : 'ghost'}
              size="sm"
              className="text-xs h-8"
              onClick={() => handlePreset('month')}
            >本月</Button>
            <Button
              variant={dateRange === 'all' ? 'default' : 'ghost'}
              size="sm"
              className="text-xs h-8"
              onClick={() => setDateRange('all')}
            >全部</Button>
          </div>
          <div className="flex items-center gap-2 bg-sidebar-bg p-1 rounded-lg border border-border-natural">
            <span className="text-[10px] text-text-muted px-2">自定義範圍:</span>
            <div className="flex items-center gap-1">
              <Input 
                type="date" 
                className="h-7 w-32 text-xs border-none bg-transparent focus-visible:ring-0" 
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setDateRange('custom');
                }}
              />
              <span className="text-text-muted text-xs">-</span>
              <Input 
                type="date" 
                className="h-7 w-32 text-xs border-none bg-transparent focus-visible:ring-0" 
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setDateRange('custom');
                }}
              />
            </div>
          </div>
          <Button onClick={() => exportFullReport(products, agents, sales, customers)} className="btn-natural">
            <Download className="mr-2 h-4 w-4" /> 整合報表匯出
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-none shadow-sm bg-white overflow-hidden group">
          <CardContent className="p-6 relative">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-text-muted uppercase tracking-wider">總銷售額</p>
                <h3 className="text-2xl font-black text-text-main mt-1">${totalSales.toLocaleString()}</h3>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-accent/10 flex items-center justify-center text-accent group-hover:scale-110 transition-transform">
                <DollarSign className="h-6 w-6" />
              </div>
            </div>
            <div className="mt-4 flex items-center text-[10px] text-green-600 font-bold">
              <TrendingUp className="mr-1 h-3 w-3" />
              <span>訂單數: {totalOrders}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-white overflow-hidden group">
          <CardContent className="p-6 relative">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-text-muted uppercase tracking-wider">總利潤</p>
                <h3 className="text-2xl font-black text-accent mt-1">${totalProfit.toLocaleString()}</h3>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-green-50 flex items-center justify-center text-green-600 group-hover:scale-110 transition-transform">
                <TrendingUp className="h-6 w-6" />
              </div>
            </div>
            <div className="mt-4 flex items-center text-[10px] text-text-muted font-bold">
              <ArrowRight className="mr-1 h-3 w-3" />
              <span>毛利率: {totalSales > 0 ? ((totalProfit / totalSales) * 100).toFixed(1) : 0}%</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-white overflow-hidden group">
          <CardContent className="p-6 relative">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-text-muted uppercase tracking-wider">待處理對帳</p>
                <h3 className="text-2xl font-black text-orange-500 mt-1">{pendingShipping} 筆</h3>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-orange-50 flex items-center justify-center text-orange-500 group-hover:scale-110 transition-transform">
                <AlertCircle className="h-6 w-6" />
              </div>
            </div>
            <div className="mt-4 flex items-center text-[10px] text-orange-600 font-bold">
              <span>待發貨訂單</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-white overflow-hidden group">
          <CardContent className="p-6 relative">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-text-muted uppercase tracking-wider">已完成對帳</p>
                <h3 className="text-2xl font-black text-blue-500 mt-1">{completedOrders} 筆</h3>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-500 group-hover:scale-110 transition-transform">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            </div>
            <div className="mt-4 flex items-center text-[10px] text-blue-600 font-bold">
              <span>已送達/無須發貨</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {isAdmin && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-none shadow-sm bg-slate-900 overflow-hidden group">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center text-white">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">今日操作日誌</p>
                  <h4 className="text-lg font-black text-white">
                    {logs.filter(l => {
                      const d = l.createdAt?.toDate?.() || new Date(l.createdAt);
                      return d >= startOfDay(getServerNow());
                    }).length} 筆紀錄
                  </h4>
                </div>
              </div>
              <Button variant="ghost" size="sm" className="text-slate-400 hover:text-white hover:bg-white/5 text-[10px] font-bold" onClick={() => onNavigate?.('logs')}>
                查看日誌 <ArrowRight className="ml-1 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-red-600 overflow-hidden group">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-xl bg-white/20 flex items-center justify-center text-white">
                  <Bug className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-red-100 uppercase tracking-widest">今日發生錯誤</p>
                  <h4 className="text-lg font-black text-white">
                    {errorLogs.filter(l => {
                      const d = l.createdAt?.toDate?.() || new Date(l.createdAt);
                      return d >= startOfDay(getServerNow());
                    }).length} 筆異常
                  </h4>
                </div>
              </div>
              <Button variant="ghost" size="sm" className="text-red-100 hover:text-white hover:bg-white/10 text-[10px] font-bold" onClick={() => onNavigate?.('debug')}>
                除錯面板 <ArrowRight className="ml-1 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="card-natural">
          <CardHeader>
            <CardTitle className="text-sm font-bold text-text-muted uppercase tracking-wider">銷售通路分佈 (金額)</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: number) => [`$${value.toLocaleString()}`, '銷售額']}
                />
                <Bar dataKey="value" fill="#8b5cf6" radius={[4, 4, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="card-natural">
          <CardHeader>
            <CardTitle className="text-sm font-bold text-text-muted uppercase tracking-wider">客戶類別分佈 (人數)</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={customerCategoryData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: number) => [`${value} 人`, '客戶數']}
                />
                <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="card-natural">
          <CardHeader>
            <CardTitle className="text-lg">銷售趨勢分析</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                />
                <Line type="monotone" dataKey="sales" name="銷售額" stroke="#2563eb" strokeWidth={3} dot={{ r: 4, fill: '#2563eb' }} activeDot={{ r: 6 }} />
                <Line type="monotone" dataKey="profit" name="利潤" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981' }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <div className="grid gap-6">
          <Card className="card-natural">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold uppercase tracking-wider text-text-muted">熱銷排行榜</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {topProducts.map((p: any, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-500">
                        {i + 1}
                      </div>
                      <span className="text-sm font-medium">{p.name}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold">{p.qty} 件</div>
                      <div className="text-[10px] text-text-muted">${p.revenue.toLocaleString()}</div>
                    </div>
                  </div>
                ))}
                {topProducts.length === 0 && <p className="text-center py-4 text-xs text-text-muted">尚無銷售數據</p>}
              </div>
            </CardContent>
          </Card>

          <Card className="card-natural">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold uppercase tracking-wider text-text-muted">代理商績效榜</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {agentPerformance.map((a, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center text-[10px] font-bold text-accent">
                        {i + 1}
                      </div>
                      <span className="text-sm font-medium">{a.name}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-accent">${a.revenue.toLocaleString()}</div>
                      <div className="text-[10px] text-text-muted">{a.qty} 筆成交</div>
                    </div>
                  </div>
                ))}
                {agentPerformance.length === 0 && <p className="text-center py-4 text-xs text-text-muted">尚無代理數據</p>}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="card-natural">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg">近期銷售紀錄 (最近 50 筆)</CardTitle>
            <CardDescription>即時監控最新成交動態</CardDescription>
          </div>
          <Button variant="ghost" size="sm" className="text-accent font-bold">查看全部</Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="border-b border-border-natural text-left">
                  <th className="pb-3 text-xs font-bold uppercase tracking-wider text-text-muted">日期</th>
                  <th className="pb-3 text-xs font-bold uppercase tracking-wider text-text-muted">產品名稱</th>
                  <th className="pb-3 text-xs font-bold uppercase tracking-wider text-text-muted">代理商</th>
                  <th className="pb-3 text-right text-xs font-bold uppercase tracking-wider text-text-muted">數量</th>
                  <th className="pb-3 text-right text-xs font-bold uppercase tracking-wider text-text-muted">總金額</th>
                  <th className="pb-3 text-right text-xs font-bold uppercase tracking-wider text-text-muted">利潤</th>
                  <th className="pb-3 text-center text-xs font-bold uppercase tracking-wider text-text-muted">狀態</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-natural">
                {filteredSales.slice(0, SEARCH_CONFIG.dashboard.recentSalesLimit).map((sale) => {
                  const profit = sale.totalPrice - (sale.distributorPrice * sale.quantity);
                  return (
                    <tr key={sale.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-4 text-sm text-text-muted">
                        <div>{format(new Date(sale.saleDate), 'MM/dd HH:mm')}</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className="text-[9px] bg-slate-100 px-1 rounded">{sale.channel || '實體'}</span>
                          <span className={`text-[9px] px-1 rounded ${
                            sale.shippingStatus === '待發貨' ? 'bg-yellow-100 text-yellow-700' :
                            sale.shippingStatus === '已發貨' ? 'bg-blue-100 text-blue-700' :
                            sale.shippingStatus === '已送達' ? 'bg-green-100 text-green-700' :
                            'bg-slate-100 text-slate-700'
                          }`}>{sale.shippingStatus || '無須發貨'}</span>
                        </div>
                      </td>
                      <td className="py-4 font-medium">{sale.productName}</td>
                      <td className="py-4 text-sm">{sale.agentName || '-'}</td>
                      <td className="py-4 text-right font-mono">{sale.quantity}</td>
                      <td className="py-4 text-right font-bold">${sale.totalPrice.toLocaleString()}</td>
                      <td className="py-4 text-right font-bold text-green-600">+${profit.toLocaleString()}</td>
                      <td className="py-4 text-center">
                        <span className="badge-success">已完成</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
