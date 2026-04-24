/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy, getDocFromServer, doc, getDoc, limit, getDocs } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Product, Agent, Sale, Customer, OperationType, UserProfile } from './types';
import { handleFirestoreError } from './lib/firestoreUtils';
import { LayoutDashboard, Package, Users, ShoppingCart, UserCircle, AlertCircle, Database, ShieldCheck, Download, Trash2, History, PieChart, Key, Mail, ClipboardList, Bug, RefreshCw as ResetIcon, LogIn } from 'lucide-react';
import { format, subDays, startOfDay, endOfDay, parseISO, isWithinInterval, startOfMonth } from 'date-fns';
import Dashboard from './components/Dashboard';
import ProductList from './components/ProductList';
import AgentList from './components/AgentList';
import SaleList from './components/SaleList';
import CustomerList from './components/CustomerList';
import { downloadBackup } from './lib/exportUtils';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Settings, ShieldAlert, RefreshCw } from 'lucide-react';
import { productService, saleService, customerService, agentService, backupService, userProfileService } from './services/firestoreService';
import { maintenanceModule } from './modules/maintenanceModule';
import { reportEngine } from './services/reportEngine';
import { excelService } from './services/excelService';
import { dashboardModule } from './modules/dashboardModule';
import { authService } from './services/authService';
import { logService } from './services/logService';
import { deletionService } from './services/deletionService';
import { LogPage } from './components/LogPage';
import DebugDashboard from './components/DebugDashboard';
import DebugLogPanel from './components/DebugLogPanel';
import ReportPage from './components/ReportPage';
import SubscriptionLock from './components/SubscriptionLock';
import AdminPanel from './components/AdminPanel';
import MFASetup from './components/MFASetup';
import ChangePasswordPanel from './components/ChangePasswordPanel';
import SubscriptionStatus from './components/SubscriptionStatus';
import { useSubscription } from './hooks/useSubscription';
import { useGate } from './hooks/useGate';
import { useDevControl, isAdminFinal, applyDevMock } from './lib/devControl';
import { useAccess, ADMIN_ONLY_TABS } from './hooks/useAccess';
import { normalizeUser } from './lib/normalizeUser';
import { ENV } from './config/env';
import { getServerNow } from './lib/serverTime';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [errorLogs, setErrorLogs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'sales' | 'products' | 'customers' | 'agents' | 'reports' | 'system' | 'trash' | 'logs' | 'debug' | 'admin' | 'security'>('dashboard');
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  
  // Auth Form State
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [uname, setUname] = useState('');
  const [authError, setAuthError] = useState('');
  
  const [backupStartDate, setBackupStartDate] = useState(() => format(subDays(getServerNow(), 30), 'yyyy-MM-dd'));
  const [backupEndDate, setBackupEndDate] = useState(() => format(getServerNow(), 'yyyy-MM-dd'));

  const [deleteStartDate, setDeleteStartDate] = useState(() => format(subDays(getServerNow(), 90), 'yyyy-MM-dd'));
  const [deleteEndDate, setDeleteEndDate] = useState(() => format(subDays(getServerNow(), 30), 'yyyy-MM-dd'));
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [isMaintenanceRunning, setIsMaintenanceRunning] = useState(false);
  const [maintenanceBackups, setMaintenanceBackups] = useState<any[]>([]);

  const devControl = useDevControl();
  const effectiveProfile = applyDevMock(userProfile, devControl.state);
  const appUser = effectiveProfile ? normalizeUser(effectiveProfile) : null;
  const subscription = useSubscription(appUser);
  const access = useAccess(appUser, devControl.state);
  const gate = useGate(loading, user, subscription);

  // Route guard: non-admin attempting to view an admin-only tab is redirected to dashboard
  useEffect(() => {
    if (!access.isAdmin && ADMIN_ONLY_TABS.has(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [activeTab, access.isAdmin]);

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      console.log('Auth state changed. User:', firebaseUser?.email);
      setUser(firebaseUser);

      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }

      if (firebaseUser) {
        // Real-time listener: auto-unblocks pending user when admin approves
        profileUnsub = userProfileService.subscribeById(firebaseUser.uid, (profile) => {
          setUserProfile(profile as any);
          setLoading(false);
        });
      } else {
        setUserProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      profileUnsub?.();
    };
  }, []);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      if (authMode === 'login') {
        await authService.loginWithEmail(email, password);
      } else if (authMode === 'signup') {
        if (!uname) {
          setAuthError('請輸入姓名');
          return;
        }
        await authService.registerWithEmail(email, password, uname);
      } else {
        await authService.resetPassword(email);
        alert('重設密碼信件已寄出');
        setAuthMode('login');
      }
    } catch (error: any) {
      setAuthError(error.message);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await authService.loginWithGoogle();
    } catch (error: any) {
      setAuthError(error.message);
    }
  };

  const handleLogout = async () => {
    await authService.logout();
    setActiveTab('dashboard');
  };

  const [testCol, setTestCol] = useState('products');
  const [testId, setTestId] = useState('');

  const handleTestDelete = async () => {
    if (!testId || !testCol) {
      alert('請輸入集合名稱與文件 ID');
      return;
    }
    const success = await deletionService.testDelete(testCol, testId);
    if (success) {
      alert(`[測試刪除成功] 已從 ${testCol} 永久移除 ${testId}`);
    } else {
      alert('[測試刪除失敗] 請檢查 Console Log 以獲取詳細資訊');
    }
  };

  useEffect(() => {
    if (!user || activeTab !== 'system') return;
    
    const fetchBackups = async () => {
      const q = query(collection(db, 'backups'), orderBy('createdAt', 'desc'), limit(5));
      const snap = await getDocs(q);
      setMaintenanceBackups(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    };
    
    fetchBackups();
  }, [user, activeTab]);

  const handleRunMaintenance = async () => {
    if (!confirm('確定要執行全面系統維運嗎？這將會自動備份並清理舊數據。')) return;
    setIsMaintenanceRunning(true);
    const result = await maintenanceModule.runMaintenance();
    setIsMaintenanceRunning(false);
    
    alert(`維運完成！\n清理舊訂單：${result.oldOrders} 筆\n清理重複項：${result.duplicates} 筆`);
  };

  const handleRestore = async (id: string) => {
    if (!confirm('警告：還原備份將會清空當前所有資料！確定要繼續嗎？')) return;
    // Note: Restore logic is in maintenanceModule but needs careful implementation for UI
    alert('還原功能目前僅限管理員手動觸發，請聯繫技術支援。');
  };

  const handleFullReportExport = () => {
    const salesReport: any = reportEngine.generateReport('sales', sales);
    const productReport: any = reportEngine.generateReport('product', products, { sales });
    const customerReport: any = reportEngine.generateReport('customer', customers, { sales });

    excelService.exportMultiSheet({
      '銷售總覽': [salesReport],
      '銷售明細': salesReport.data || [],
      '商品分析': productReport,
      '客戶價值': customerReport
    }, 'FullSystemReport');
  };

  const handleBackup = (type: 'full' | 'period' = 'full') => {
    let filteredSales = sales;
    let filteredProducts = products;
    let filteredCustomers = customers;
    let filteredAgents = agents;

    if (type === 'period') {
      const start = startOfDay(parseISO(backupStartDate));
      const end = endOfDay(parseISO(backupEndDate));
      
      const isWithin = (dateStr: string | any) => {
        if (!dateStr) return false;
        const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr.toDate?.() || new Date(dateStr);
        return isWithinInterval(date, { start, end });
      };

      filteredSales = sales.filter(s => isWithin(s.saleDate));
      // For products/customers/agents, we usually want them all in a backup for context, 
      // but if the user wants a "complete" backup of a period, we filter them by createdAt if available.
      filteredProducts = products.filter(p => isWithin(p.createdAt));
      filteredCustomers = customers.filter(c => isWithin(c.createdAt));
      filteredAgents = agents.filter(a => isWithin(a.createdAt));
    }

    const backupData = {
      products: filteredProducts,
      agents: filteredAgents,
      sales: filteredSales,
      customers: filteredCustomers,
      backupDate: getServerNow().toISOString(),
      backupType: type,
      period: type === 'period' ? { start: backupStartDate, end: backupEndDate } : 'all',
      metadata: {
        totalSales: filteredSales.length,
        totalProducts: filteredProducts.length,
        totalCustomers: filteredCustomers.length,
        totalAgents: filteredAgents.length,
        generatedBy: user?.email
      },
      version: '1.3'
    };
    downloadBackup(backupData);
  };

  const handleDeleteHistory = async () => {
    setIsDeleting(true);
    const start = startOfDay(parseISO(deleteStartDate));
    const end = endOfDay(parseISO(deleteEndDate));

    const isWithin = (dateStr: string | any) => {
      if (!dateStr) return false;
      const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr.toDate?.() || new Date(dateStr);
      return isWithinInterval(date, { start, end });
    };

    const salesToDelete = sales.filter(s => isWithin(s.saleDate));
    const idsToDelete = salesToDelete.map(s => s.id!).filter(Boolean);
    
    if (idsToDelete.length === 0) {
      alert('所選範圍內無可刪除的銷售數據。');
      setIsDeleting(false);
      return;
    }

    try {
      const result = await saleService.deleteMultiple(idsToDelete);
      if (result.success) {
        alert(`成功刪除 ${result.count} 筆歷史銷售數據。`);
        setIsDeleteConfirmOpen(false);
        setIsDeleteDialogOpen(false);
      } else {
        alert('刪除失敗，部分項目可能無法移除。');
      }
    } catch (error) {
      console.error('Delete history error:', error);
      alert('刪除失敗，請檢查權限及連線。');
    } finally {
      setIsDeleting(false);
    }
  };

  const setBackupPeriod = (days: number | 'month') => {
    const end = getServerNow();
    let start: Date;
    if (days === 'month') {
      start = startOfMonth(end);
    } else {
      start = subDays(end, days);
    }
    setBackupStartDate(format(start, 'yyyy-MM-dd'));
    setBackupEndDate(format(end, 'yyyy-MM-dd'));
  };

  useEffect(() => {
    if (!user) return;

    const unsubProducts = productService.subscribe(setProducts, { includeDeleted: false });
    const unsubAgents = agentService.subscribe(setAgents, { includeDeleted: false });
    const unsubCustomers = customerService.subscribe(setCustomers, { includeDeleted: false });
    const unsubSales = saleService.subscribe(setSales, { orderField: 'saleDate', includeDeleted: false });
    
    // Logs and Errors (Last 100)
    const qLogs = query(collection(db, 'logs'), orderBy('createdAt', 'desc'), limit(100));
    const unsubLogs = onSnapshot(qLogs, (snap) => setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() }))));

    const qErrors = query(collection(db, 'error_logs'), orderBy('createdAt', 'desc'), limit(100));
    const unsubErrors = onSnapshot(qErrors, (snap) => setErrorLogs(snap.docs.map(d => ({ id: d.id, ...d.data() }))));

    return () => {
      unsubProducts();
      unsubAgents();
      unsubCustomers();
      unsubSales();
      unsubLogs();
      unsubErrors();
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setIsConnected(null);
      return;
    }
    const testRef = doc(db, 'test', 'connection');
    getDoc(testRef).then(() => setIsConnected(true)).catch(() => setIsConnected(false));
  }, [user]);

  // ── Gate: single choke point — all interception decisions live in useGate ──
  if (gate.stage === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-screen bg-bg-warm">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div>
      </div>
    );
  }

  if (gate.stage === 'locked') {
    return (
      <SubscriptionLock
        reason={gate.reason}
        userName={appUser?.displayName || user?.email || undefined}
      />
    );
  }

  if (gate.stage === 'unauthenticated') {
    const isReset = authMode === 'reset';
    const isSignup = authMode === 'signup';
    const isLogin = authMode === 'login';

    return (
      <div className="flex items-center justify-center min-h-screen bg-bg-warm p-4">
        <Card className="w-full max-w-md card-natural shadow-xl">
          {/* Header */}
          <CardHeader className="text-center pb-2">
            <div className="flex items-center justify-center gap-2 mb-2">
              <div className="bg-accent p-2 rounded-xl shadow-lg shadow-accent/20">
                <Package className="text-white h-5 w-5" />
              </div>
              <CardTitle className="text-2xl font-black text-accent tracking-tighter">{ENV.appTitle}</CardTitle>
            </div>
            <CardDescription className="text-text-muted font-bold text-xs uppercase tracking-widest">
              {isSignup ? '建立您的專屬帳號' : isReset ? '重設登入密碼' : '歡迎回來'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pb-6">

            {/* ══ 區塊一：Email 表單 ══ */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-widest text-text-muted px-1 flex items-center gap-1.5">
                <Mail className="h-3 w-3" />
                {isSignup ? '填寫帳號資料' : isReset ? '輸入您的信箱' : '帳號登入'}
              </p>
              <div className="p-4 rounded-2xl border border-border-natural bg-slate-50/60 space-y-3">
                <form onSubmit={handleEmailAuth} className="space-y-3" noValidate>
                  {isSignup && (
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold text-text-muted ml-0.5">您的姓名</Label>
                      <div className="relative">
                        <UserCircle className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          placeholder="例：王小明"
                          className="pl-10 h-11 rounded-xl border-border-natural bg-white"
                          value={uname}
                          onChange={(e) => { setUname(e.target.value); setAuthError(''); }}
                          required
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-[10px] font-bold text-text-muted ml-0.5">電子信箱</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <Input
                        placeholder="your@email.com"
                        type="email"
                        className={`pl-10 h-11 rounded-xl bg-white ${authError ? 'border-red-300 focus-visible:ring-red-300' : 'border-border-natural'}`}
                        value={email}
                        onChange={(e) => { setEmail(e.target.value); setAuthError(''); }}
                        required
                      />
                    </div>
                  </div>

                  {!isReset && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label className="text-[10px] font-bold text-text-muted ml-0.5">密碼</Label>
                        {isLogin && (
                          <button
                            type="button"
                            onClick={() => { setAuthMode('reset'); setAuthError(''); }}
                            className="text-[10px] font-bold text-text-muted hover:text-accent hover:underline transition-colors"
                          >
                            忘記密碼？
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          placeholder={isSignup ? '至少 6 個字元' : '請輸入密碼'}
                          type="password"
                          className={`pl-10 h-11 rounded-xl bg-white ${authError ? 'border-red-300 focus-visible:ring-red-300' : 'border-border-natural'}`}
                          value={password}
                          onChange={(e) => { setPassword(e.target.value); setAuthError(''); }}
                          required
                        />
                      </div>
                    </div>
                  )}

                  {/* 錯誤訊息 */}
                  {authError && (
                    <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-xl animate-in fade-in slide-in-from-top-1 duration-200">
                      <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                      <span className="text-xs font-bold text-red-600 leading-relaxed">{authError}</span>
                    </div>
                  )}

                  <Button type="submit" className="w-full h-11 text-sm font-black rounded-xl btn-natural shadow-md shadow-accent/20">
                    {isSignup ? '建立帳號' : isReset ? '寄送重設連結' : '登入'}
                  </Button>
                </form>

                {/* 返回登入（signup / reset 模式） */}
                {(isSignup || isReset) && (
                  <button
                    onClick={() => { setAuthMode('login'); setAuthError(''); }}
                    className="w-full text-xs font-bold text-text-muted hover:text-accent hover:underline text-center transition-colors pt-1"
                  >
                    ← 返回登入
                  </button>
                )}
              </div>
            </div>

            {/* ══ 區塊二：醒目註冊入口（只在登入模式顯示）══ */}
            {isLogin && (
              <div
                className="flex items-center justify-between p-4 rounded-2xl border-2 border-accent/20 bg-accent/5 cursor-pointer hover:bg-accent/10 hover:border-accent/40 transition-all group"
                onClick={() => { setAuthMode('signup'); setAuthError(''); }}
                role="button"
              >
                <div>
                  <p className="text-xs font-black text-accent">還沒有帳號？</p>
                  <p className="text-[10px] text-text-muted font-medium mt-0.5">免費註冊，立即開始使用系統</p>
                </div>
                <div className="bg-accent text-white text-xs font-black px-4 py-2 rounded-xl shadow-md shadow-accent/30 group-hover:shadow-accent/50 transition-shadow whitespace-nowrap">
                  立即註冊 →
                </div>
              </div>
            )}

            {/* ══ 區塊三：Google 快速登入（reset 模式隱藏）══ */}
            {!isReset && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-text-muted px-1 flex items-center gap-1.5">
                  <LogIn className="h-3 w-3" />
                  快速登入
                </p>
                <div className="p-3 rounded-2xl border border-border-natural bg-slate-50/60">
                  <Button
                    type="button"
                    onClick={handleGoogleLogin}
                    variant="outline"
                    className="w-full h-11 text-sm font-black rounded-xl border-border-natural text-slate-700 hover:bg-white hover:border-accent/40 hover:text-accent transition-colors"
                  >
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    使用 Google 帳號{isSignup ? '註冊' : '登入'}
                  </Button>
                </div>
              </div>
            )}

            <p className="text-[10px] text-center text-text-muted font-mono opacity-40">
              技術支援：{ENV.supportContact}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const navItems = [
    { id: 'dashboard', label: '總覽儀表板', icon: LayoutDashboard },
    { id: 'sales',     label: '銷售分析',   icon: ShoppingCart },
    { id: 'products',  label: '產品資料庫', icon: Package },
    { id: 'customers', label: '客戶資料庫', icon: UserCircle },
    { id: 'agents',    label: '代理商管理', icon: Users },
    { id: 'reports',   label: '報表分析',   icon: PieChart },
    { id: 'security',  label: '帳號安全',   icon: ShieldCheck },
    { id: 'system',    label: '系統維護',   icon: Database },
    { id: 'logs',      label: '操作日誌',   icon: ClipboardList },
    { id: 'admin',     label: '帳號管理',   icon: ShieldCheck },
    { id: 'debug',     label: '除錯面板',   icon: Bug },
  ].filter(item => access.canAccessTab(item.id));

  return (
    <div className="flex min-h-screen bg-bg-warm font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-sidebar-bg border-r border-border-natural flex flex-col sticky top-0 h-screen shrink-0 shadow-sm">
        <div className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-accent p-2 rounded-xl shadow-lg shadow-accent/20">
              <Package className="text-white h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">創易管理</span>
          </div>
          <div className={`w-2 h-2 rounded-full ${isConnected === true ? 'bg-green-500' : isConnected === false ? 'bg-red-500' : 'bg-gray-300'} shadow-sm`} title={isConnected === true ? '已連線' : '連線中或失敗'} />
        </div>
        
        <div className="px-4 mb-6">
        </div>
        
        <nav className="flex-1 px-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center px-4 py-2.5 rounded-xl font-medium transition-all duration-200 group ${
                activeTab === item.id 
                  ? 'bg-accent text-white shadow-md shadow-accent/20' 
                  : 'text-slate-600 hover:bg-slate-50 hover:text-accent'
              }`}
            >
              <item.icon className={`mr-3 h-5 w-5 transition-colors ${activeTab === item.id ? 'text-white' : 'text-slate-400 group-hover:text-accent'}`} />
              <span className="text-sm">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 mt-auto border-t border-border-natural bg-slate-50/50">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-white border border-border-natural shadow-sm mb-3">
            <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent font-bold text-sm shrink-0">
              {user.displayName?.[0] || user.email?.[0] || 'U'}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-slate-900 truncate">{user.displayName || '未設定名稱'}</p>
              <p className="text-[10px] text-slate-500 truncate">{user.email}</p>
              <p className="text-[8px] font-black text-accent uppercase leading-none mt-1">{access.roleLabel}</p>
            </div>
          </div>
          <SubscriptionStatus subscription={subscription} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" className="h-8 text-[10px] font-bold text-slate-600 hover:bg-white hover:text-accent border border-transparent hover:border-border-natural rounded-lg" onClick={handleGoogleLogin}>
              切換帳號
            </Button>
            <Button variant="ghost" className="h-8 text-[10px] font-bold text-red-500 hover:bg-red-50 border border-transparent hover:border-red-100 rounded-lg" onClick={handleLogout}>
              登出系統
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto p-8 lg:p-12">
          <header className="flex justify-between items-center mb-8">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-accent mb-1">
                {format(getServerNow(), 'yyyy年MM月dd日')}
              </div>
              <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
                {navItems.find(n => n.id === activeTab)?.label}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden md:flex flex-col items-end mr-4">
                <span className="text-[10px] font-bold text-slate-400 uppercase">系統狀態</span>
                <span className="text-xs font-bold text-green-500 flex items-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5 animate-pulse" />
                  運作正常
                </span>
              </div>
              <Button onClick={handleFullReportExport} className="btn-natural h-10 px-6 rounded-xl shadow-lg shadow-accent/20">
                <PieChart className="mr-2 h-4 w-4" /> 導出全模組報表
              </Button>
            </div>
          </header>

          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out">
            {activeTab === 'dashboard' && (
              <Dashboard
                products={products}
                agents={agents}
                sales={sales}
                customers={customers}
                logs={logs}
                errorLogs={errorLogs}
                onNavigate={(tab) => setActiveTab(tab as any)}
                isAdmin={access.isAdmin}
              />
            )}
            {activeTab === 'products' && <ProductList products={products} agents={agents} sales={sales} />}
            {activeTab === 'agents' && <AgentList agents={agents} sales={sales} />}
            {activeTab === 'customers' && <CustomerList customers={customers} sales={sales} />}
            {activeTab === 'sales' && <SaleList sales={sales} products={products} agents={agents} customers={customers} canDo={access.canDo} />}
            {activeTab === 'reports' && <ReportPage sales={sales} products={products} agents={agents} customers={customers} />}
            {activeTab === 'logs'  && access.isAdmin && <LogPage />}
            {activeTab === 'debug' && access.isAdmin && <DebugDashboard />}
            {activeTab === 'admin' && access.isAdmin && <AdminPanel />}
            {activeTab === 'security' && (
              <div className="max-w-lg space-y-4">
                <MFASetup
                  mfaEnabled={appUser?.mfaEnabled ?? false}
                  isAdmin={access.isAdmin}
                  onChanged={async () => {
                    const profile = await userProfileService.getById(user.uid);
                    setUserProfile(profile as any);
                  }}
                />
                <ChangePasswordPanel isAdmin={access.isAdmin} />
              </div>
            )}
            {activeTab === 'system' && access.isAdmin && (
              <div className="space-y-6">
                <div className="grid gap-6 md:grid-cols-2">
                  <Card className="card-natural border-accent/20 shadow-lg">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-xl font-black">
                        <Database className="h-6 w-6 text-accent" /> 數據備份中心
                      </CardTitle>
                      <CardDescription>導出完整系統數據，包含產品、客戶、銷售與代理商資料。</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="space-y-4 p-5 bg-sidebar-bg rounded-[2rem] border border-border-natural">
                        <Label className="text-xs font-bold text-text-muted uppercase tracking-widest">設定備份日期範圍</Label>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold text-text-muted ml-1">開始日期</span>
                            <Input type="date" value={backupStartDate} onChange={(e) => setBackupStartDate(e.target.value)} className="h-10 rounded-xl border-border-natural" />
                          </div>
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold text-text-muted ml-1">結束日期</span>
                            <Input type="date" value={backupEndDate} onChange={(e) => setBackupEndDate(e.target.value)} className="h-10 rounded-xl border-border-natural" />
                          </div>
                        </div>
                        <div className="flex gap-2 pt-2">
                          <Button variant="ghost" size="sm" className="text-[10px] font-bold h-7 rounded-lg hover:bg-white" onClick={() => setBackupPeriod(7)}>最近一週</Button>
                          <Button variant="ghost" size="sm" className="text-[10px] font-bold h-7 rounded-lg hover:bg-white" onClick={() => setBackupPeriod('month')}>本月數據</Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <Button onClick={() => handleBackup('period')} className="btn-natural h-12 text-sm font-black rounded-2xl">
                          <Download className="mr-2 h-4 w-4" /> 範圍備份
                        </Button>
                        <Button onClick={() => handleBackup('full')} variant="outline" className="h-12 text-sm font-black rounded-2xl border-border-natural">
                          <History className="mr-2 h-4 w-4" /> 完整備份
                        </Button>
                      </div>
                      <p className="text-[10px] text-center text-text-muted italic">備份文件將以 .json 格式下載，可用於日後系統恢復。</p>
                    </CardContent>
                  </Card>

                  <Card className="card-natural border-red-100 shadow-lg">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-xl font-black text-red-600">
                        <Trash2 className="h-6 w-6" /> 數據清理與維護
                      </CardTitle>
                      <CardDescription>刪除指定日期範圍內的歷史銷售數據以釋放空間。</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="space-y-4 p-5 bg-red-50/30 rounded-[2rem] border border-red-100">
                        <Label className="text-xs font-bold text-red-400 uppercase tracking-widest">設定清理日期範圍</Label>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold text-red-400 ml-1">開始日期</span>
                            <Input type="date" value={deleteStartDate} onChange={(e) => setDeleteStartDate(e.target.value)} className="h-10 rounded-xl border-red-100 bg-white" />
                          </div>
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold text-red-400 ml-1">結束日期</span>
                            <Input type="date" value={deleteEndDate} onChange={(e) => setDeleteEndDate(e.target.value)} className="h-10 rounded-xl border-red-100 bg-white" />
                          </div>
                        </div>
                      </div>

                      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                        <DialogTrigger
                          render={
                            <Button variant="destructive" className="w-full h-12 text-base font-black rounded-2xl shadow-lg shadow-red-200" />
                          }
                        >
                          <Trash2 className="mr-2 h-5 w-5" /> 執行數據清理
                        </DialogTrigger>
                        <DialogContent className="max-w-md rounded-[2rem]">
                          <DialogHeader>
                            <DialogTitle className="text-2xl font-black text-red-600 flex items-center gap-2">
                              <AlertCircle className="h-6 w-6" /> 第一次確認
                            </DialogTitle>
                            <DialogDescription className="text-base py-4">
                              您即將刪除 <span className="font-black text-red-600">{deleteStartDate}</span> 至 <span className="font-black text-red-600">{deleteEndDate}</span> 期間的所有銷售紀錄。
                              <br /><br />
                              <strong className="text-slate-900">此操作不可逆轉！</strong> 刪除後數據將無法找回。
                            </DialogDescription>
                          </DialogHeader>
                          <DialogFooter className="gap-2">
                            <Button variant="outline" className="rounded-xl" onClick={() => setIsDeleteDialogOpen(false)}>取消</Button>
                            <Button variant="destructive" className="rounded-xl font-bold" onClick={() => {
                              setIsDeleteDialogOpen(false);
                              setIsDeleteConfirmOpen(true);
                            }}>
                              我了解，繼續下一步
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>

                      {/* Second Confirmation Dialog */}
                      <Dialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
                        <DialogContent className="max-w-md rounded-[2rem] border-4 border-red-600">
                          <DialogHeader>
                            <DialogTitle className="text-3xl font-black text-red-600 text-center">
                              最後警告！
                            </DialogTitle>
                            <DialogDescription className="text-center text-lg font-bold text-slate-900 py-6">
                              這是最後一次提醒。
                              <br />
                              確定要刪除這段期間的數據嗎？
                            </DialogDescription>
                          </DialogHeader>
                          <div className="flex flex-col gap-3">
                            <Button 
                              variant="destructive" 
                              className="h-14 text-xl font-black rounded-2xl animate-pulse" 
                              onClick={handleDeleteHistory}
                              disabled={isDeleting}
                            >
                              {isDeleting ? '執行中...' : '確定刪除，永不後悔'}
                            </Button>
                            <Button variant="ghost" className="h-12 font-bold rounded-xl" onClick={() => setIsDeleteConfirmOpen(false)}>
                              點此緊急取消
                            </Button>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <Card className="card-natural border-orange-100 shadow-lg">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-xl font-black text-orange-600">
                        <Settings className="h-6 w-6" /> 進階系統維運
                      </CardTitle>
                      <CardDescription>執行自動化任務，包含備份保留、舊訂單封存與重複資料清理。</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100 space-y-3">
                        <div className="flex items-start gap-3">
                          <ShieldAlert className="h-5 w-5 text-orange-600 shrink-0 mt-0.5" />
                          <div className="text-xs text-orange-800 leading-relaxed">
                            <strong>維運包含：</strong>
                            <ul className="list-disc list-inside mt-1 space-y-1 opacity-80">
                              <li>自動建立雲端備份</li>
                              <li>刪除超過 7 天的舊備份</li>
                              <li>封存超過 90 天的銷售紀錄</li>
                              <li>清理無效商品與重複訂單</li>
                            </ul>
                          </div>
                        </div>
                      </div>
                      <Button 
                        onClick={handleRunMaintenance} 
                        disabled={isMaintenanceRunning}
                        className="w-full h-12 text-base font-black rounded-2xl bg-orange-600 hover:bg-orange-700 shadow-lg shadow-orange-200"
                      >
                        {isMaintenanceRunning ? (
                          <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-2 h-5 w-5" />
                        )}
                        立即執行全面維運
                      </Button>
                    </CardContent>
                  </Card>

                  <Card className="card-natural border-blue-100 shadow-lg">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-xl font-black text-blue-600">
                        <RefreshCw className="h-6 w-6" /> 雲端備份還原
                      </CardTitle>
                      <CardDescription>從最近的自動備份中恢復系統資料。</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        {maintenanceBackups.length === 0 ? (
                          <div className="text-center py-8 text-text-muted text-sm italic border-2 border-dashed border-blue-50 rounded-2xl">
                            目前尚無雲端備份紀錄
                          </div>
                        ) : (
                          maintenanceBackups.map((b) => (
                            <div key={b.id} className="flex items-center justify-between p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                              <div className="flex flex-col">
                                <span className="text-xs font-bold text-blue-900">
                                  {b.createdAt?.toDate ? format(b.createdAt.toDate(), 'yyyy/MM/dd HH:mm') : '未知時間'}
                                </span>
                                <span className="text-[10px] text-blue-600 font-medium">備份 ID: {b.id.slice(0, 8)}...</span>
                              </div>
                              <Button 
                                size="sm" 
                                variant="outline" 
                                className="h-8 text-[10px] font-bold rounded-lg border-blue-200 text-blue-700 hover:bg-blue-100"
                                onClick={() => handleRestore(b.id)}
                              >
                                還原此版本
                              </Button>
                            </div>
                          ))
                        )}
                      </div>
                      <p className="text-[10px] text-center text-blue-400 italic">僅顯示最近 5 筆備份。還原操作將覆蓋現有數據，請謹慎使用。</p>
                    </CardContent>
                  </Card>
                </div>

                <Card className="card-natural border-green-100 shadow-lg">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-xl font-black">
                      <ShieldCheck className="h-6 w-6 text-green-600" /> 系統安全性與連線狀態
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid md:grid-cols-3 gap-4">
                    <div className="flex justify-between items-center p-4 bg-green-50 rounded-2xl border border-green-100">
                      <span className="text-sm font-bold text-green-700">資料庫連線</span>
                      <span className="flex items-center gap-1.5 text-xs font-black text-green-600">
                        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                        正常
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-4 bg-blue-50 rounded-2xl border border-blue-100">
                      <span className="text-sm font-bold text-blue-700">SSL 加密</span>
                      <span className="text-xs font-black text-blue-600">已啟動</span>
                    </div>
                    <div className="flex justify-between items-center p-4 bg-slate-50 rounded-2xl border border-border-natural">
                      <span className="text-sm font-bold text-text-muted">管理員</span>
                      <span className="text-xs font-black text-text-main truncate ml-2">{user?.email}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="card-natural border-slate-200 shadow-lg bg-slate-100/30">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-xl font-black text-slate-700">
                      <Bug className="h-6 w-6 text-slate-500" /> 硬核除錯工具 (Debug Only)
                    </CardTitle>
                    <CardDescription>僅限開發者與測試期間使用。這裡的操作會繞過所有關聯檢查與軟刪除邏輯。</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex gap-4 p-4 bg-white rounded-2xl border border-slate-200 shadow-sm items-end">
                      <div className="space-y-1 flex-1">
                        <Label className="text-[10px] font-bold text-slate-400 uppercase">集合 (Collection)</Label>
                        <Input 
                          placeholder="e.g. products, sales" 
                          value={testCol} 
                          onChange={(e) => setTestCol(e.target.value)} 
                          className="h-10 rounded-xl"
                        />
                      </div>
                      <div className="space-y-1 flex-[2]">
                        <Label className="text-[10px] font-bold text-slate-400 uppercase">文件 ID (Document ID)</Label>
                        <Input 
                          placeholder="輸入要強制刪除的 ID" 
                          value={testId} 
                          onChange={(e) => setTestId(e.target.value)} 
                          className="h-10 rounded-xl"
                        />
                      </div>
                      <Button 
                        variant="destructive" 
                        onClick={handleTestDelete}
                        className="h-10 px-6 rounded-xl font-bold bg-slate-800 hover:bg-slate-900"
                      >
                        測試暴力刪除
                      </Button>
                    </div>
                    <div className="p-3 bg-slate-800 rounded-xl text-[10px] font-mono text-slate-300">
                      <p>// 此按鈕將直接呼叫 deleteDoc()</p>
                      <p>// 確認您的 Firebase Security Rules 允許 admin 執行此操作</p>
                      <p>// 所有刪除細節會印在 Browser Console</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      </main>
      {!import.meta.env.PROD && access.isAdmin && <DebugLogPanel />}
    </div>
  );
}
