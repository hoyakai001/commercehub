import React, { useState, useRef } from 'react';
import { exportBackup, restoreFromJSON, validateBackupJSON } from '../services/maintenanceService';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Upload, Download, AlertTriangle, CheckCircle2, RefreshCw, Database } from 'lucide-react';

type Phase = 'idle' | 'parsed' | 'restoring' | 'done' | 'error';

interface CollectionRow {
  collection: string;
  count: number;
}

interface ParsedState {
  rows: CollectionRow[];
  raw: unknown;
}

const COL_LABELS: Record<string, string> = {
  customers:     '客戶',
  products:      '商品',
  sales:         '銷售訂單',
  agents:        '代理商',
  subscriptions: '訂閱紀錄',
  reports:       '報表',
};

function BackupRestore() {
  const [phase, setPhase]           = useState<Phase>('idle');
  const [parsed, setParsed]         = useState<ParsedState | null>(null);
  const [selectedCols, setSelected] = useState<Set<string>>(new Set());
  const [parseError, setParseError] = useState<string | null>(null);
  const [resultMsg, setResultMsg]   = useState<string | null>(null);
  const [exporting, setExporting]   = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setPhase('idle');
    setParsed(null);
    setSelected(new Set());
    setParseError(null);
    setResultMsg(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const toggleCol = (col: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(col)) next.delete(col); else next.add(col);
      return next;
    });
  };

  const toggleAll = (rows: CollectionRow[]) => {
    setSelected(prev =>
      prev.size === rows.length ? new Set() : new Set(rows.map(r => r.collection))
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setParsed(null);
    setSelected(new Set());
    setPhase('idle');

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const raw = JSON.parse(ev.target?.result as string);
        const result = validateBackupJSON(raw);
        if (!result.valid) {
          setParseError(result.error!);
          return;
        }
        const rows = result.summary!.map(s => ({ collection: s.collection, count: s.count }));
        setParsed({ rows, raw });
        setSelected(new Set(rows.map(r => r.collection)));
        setPhase('parsed');
      } catch {
        setParseError('無法解析 JSON，請確認檔案格式');
      }
    };
    reader.readAsText(file);
  };

  const handleExport = async () => {
    setExporting(true);
    await exportBackup();
    setExporting(false);
  };

  const handleRestore = async () => {
    if (!parsed || selectedCols.size === 0) return;
    setPhase('restoring');
    const res = await restoreFromJSON(parsed.raw, [...selectedCols]);
    setResultMsg(res.message);
    setPhase(res.success ? 'done' : 'error');
    if (fileRef.current) fileRef.current.value = '';
    setParsed(null);
  };

  const selectedTotal = parsed
    ? parsed.rows.filter(r => selectedCols.has(r.collection)).reduce((s, r) => s + r.count, 0)
    : 0;

  return (
    <Card className="card-natural">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl font-black">
          <Database className="h-5 w-5 text-accent" /> 資料備份與還原
        </CardTitle>
        <CardDescription>
          備份範圍：customers / products / sales / agents / subscriptions / reports（僅限管理員）
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">

        {/* ── Export ─────────────────────────────────────── */}
        <div className="flex items-center justify-between p-4 rounded-xl border border-border-natural bg-slate-50">
          <div>
            <p className="text-sm font-bold text-text-main">匯出完整備份</p>
            <p className="text-xs text-text-muted mt-0.5">
              將所有業務 collections 匯出為 JSON 備份檔
            </p>
          </div>
          <Button variant="outline" onClick={handleExport} disabled={exporting} className="rounded-xl shrink-0">
            {exporting
              ? <RefreshCw className="h-4 w-4 mr-1.5 animate-spin" />
              : <Download className="h-4 w-4 mr-1.5" />}
            匯出 JSON
          </Button>
        </div>

        <div className="border-t border-border-natural" />

        {/* ── Import / Restore ───────────────────────────── */}
        <div className="space-y-3">
          <p className="text-sm font-bold text-text-main">從 JSON 還原</p>

          {/* File picker */}
          {(phase === 'idle' || phase === 'done' || phase === 'error') && (
            <label className="flex flex-col items-center justify-center w-full h-28 rounded-xl border-2 border-dashed border-border-natural bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors">
              <Upload className="h-6 w-6 text-slate-400 mb-1" />
              <span className="text-sm text-text-muted">點擊選擇備份 JSON 檔案</span>
              <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleFileChange} />
            </label>
          )}

          {/* Parse error */}
          {parseError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              {parseError}
            </div>
          )}

          {/* Parsed: collection selection */}
          {phase === 'parsed' && parsed && (
            <div className="space-y-3">
              {/* Warning header */}
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50">
                <div className="flex items-center gap-2 text-amber-700 font-bold text-sm mb-2">
                  <AlertTriangle className="h-4 w-4" /> 選擇要還原的 collection
                </div>
                <p className="text-xs text-amber-600 ml-6">
                  勾選的 collection 會覆蓋現有資料，此操作不可逆
                </p>
              </div>

              {/* Collection rows */}
              <div className="rounded-xl border border-border-natural overflow-hidden">
                {/* Select all row */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-border-natural">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-500 uppercase tracking-wide select-none">
                    <input
                      type="checkbox"
                      checked={selectedCols.size === parsed.rows.length}
                      onChange={() => toggleAll(parsed.rows)}
                      className="rounded"
                    />
                    全選 / 全取消
                  </label>
                  <span className="text-xs text-text-muted">
                    已選 {selectedCols.size} / {parsed.rows.length} 個集合
                  </span>
                </div>

                {/* Per-collection rows */}
                {parsed.rows.map(({ collection: col, count }) => {
                  const checked = selectedCols.has(col);
                  return (
                    <label
                      key={col}
                      className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors border-b border-border-natural last:border-0 select-none ${
                        checked ? 'bg-accent/5' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCol(col)}
                          className="rounded"
                        />
                        <div>
                          <span className="text-sm font-bold text-text-main">
                            {COL_LABELS[col] ?? col}
                          </span>
                          <span className="ml-2 text-xs text-text-muted font-mono">{col}</span>
                        </div>
                      </div>
                      <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded-full ${
                        checked
                          ? 'bg-accent/10 text-accent'
                          : 'bg-slate-100 text-slate-400'
                      }`}>
                        {count.toLocaleString()} 筆
                      </span>
                    </label>
                  );
                })}
              </div>

              {/* Summary + confirm */}
              {selectedCols.size > 0 && (
                <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-bold">
                  將還原 {selectedCols.size} 個 collection，共 {selectedTotal.toLocaleString()} 筆資料 — 現有資料將被覆蓋
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={reset} className="rounded-xl">取消</Button>
                <Button
                  onClick={handleRestore}
                  disabled={selectedCols.size === 0}
                  className="rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-40"
                >
                  確認還原（{selectedCols.size} 個）
                </Button>
              </div>
            </div>
          )}

          {/* Restoring */}
          {phase === 'restoring' && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-50 border border-border-natural text-sm text-text-muted">
              <RefreshCw className="h-4 w-4 animate-spin text-accent" />
              還原中，請勿關閉頁面…
            </div>
          )}

          {/* Done */}
          {phase === 'done' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm font-bold">
                <CheckCircle2 className="h-4 w-4" /> {resultMsg}
              </div>
              <Button variant="outline" onClick={reset} className="rounded-xl w-full">重新上傳</Button>
            </div>
          )}

          {/* Error */}
          {phase === 'error' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-bold">
                <AlertTriangle className="h-4 w-4" /> {resultMsg}
              </div>
              <Button variant="outline" onClick={reset} className="rounded-xl w-full">重試</Button>
            </div>
          )}
        </div>

      </CardContent>
    </Card>
  );
}

export default React.memo(BackupRestore);
