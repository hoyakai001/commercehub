import React, { useState, useEffect, useCallback } from 'react';
import {
  createBackupVersion, listBackupVersions, downloadBackupVersion,
  deleteBackupVersion, type BackupVersion,
} from '../services/backupService';
import { BACKUP_CONFIG } from '../config/env';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  HardDrive, Plus, Download, Trash2, RefreshCw,
  CheckCircle2, AlertTriangle, Clock, ShieldOff,
} from 'lucide-react';

function fmtSize(bytes: number): string {
  if (bytes < 1024)       return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString('zh-TW', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

interface Msg { type: 'ok' | 'err'; text: string }

function BackupManager() {
  const [versions,  setVersions]  = useState<BackupVersion[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [creating,  setCreating]  = useState(false);
  const [label,     setLabel]     = useState('');
  const [busyId,    setBusyId]    = useState<string | null>(null);
  const [msg,       setMsg]       = useState<Msg | null>(null);

  const showMsg = (type: Msg['type'], text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setVersions(await listBackupVersions());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    setCreating(true);
    const res = await createBackupVersion({ label: label.trim() || undefined });
    if (res.success) {
      setLabel('');
      await load();
      showMsg('ok', res.message);
    } else {
      showMsg('err', res.message);
    }
    setCreating(false);
  };

  const handleDownload = async (id: string) => {
    setBusyId(id);
    const res = await downloadBackupVersion(id);
    if (!res.success) showMsg('err', res.message);
    setBusyId(null);
  };

  const handleDelete = async (v: BackupVersion) => {
    if (!confirm(`確定要刪除備份「${v.label}」？此操作不可還原。`)) return;
    setBusyId(v.id);
    const res = await deleteBackupVersion(v.id);
    if (res.success) {
      await load();
      showMsg('ok', res.message);
    } else {
      showMsg('err', res.message);
    }
    setBusyId(null);
  };

  return (
    <Card className="card-natural">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl font-black">
          <HardDrive className="h-5 w-5 text-accent" /> 版本化備份管理
        </CardTitle>
        <CardDescription>
          建立備份快照、管理版本、下載備份檔（備份存放於 Firestore _backups collection）
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">

        {/* Auto-backup status banner */}
        <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-bold ${
          BACKUP_CONFIG.autoBackupEnabled
            ? 'bg-green-50 border-green-200 text-green-700'
            : 'bg-slate-50 border-border-natural text-slate-500'
        }`}>
          {BACKUP_CONFIG.autoBackupEnabled
            ? <><CheckCircle2 className="h-4 w-4" /> 自動備份：已啟用</>
            : <><ShieldOff className="h-4 w-4" /> 自動備份：關閉中（設定 VITE_BACKUP_AUTO_ENABLED=true 可啟用）</>
          }
        </div>

        {/* Msg */}
        {msg && (
          <div className={`flex items-center gap-2 p-3 rounded-xl text-sm font-bold border ${
            msg.type === 'ok'
              ? 'bg-green-50 border-green-200 text-green-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}>
            {msg.type === 'ok'
              ? <CheckCircle2 className="h-4 w-4" />
              : <AlertTriangle className="h-4 w-4" />}
            {msg.text}
          </div>
        )}

        {/* Create backup */}
        <div className="flex gap-2">
          <Input
            placeholder="備份標籤（選填，例如：上線前備份）"
            value={label}
            onChange={e => setLabel(e.target.value)}
            className="rounded-xl border-border-natural h-10"
            disabled={creating}
          />
          <Button
            onClick={handleCreate}
            disabled={creating}
            className="btn-natural rounded-xl shrink-0 h-10 px-4 font-bold"
          >
            {creating
              ? <RefreshCw className="h-4 w-4 mr-1.5 animate-spin" />
              : <Plus className="h-4 w-4 mr-1.5" />}
            建立備份
          </Button>
          <Button
            variant="outline"
            onClick={load}
            disabled={loading}
            className="rounded-xl h-10 shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        {/* Version list */}
        {loading ? (
          <div className="flex justify-center py-10">
            <RefreshCw className="h-5 w-5 animate-spin text-accent" />
          </div>
        ) : versions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-text-muted gap-2">
            <HardDrive className="h-8 w-8 opacity-20" />
            <p className="text-sm">尚無備份版本</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border-natural overflow-hidden">
            {/* Header */}
            <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-3 px-4 py-2 bg-slate-50 border-b border-border-natural text-[10px] font-black text-slate-400 uppercase tracking-wide">
              <span>備份標籤</span>
              <span className="text-right">大小</span>
              <span className="text-right">筆數</span>
              <span className="text-center">類型</span>
              <span className="text-center">操作</span>
            </div>
            {versions.map(v => {
              const isBusy = busyId === v.id;
              return (
                <div
                  key={v.id}
                  className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-3 items-center px-4 py-3 border-b border-border-natural last:border-0 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-text-main truncate">{v.label}</p>
                    <p className="text-[10px] text-text-muted flex items-center gap-1 mt-0.5">
                      <Clock className="h-2.5 w-2.5" />
                      {fmtDate(v.createdAt)} · {v.createdBy}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                      {v.collections.join(', ')}
                    </p>
                  </div>

                  <span className="text-xs font-mono text-text-muted text-right whitespace-nowrap">
                    {fmtSize(v.sizeBytes)}
                  </span>

                  <span className="text-xs font-mono font-bold text-accent text-right whitespace-nowrap">
                    {v.totalRecords.toLocaleString()}
                  </span>

                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border text-center whitespace-nowrap ${
                    v.trigger === 'auto'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}>
                    {v.trigger === 'auto' ? '自動' : '手動'}
                  </span>

                  <div className="flex gap-1 justify-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-lg hover:bg-accent/10 hover:text-accent"
                      disabled={isBusy}
                      onClick={() => handleDownload(v.id)}
                      title="下載備份"
                    >
                      {isBusy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-lg text-red-500 hover:bg-red-50 hover:text-red-600"
                      disabled={isBusy}
                      onClick={() => handleDelete(v)}
                      title="刪除備份"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[10px] text-slate-400">
          最多保留 {BACKUP_CONFIG.maxVersionsRetained} 個版本（VITE_BACKUP_MAX_VERSIONS）· 備份限制 950 KB／份
        </p>
      </CardContent>
    </Card>
  );
}

export default React.memo(BackupManager);
