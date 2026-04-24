import { useState, useEffect } from 'react';
import { ErrorLog } from '../types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  AlertCircle, 
  Clock, 
  User, 
  Terminal, 
  ChevronDown, 
  ChevronUp, 
  Bug, 
  ShieldAlert,
  Trash2,
  RefreshCw
} from 'lucide-react';
import { format } from 'date-fns';
import { logService } from '../services/logService';

export default function DebugDashboard() {
  const [errors, setErrors] = useState<ErrorLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isCleaning, setIsCleaning] = useState(false);

  useEffect(() => {
    const unsubscribe = logService.subscribeErrorLogs(data => {
      setErrors(data);
      setLoading(false);
    }, 100);
    return () => unsubscribe();
  }, []);

  const handleCleanLogs = async () => {
    if (!confirm('確定要清理 7 天前的舊日誌嗎？')) return;
    setIsCleaning(true);
    try {
      const count = await logService.cleanOldLogs(7);
      alert(`清理完成！共刪除 ${count} 筆舊資料。`);
    } catch (error) {
      alert('清理失敗');
    } finally {
      setIsCleaning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-red-600 flex items-center gap-3">
            <ShieldAlert className="h-8 w-8" /> 系統錯誤監控中心
          </h2>
          <p className="text-slate-500 text-sm mt-1">實時監控系統運行時產生的異常與錯誤代碼</p>
        </div>
        <div className="flex gap-3">
          <Button 
            variant="outline" 
            size="sm" 
            className="rounded-xl border-orange-200 text-orange-600 hover:bg-orange-50"
            onClick={handleCleanLogs}
            disabled={isCleaning}
          >
            <Trash2 className="mr-2 h-4 w-4" /> 
            {isCleaning ? '清理中...' : '清理 7 天前舊日誌'}
          </Button>
          <Badge variant="destructive" className="px-3 py-1 animate-pulse">
            LIVE MONITORING
          </Badge>
        </div>
      </div>

      <div className="grid gap-6">
        <Card className="border-red-100 shadow-xl shadow-red-50 overflow-hidden">
          <CardHeader className="bg-red-50/50 border-b">
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="text-lg font-black text-red-700">最近 100 筆錯誤回報</CardTitle>
                <CardDescription className="text-red-600/60 font-medium">系統自動補獲並寫入 Firestore 的 Exception 紀錄</CardDescription>
              </div>
              <div className="bg-white p-2 rounded-xl border border-red-100 flex items-center gap-4 px-4">
                 <div className="flex flex-col">
                   <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">總計錯誤</span>
                   <span className="text-xl font-black text-red-600">{errors.length}</span>
                 </div>
                 <div className="w-px h-8 bg-red-100" />
                 <div className="flex flex-col">
                   <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">最新回報</span>
                   <span className="text-xs font-bold text-slate-600">
                     {errors[0]?.createdAt instanceof Date ? format(errors[0].createdAt, 'HH:mm:ss') : '--'}
                   </span>
                 </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex flex-col items-center justify-center p-20 space-y-4">
                <RefreshCw className="h-10 w-10 text-red-200 animate-spin" />
                <p className="text-red-300 font-bold italic">連線至雲端日誌中...</p>
              </div>
            ) : errors.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-20 text-slate-300 space-y-4">
                <ShieldAlert className="h-16 w-16 opacity-10" />
                <p className="font-bold text-xl">目前系統穩定，尚無任何錯誤紀錄</p>
              </div>
            ) : (
              <div className="divide-y divide-red-50">
                {errors.map((err) => (
                  <div key={err.id} className="group transition-all">
                    <div 
                      className={`p-5 flex items-start gap-4 cursor-pointer hover:bg-red-50/30 ${expandedId === err.id ? 'bg-red-50/50' : ''}`}
                      onClick={() => setExpandedId(expandedId === err.id ? null : err.id)}
                    >
                      <div className="mt-1">
                        <div className="w-10 h-10 rounded-2xl bg-red-100 flex items-center justify-center text-red-600 shadow-sm border border-red-200">
                          <AlertCircle className="h-6 w-6" />
                        </div>
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-3">
                            <span className="font-black text-slate-900 leading-tight block max-w-xl truncate">
                              {err.errorMessage}
                            </span>
                            <Badge variant="outline" className="text-[10px] border-red-200 text-red-700 bg-white">
                              {err.functionName}
                            </Badge>
                          </div>
                          <span className="text-[10px] font-black text-slate-400 flex items-center gap-1.5 shrink-0">
                            <Clock className="h-3 w-3" />
                            {err.createdAt instanceof Date ? format(err.createdAt, 'MM/dd HH:mm:ss') : 'N/A'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-slate-500">
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3" /> {err.user}
                          </span>
                          <span className="text-[10px] font-mono opacity-40">Ref: {err.id}</span>
                        </div>
                      </div>
                      <div className="text-slate-300 group-hover:text-red-400 transition-colors">
                        {expandedId === err.id ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                      </div>
                    </div>

                    {expandedId === err.id && err.stack && (
                      <div className="px-5 pb-5 animate-in slide-in-from-top-2 duration-200">
                        <div className="bg-slate-900 rounded-2xl p-6 overflow-hidden relative border-4 border-slate-800 shadow-2xl">
                          <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-4">
                             <div className="flex items-center gap-2">
                               <Terminal className="h-4 w-4 text-emerald-400" />
                               <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Stack Trace Error Dump</span>
                             </div>
                             <div className="flex gap-1.5">
                               <div className="w-2.5 h-2.5 rounded-full bg-red-500/50" />
                               <div className="w-2.5 h-2.5 rounded-full bg-orange-500/50" />
                               <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/50" />
                             </div>
                          </div>
                          <pre className="text-xs font-mono text-emerald-400/90 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-96">
                            {err.stack}
                          </pre>
                          <div className="absolute bottom-4 right-6 pointer-events-none opacity-10">
                            <Bug className="h-24 w-24 text-white" />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
          <div className="p-4 bg-slate-50 border-t flex items-center justify-center gap-2">
            <ShieldAlert className="h-3 w-3 text-slate-400" />
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              End of Error Logs Session - Managed by Admin Policy
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
