import { useState, useEffect, useMemo } from 'react';
import { filterUsers } from '../services/searchService';
import BackupRestore from './BackupRestore';
import BackupManager from './BackupManager';
import LogCleanupPanel from './LogCleanupPanel';
import { authService } from '../services/authService';
import { userProfileService } from '../services/firestoreService';
import { userManagementService } from '../services/userManagementService';
import { useToast } from '../hooks/useToast';
import { UserProfile, AccountStatus } from '../types';
import { PERMISSIONS } from '../config/systemConfig';
import { SCHEMA } from '../config/schemaConfig';
import { addDays, addMonths, addYears, format } from 'date-fns';
import { getServerNow } from '../lib/serverTime';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Users, ShieldCheck, ShieldOff, RefreshCw, Mail,
  CheckCircle2, XCircle, AlertCircle, Key, Calendar, UserCog, Search,
  Copy, ClipboardCheck
} from 'lucide-react';

const STATUS_LABELS: Record<AccountStatus, { label: string; color: string }> = {
  pending:   { label: '待審核', color: 'bg-amber-100 text-amber-700 border-amber-200' },
  active:    { label: '啟用中', color: 'bg-green-100 text-green-700 border-green-200' },
  expired:   { label: '已到期', color: 'bg-red-100 text-red-700 border-red-200' },
  suspended: { label: '已暫停', color: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const PERMISSION_GROUPS = PERMISSIONS.reduce<Record<string, typeof PERMISSIONS>>((acc, p) => {
  (acc[p.group] ??= []).push(p);
  return acc;
}, {});

export default function AdminPanel() {
  const toast = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFields, setEditFields] = useState<Partial<UserProfile>>({});
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  // Real-time subscription — updates immediately when any user doc changes in Firestore
  useEffect(() => {
    setLoading(true);
    const unsub = userProfileService.subscribe(
      (data) => {
        setUsers(data.map(d => ({ uid: d.id, ...d } as UserProfile)));
        setLoading(false);
      },
      { orderField: SCHEMA.common.createdAt, includeDeleted: true },
    );
    return unsub;
  }, []);

  const filteredUsers = useMemo(() => filterUsers(users, search), [users, search]);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 3500);
  };

  const copyUid = (uid: string) => {
    navigator.clipboard.writeText(uid).then(() => {
      setCopiedUid(uid);
      setTimeout(() => setCopiedUid(null), 2000);
    }).catch(() => {});
  };

  const startEdit = (u: UserProfile) => {
    setEditingId(u.uid);
    setEditFields({
      status:      u.status,
      role:        u.role,
      expireAt:    u.expireAt || '',
      isLifetime:  u.isLifetime ?? false,
      permissions: u.permissions ?? [],
    });
  };

  const togglePermission = (key: string) => {
    setEditFields(f => {
      const current = f.permissions ?? [];
      const next = current.includes(key)
        ? current.filter(p => p !== key)
        : [...current, key];
      return { ...f, permissions: next };
    });
  };

  // ── Write operations — all go through userManagementService for specific logs ──

  const approveUser = async (u: UserProfile) => {
    setSaving(u.uid);
    try {
      await userManagementService.approveUser(u.uid, u.name);
      showMsg('ok', `已核准：${u.name}`);
    } catch {
      showMsg('err', '操作失敗');
    } finally {
      setSaving(null);
    }
  };

  const suspendUser = async (u: UserProfile) => {
    if (!confirm(`確定要暫停「${u.name}」的帳號嗎？`)) return;
    setSaving(u.uid);
    try {
      await userManagementService.suspendUser(u.uid, u.name);
      showMsg('ok', `已暫停：${u.name}`);
    } catch {
      showMsg('err', '操作失敗');
    } finally {
      setSaving(null);
    }
  };

  const resetMFA = async (u: UserProfile) => {
    if (!confirm(`確定要強制「${u.name}」重新設定 2FA 嗎？`)) return;
    setSaving(u.uid);
    try {
      await userManagementService.resetUserMFA(u.uid, u.name);
      showMsg('ok', '已標記強制重設 2FA，用戶下次登入需重新綁定');
    } catch {
      showMsg('err', '操作失敗');
    } finally {
      setSaving(null);
    }
  };

  const saveEdit = async (uid: string) => {
    const original = users.find(u => u.uid === uid);
    if (!original) return;
    setSaving(uid);
    try {
      await userManagementService.updateUserFields(uid, original, editFields);
      setEditingId(null);
      showMsg('ok', '用戶資料已更新');
    } catch {
      showMsg('err', '更新失敗');
    } finally {
      setSaving(null);
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      await authService.sendResetPasswordEmail(email);
      toast('success', '已發送密碼重設信件至該用戶信箱', email);
    } catch {
      toast('error', '寄送失敗', '請確認信箱是否正確');
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`flex items-center gap-2 p-3 rounded-xl text-sm font-bold border ${
          msg.type === 'ok'
            ? 'bg-green-50 border-green-200 text-green-700'
            : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {msg.type === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          {msg.text}
        </div>
      )}

      <Card className="card-natural">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl font-black">
                <Users className="h-5 w-5 text-accent" /> 用戶管理後台
              </CardTitle>
              <CardDescription>審核新用戶、管理授權期限、角色與功能權限（即時同步）</CardDescription>
            </div>
            <div className={`flex items-center gap-1.5 text-[10px] font-bold ${loading ? 'text-amber-500' : 'text-green-600'}`}>
              <div className={`w-1.5 h-1.5 rounded-full ${loading ? 'bg-amber-400 animate-pulse' : 'bg-green-500'}`} />
              {loading ? '同步中…' : '即時'}
            </div>
          </div>
          <div className="relative mt-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="搜尋姓名或 Email…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 h-10 rounded-xl border-border-natural"
            />
          </div>
        </CardHeader>
        <CardContent>
          {loading && users.length === 0 ? (
            <div className="flex justify-center py-12">
              <RefreshCw className="h-6 w-6 animate-spin text-accent" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <p className="text-center py-12 text-text-muted text-sm">
              {search ? `找不到「${search}」相關用戶` : '尚無用戶'}
            </p>
          ) : (
            <div className="space-y-3">
              {filteredUsers.map(u => {
                const statusCfg = STATUS_LABELS[u.status] || STATUS_LABELS.pending;
                const isEditing = editingId === u.uid;
                const isSavingThis = saving === u.uid;

                return (
                  <div key={u.uid} className="p-4 rounded-2xl border border-border-natural bg-white space-y-3">
                    {/* Header row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900">{u.name || '—'}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${statusCfg.color}`}>
                            {statusCfg.label}
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-accent/10 text-accent border border-accent/20">
                            {u.role === 'admin' ? '管理員' : '一般用戶'}
                          </span>
                          {u.mfaEnabled && (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                              <ShieldCheck className="h-2.5 w-2.5" /> 2FA
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted mt-0.5">{u.email}</p>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="font-mono text-[10px] text-slate-400 select-all break-all">{u.uid}</span>
                          <button
                            onClick={() => copyUid(u.uid)}
                            title="複製 UID"
                            className="shrink-0 text-slate-400 hover:text-accent transition-colors"
                          >
                            {copiedUid === u.uid
                              ? <ClipboardCheck className="h-3 w-3 text-green-500" />
                              : <Copy className="h-3 w-3" />}
                          </button>
                          {u.isLifetime && (
                            <span className="text-[10px] text-accent font-black">· 永久授權</span>
                          )}
                          {!u.isLifetime && u.expireAt && (
                            <span className="text-[10px] text-slate-400">· 到期: {u.expireAt}</span>
                          )}
                        </div>
                      </div>

                      {/* Quick actions */}
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        {u.status === 'pending' && (
                          <Button size="sm" onClick={() => approveUser(u)} disabled={isSavingThis}
                            className="h-7 px-3 text-[10px] font-bold rounded-lg bg-green-600 hover:bg-green-700 text-white">
                            <CheckCircle2 className="h-3 w-3 mr-1" /> 核准
                          </Button>
                        )}
                        {u.status === 'active' && (
                          <Button size="sm" variant="outline" onClick={() => suspendUser(u)} disabled={isSavingThis}
                            className="h-7 px-3 text-[10px] font-bold rounded-lg text-red-600 border-red-200 hover:bg-red-50">
                            <XCircle className="h-3 w-3 mr-1" /> 暫停
                          </Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => sendPasswordReset(u.email)}
                          className="h-7 px-3 text-[10px] font-bold rounded-lg">
                          <Mail className="h-3 w-3 mr-1" /> 重設密碼
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => resetMFA(u)} disabled={isSavingThis}
                          className="h-7 px-3 text-[10px] font-bold rounded-lg text-blue-600 border-blue-200 hover:bg-blue-50">
                          <ShieldOff className="h-3 w-3 mr-1" /> 重設 2FA
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => isEditing ? setEditingId(null) : startEdit(u)}
                          className="h-7 px-3 text-[10px] font-bold rounded-lg">
                          <UserCog className="h-3 w-3 mr-1" /> {isEditing ? '取消' : '編輯'}
                        </Button>
                      </div>
                    </div>

                    {/* Inline edit form */}
                    {isEditing && (
                      <div className="pt-3 border-t border-border-natural grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold text-text-muted uppercase">狀態</Label>
                          <select
                            value={editFields.status}
                            onChange={e => setEditFields(f => ({ ...f, status: e.target.value as AccountStatus }))}
                            className="w-full h-9 rounded-lg border border-border-natural text-sm px-2 bg-white"
                          >
                            {(Object.keys(STATUS_LABELS) as AccountStatus[]).map(s => (
                              <option key={s} value={s}>{STATUS_LABELS[s].label}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold text-text-muted uppercase">角色</Label>
                          <select
                            value={editFields.role}
                            onChange={e => setEditFields(f => ({ ...f, role: e.target.value as 'admin' | 'staff' }))}
                            className="w-full h-9 rounded-lg border border-border-natural text-sm px-2 bg-white"
                          >
                            <option value="staff">一般用戶</option>
                            <option value="admin">管理員</option>
                          </select>
                        </div>

                        {/* 授權效期 */}
                        <div className="col-span-2 space-y-2">
                          <Label className="text-[10px] font-bold text-text-muted uppercase flex items-center gap-1">
                            <Calendar className="h-3 w-3" /> 授權效期
                          </Label>
                          <label className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors select-none ${
                            editFields.isLifetime
                              ? 'bg-accent/10 border-accent/30 text-accent'
                              : 'bg-white border-border-natural text-slate-500 hover:border-accent/30'
                          }`}>
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={!!editFields.isLifetime}
                              onChange={e => setEditFields(f => ({
                                ...f,
                                isLifetime: e.target.checked,
                                expireAt: e.target.checked ? '' : f.expireAt,
                              }))}
                            />
                            <span className="text-[11px] font-black">
                              {editFields.isLifetime ? '✓ 永久授權（不受效期限制）' : '設為永久授權'}
                            </span>
                          </label>
                          {!editFields.isLifetime && (
                            <div className="space-y-1.5">
                              <Input
                                type="date"
                                value={editFields.expireAt || ''}
                                onChange={e => setEditFields(f => ({ ...f, expireAt: e.target.value }))}
                                className="h-9 rounded-lg text-sm"
                              />
                              <div className="flex flex-wrap gap-1.5">
                                {([
                                  { label: '30天',  fn: () => format(addDays(getServerNow(), 30),   'yyyy-MM-dd') },
                                  { label: '90天',  fn: () => format(addDays(getServerNow(), 90),   'yyyy-MM-dd') },
                                  { label: '180天', fn: () => format(addDays(getServerNow(), 180),  'yyyy-MM-dd') },
                                  { label: '6個月', fn: () => format(addMonths(getServerNow(), 6),  'yyyy-MM-dd') },
                                  { label: '1年',   fn: () => format(addYears(getServerNow(), 1),   'yyyy-MM-dd') },
                                  { label: '3年',   fn: () => format(addYears(getServerNow(), 3),   'yyyy-MM-dd') },
                                ] as { label: string; fn: () => string }[]).map(({ label, fn }) => (
                                  <button
                                    key={label}
                                    type="button"
                                    onClick={() => setEditFields(f => ({ ...f, expireAt: fn() }))}
                                    className="px-2 py-0.5 rounded-md border border-border-natural text-[10px] font-bold text-slate-500 hover:border-accent/40 hover:text-accent bg-white transition-colors"
                                  >
                                    +{label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Permissions — only for staff */}
                        {editFields.role !== 'admin' && (
                          <div className="col-span-2 md:col-span-4 space-y-2 pt-1 border-t border-border-natural">
                            <Label className="text-[10px] font-bold text-text-muted uppercase">功能權限</Label>
                            <div className="space-y-2">
                              {Object.entries(PERMISSION_GROUPS).map(([group, perms]) => (
                                <div key={group}>
                                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{group}</p>
                                  <div className="flex flex-wrap gap-2">
                                    {perms.map(p => {
                                      const checked = (editFields.permissions ?? []).includes(p.key);
                                      return (
                                        <label
                                          key={p.key}
                                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors select-none ${
                                            checked
                                              ? 'bg-accent/10 border-accent/30 text-accent'
                                              : 'bg-white border-border-natural text-slate-500 hover:border-accent/30'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            className="sr-only"
                                            checked={checked}
                                            onChange={() => togglePermission(p.key)}
                                          />
                                          {checked ? '✓ ' : ''}{p.label}
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="col-span-2 md:col-span-4 flex justify-end">
                          <Button onClick={() => saveEdit(u.uid)} disabled={isSavingThis}
                            className="btn-natural h-9 px-6 rounded-xl text-sm font-bold">
                            {isSavingThis
                              ? <RefreshCw className="h-4 w-4 animate-spin mr-1.5" />
                              : <Key className="h-4 w-4 mr-1.5" />}
                            儲存變更
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <BackupManager />
      <BackupRestore />
      <LogCleanupPanel />
    </div>
  );
}
