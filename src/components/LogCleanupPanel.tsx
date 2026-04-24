import { useState, useEffect, useCallback } from 'react';
import { Trash2, RefreshCw, AlertTriangle, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { useOperationCooldown } from '../hooks/useOperationCooldown';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LOG_CLEANUP_CONFIG } from '../config/logCleanupConfig';
import {
  type CleanupPhase,
  type CleanupResult,
  getCollectionCount,
  runLogCleanup,
} from '../services/logCleanupService';

interface CollectionState {
  collection: string;
  label:      string;
  count:      number | null;
  selected:   boolean;
}

export default function LogCleanupPanel() {
  const [cols, setCols]         = useState<CollectionState[]>(() =>
    LOG_CLEANUP_CONFIG.allowedCollections
      .filter(c => c.enabled)
      .map(c => ({ collection: c.collection, label: c.label, count: null, selected: false })),
  );
  const [phase, setPhase]       = useState<CleanupPhase>('idle');
  const [confirmInput, setConfirmInput] = useState('');
  const [result, setResult]     = useState<CleanupResult | null>(null);
  const { confirmToken }        = LOG_CLEANUP_CONFIG;
  const cooldown                = useOperationCooldown(8000);

  const loadCounts = useCallback(async () => {
    const updated = await Promise.all(
      cols.map(async c => ({ ...c, count: await getCollectionCount(c.collection) })),
    );
    setCols(updated);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadCounts(); }, [loadCounts]);

  const toggleSelect = (colName: string) =>
    setCols(prev => prev.map(c => c.collection === colName ? { ...c, selected: !c.selected } : c));

  const selectedCols = cols.filter(c => c.selected).map(c => c.collection);
  const totalSelected = cols.filter(c => c.selected).reduce((s, c) => s + (c.count ?? 0), 0);

  const handleCleanClick = () => {
    if (selectedCols.length === 0) return;
    setConfirmInput('');
    setResult(null);
    setPhase('confirming');
  };

  const handleCancel = () => {
    setConfirmInput('');
    setPhase('idle');
  };

  const handleConfirmDelete = async () => {
    if (confirmInput !== confirmToken) return;
    setPhase('deleting');
    cooldown.setIsRunning(true);
    const res = await runLogCleanup(selectedCols);
    cooldown.setIsRunning(false);
    cooldown.startCooldown();
    setResult(res);
    setPhase(res.success ? 'success' : 'error');
    if (res.success) {
      setCols(prev => prev.map(c => c.selected ? { ...c, count: 0, selected: false } : c));
    }
  };

  return (
    <Card className="border-border-natural shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Trash2 className="h-5 w-5 text-red-500" />
          <CardTitle className="text-base font-bold text-slate-900">日誌清理工具</CardTitle>
        </div>
        <CardDescription className="text-xs text-text-muted mt-1">
          安全清除 Firestore 測試日誌資料。僅可清理允許清單內的集合，需二次確認。
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">

        {/* Collection list */}
        <div className="space-y-2">
          <Label className="text-xs font-bold text-slate-700">選擇要清理的集合</Label>
          {cols.map(c => (
            <label
              key={c.collection}
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-colors select-none ${
                c.selected
                  ? 'bg-red-50 border-red-200'
                  : 'bg-white border-border-natural hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-red-500 cursor-pointer"
                  checked={c.selected}
                  onChange={() => toggleSelect(c.collection)}
                  disabled={phase === 'deleting'}
                />
                <span className="text-sm font-medium text-slate-800">{c.label}</span>
              </div>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                c.count === null
                  ? 'bg-slate-100 text-slate-400'
                  : c.count === 0
                  ? 'bg-slate-100 text-slate-400'
                  : 'bg-red-100 text-red-700'
              }`}>
                {c.count === null ? '載入中…' : `${c.count.toLocaleString()} 筆`}
              </span>
            </label>
          ))}
        </div>

        {/* Refresh counts */}
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-3 text-xs text-slate-500 hover:text-slate-700"
          onClick={loadCounts}
          disabled={phase === 'deleting'}
        >
          <RefreshCw className="h-3 w-3 mr-1.5" />
          重新整理筆數
        </Button>

        {/* Phase: idle — show clean button */}
        {phase === 'idle' && (
          <Button
            onClick={handleCleanClick}
            disabled={selectedCols.length === 0 || cooldown.isBlocked}
            className="w-full h-10 rounded-xl text-sm font-bold bg-red-500 hover:bg-red-600 text-white disabled:opacity-40"
          >
            {cooldown.isOnCooldown
              ? <><Clock className="h-4 w-4 mr-1.5" />冷卻中…</>
              : <><Trash2 className="h-4 w-4 mr-1.5" />清理選取集合{selectedCols.length > 0 && `（${totalSelected.toLocaleString()} 筆）`}</>
            }
          </Button>
        )}

        {/* Phase: confirming — two-step confirm */}
        {phase === 'confirming' && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 space-y-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-red-700">確認清理操作</p>
                <p className="text-xs text-red-600 mt-0.5">
                  將刪除以下集合的<span className="font-bold">全部 {totalSelected.toLocaleString()} 筆</span>資料，此操作不可復原：
                </p>
                <ul className="mt-1.5 space-y-0.5">
                  {cols.filter(c => c.selected).map(c => (
                    <li key={c.collection} className="text-xs text-red-600 font-mono">
                      • {c.collection} ({c.count ?? 0} 筆)
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-red-700">
                請輸入「<span className="font-mono">{confirmToken}</span>」以確認
              </Label>
              <Input
                value={confirmInput}
                onChange={e => setConfirmInput(e.target.value)}
                placeholder={confirmToken}
                className="h-9 text-sm font-mono border-red-200 focus:border-red-400"
                autoFocus
                onKeyDown={e => { if (e.key === 'Enter') handleConfirmDelete(); }}
              />
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handleConfirmDelete}
                disabled={confirmInput !== confirmToken}
                className="flex-1 h-9 rounded-xl text-sm font-bold bg-red-500 hover:bg-red-600 text-white disabled:opacity-40"
              >
                確認清理
              </Button>
              <Button
                variant="ghost"
                onClick={handleCancel}
                className="flex-1 h-9 rounded-xl text-sm font-bold border border-border-natural"
              >
                取消
              </Button>
            </div>
          </div>
        )}

        {/* Phase: deleting */}
        {phase === 'deleting' && (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-slate-600">
            <RefreshCw className="h-4 w-4 animate-spin" />
            清理中，請稍候…
          </div>
        )}

        {/* Phase: success */}
        {phase === 'success' && result && (
          <div className="rounded-2xl border border-green-200 bg-green-50 p-4 space-y-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
              <p className="text-sm font-bold text-green-700">{result.message}</p>
            </div>
            <ul className="space-y-0.5 pl-7">
              {result.details.map(d => (
                <li key={d.collection} className="text-xs text-green-600 font-mono">
                  {d.collection}: {d.deleted} 筆
                </li>
              ))}
            </ul>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-3 text-xs mt-1"
              onClick={() => setPhase('idle')}
            >
              關閉
            </Button>
          </div>
        )}

        {/* Phase: error */}
        {phase === 'error' && result && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 space-y-2">
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-500 shrink-0" />
              <p className="text-sm font-bold text-red-700">{result.message}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={() => setPhase('idle')}
            >
              關閉
            </Button>
          </div>
        )}

      </CardContent>
    </Card>
  );
}
