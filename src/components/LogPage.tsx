import { useState, useEffect } from 'react';
import { AppLog } from '../types';
import { logService } from '../services/logService';
import { SEARCH_CONFIG } from '../config/searchConfig';
import { filterLogs } from '../services/searchService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Clock, User, Tag, Activity, Search, Filter, ChevronLeft, ChevronRight, Globe } from 'lucide-react';
import { format } from 'date-fns';

export function LogPage() {
  const [logs, setLogs] = useState<AppLog[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [collectionFilter, setCollectionFilter] = useState<string>('ALL');
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = SEARCH_CONFIG.logs.itemsPerPage;

  useEffect(() => {
    const unsubscribe = logService.subscribeLogs(data => {
      setLogs(data);
      setLoading(false);
    }, SEARCH_CONFIG.logs.fetchLimit);
    return () => unsubscribe();
  }, []);

  const getBadgeVariant = (type: string): "default" | "destructive" | "outline" | "secondary" => {
    switch (type) {
      case 'CREATE': return 'default';
      case 'DELETE': return 'destructive';
      case 'UPDATE': return 'secondary';
      case 'RESTORE': return 'outline';
      default: return 'outline';
    }
  };

  const filteredLogs = filterLogs(logs, searchTerm, typeFilter, collectionFilter);

  // Calculate pagination
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedLogs = filteredLogs.slice(startIndex, startIndex + itemsPerPage);

  const collections = Array.from(new Set(logs.map(l => l.collection)));

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-slate-900">操作日誌中心</h2>
          <p className="text-slate-500 text-sm">追蹤系統中所有的資料變動紀錄</p>
        </div>
        <Badge variant="outline" className="px-3 py-1 bg-green-50 text-green-700 border-green-200">
          <div className="w-1.5 h-1.5 rounded-full bg-green-500 mr-2 animate-pulse" />
          實時更新中
        </Badge>
      </div>

      <Card className="border-border-natural shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/50 border-b pb-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="relative col-span-1 md:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input 
                placeholder="搜尋使用者、詳情或目標 ID..." 
                className="pl-10 h-10 rounded-xl"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="h-10 rounded-xl">
                <div className="flex items-center">
                  <Filter className="mr-2 h-4 w-4 text-slate-400" />
                  <SelectValue placeholder="操作類型" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">所有類型</SelectItem>
                <SelectItem value="CREATE">新增 (CREATE)</SelectItem>
                <SelectItem value="UPDATE">更新 (UPDATE)</SelectItem>
                <SelectItem value="DELETE">刪除 (DELETE)</SelectItem>
                <SelectItem value="RESTORE">還原 (RESTORE)</SelectItem>
              </SelectContent>
            </Select>

            <Select value={collectionFilter} onValueChange={setCollectionFilter}>
              <SelectTrigger className="h-10 rounded-xl">
                <div className="flex items-center">
                  <Filter className="mr-2 h-4 w-4 text-slate-400" />
                  <SelectValue placeholder="資料集" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">所有集合</SelectItem>
                {collections.map(c => (
                  <SelectItem key={String(c)} value={String(c)}>{String(c).toUpperCase()}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center p-12 text-muted-foreground italic">載入中...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-20 text-muted-foreground space-y-4">
              <Activity className="h-12 w-12 opacity-20" />
              <p className="italic">找不到符合條件的紀錄</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {paginatedLogs.map((log) => (
                <div key={log.id} className="p-5 hover:bg-slate-50 transition-colors group">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-3">
                      <Badge variant={getBadgeVariant(log.type)} className="font-bold px-2 py-0.5 rounded-md">
                        {log.type}
                      </Badge>
                      <span className="font-bold text-slate-900 text-sm tracking-tight">{String(log.collection).toUpperCase()}</span>
                      <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-mono">
                        ID: {log.targetId}
                      </span>
                    </div>
                    <div className="flex items-center text-[10px] font-bold text-slate-400 uppercase tracking-widest gap-2">
                      <Clock className="w-3 h-3" />
                      {log.createdAt instanceof Date ? format(log.createdAt, 'yyyy/MM/dd HH:mm:ss') : 'N/A'}
                    </div>
                  </div>
                  
                  <p className="text-sm text-slate-700 leading-relaxed mb-4 bg-white/50 p-2 rounded-lg border border-transparent group-hover:border-slate-100">
                    {log.detail}
                  </p>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-6">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center text-accent font-bold text-[10px]">
                          {log.user[0].toUpperCase()}
                        </div>
                        <span className="font-semibold">{log.user}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                        <Activity className="w-3 h-3" />
                        <span>LOG_REF: {log.id?.slice(-8)}</span>
                      </div>
                      {log.ipAddress && (
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                          <Globe className="w-3 h-3" />
                          <span>{log.ipAddress}</span>
                        </div>
                      )}
                    </div>
                    {/* Interaction placeholders if needed */}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
        {totalPages > 1 && (
          <div className="px-6 py-4 border-t bg-slate-50/30 flex items-center justify-between">
            <p className="text-xs text-slate-500 font-medium">
              顯示第 {startIndex + 1} 到 {Math.min(startIndex + itemsPerPage, filteredLogs.length)} 筆，共 {filteredLogs.length} 筆紀錄
            </p>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => prev - 1)}
                className="h-8 w-8 p-0 rounded-lg border-slate-200"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="flex items-center px-3 text-xs font-bold text-slate-600">
                第 {currentPage} 頁，共 {totalPages} 頁
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => prev + 1)}
                className="h-8 w-8 p-0 rounded-lg border-slate-200"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
