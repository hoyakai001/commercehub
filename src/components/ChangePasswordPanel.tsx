import { useState, type FormEvent } from 'react';
import { authService } from '../services/authService';
import { useToast } from '../hooks/useToast';
import { formatAuthError } from '../lib/formatError';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { KeyRound, AlertCircle, Chrome } from 'lucide-react';

export default function ChangePasswordPanel({ isAdmin = false }: { isAdmin?: boolean }) {
  const toast = useToast();
  const isGoogle = authService.checkIsGoogleLogin();

  const [newPass, setNewPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPass.length < 6) {
      setError('密碼至少需要 6 個字元');
      return;
    }
    if (newPass !== confirm) {
      setError('兩次輸入的密碼不一致，請重新確認');
      return;
    }

    setLoading(true);
    try {
      await authService.updateCurrentUserPassword(newPass);
      setNewPass('');
      setConfirm('');
      toast('success', '密碼已成功修改', '下次登入請使用新密碼');
    } catch (err: any) {
      if (err.code === 'auth/requires-recent-login') {
        setError('為了安全起見，請先登出並重新登入後，再執行密碼修改操作。');
      } else {
        setError(formatAuthError(err, isAdmin));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="card-natural">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-black">
          <KeyRound className="h-5 w-5 text-slate-500" /> 修改密碼
        </CardTitle>
        <CardDescription>更新您的登入密碼（最少 6 個字元）</CardDescription>
      </CardHeader>
      <CardContent>
        {isGoogle ? (
          <div className="flex items-center gap-3 p-4 bg-slate-50 border border-border-natural rounded-xl text-slate-500">
            <Chrome className="h-5 w-5 shrink-0 text-blue-500" />
            <p className="text-sm font-medium">Google 登入用戶無法於此修改密碼，請至 Google 帳號設定進行變更。</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-red-700 text-xs">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-text-muted uppercase tracking-wider">新密碼</Label>
              <Input
                type="password"
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
                placeholder="至少 6 個字元"
                className="h-10 rounded-xl border-border-natural"
                autoComplete="new-password"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-text-muted uppercase tracking-wider">確認新密碼</Label>
              <Input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="再次輸入新密碼"
                className="h-10 rounded-xl border-border-natural"
                autoComplete="new-password"
                required
              />
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                disabled={loading || !newPass || !confirm}
                className="btn-natural h-10 px-6 rounded-xl text-sm font-bold"
              >
                {loading ? '處理中...' : '確認修改'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
