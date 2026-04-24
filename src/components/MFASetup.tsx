import { useState } from 'react';
import type { TotpSecret } from 'firebase/auth';
import { mfaService } from '../services/mfaService';
import { formatAuthError } from '../lib/formatError';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ShieldCheck, ShieldOff, QrCode, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import { ENV } from '../config/env';

interface Props {
  mfaEnabled: boolean;
  onChanged: () => void;
  isAdmin?: boolean;
}

type Step = 'idle' | 'qr' | 'verify' | 'done';

export default function MFASetup({ mfaEnabled, onChanged, isAdmin = false }: Props) {
  const [step, setStep] = useState<Step>('idle');
  const [totpSecret, setTotpSecret] = useState<TotpSecret | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const startEnroll = async () => {
    setLoading(true);
    setError('');
    try {
      const { secret, qrUrl: url } = await mfaService.startEnrollment(ENV.appTitle);
      setTotpSecret(secret);
      setQrUrl(url);
      setStep('qr');
    } catch (e: any) {
      setError(formatAuthError(e, isAdmin));
    } finally {
      setLoading(false);
    }
  };

  const confirmEnroll = async () => {
    if (!totpSecret || otp.length !== 6) return;
    setLoading(true);
    setError('');
    try {
      await mfaService.confirmEnrollment(totpSecret, otp);
      setStep('done');
      onChanged();
    } catch {
      setError('驗證碼錯誤或已過期，請重新輸入。');
    } finally {
      setLoading(false);
    }
  };

  const disableMFA = async () => {
    if (!confirm('確定要關閉兩步驟驗證嗎？這將降低帳號安全性。')) return;
    setLoading(true);
    setError('');
    try {
      await mfaService.disableMfa();
      onChanged();
    } catch (e: any) {
      setError(formatAuthError(e, isAdmin));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="card-natural border-blue-100">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-black">
          <ShieldCheck className="h-5 w-5 text-blue-500" /> 兩步驟驗證 (TOTP 2FA)
        </CardTitle>
        <CardDescription>使用 Google Authenticator 或 Authy 提升帳號安全</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-red-700 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'idle' && (
          <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-border-natural">
            <div className="flex items-center gap-3">
              {mfaEnabled
                ? <CheckCircle2 className="h-5 w-5 text-green-500" />
                : <ShieldOff className="h-5 w-5 text-slate-400" />
              }
              <div>
                <p className="text-sm font-bold">{mfaEnabled ? '已啟用' : '尚未啟用'}</p>
                <p className="text-xs text-text-muted">{mfaEnabled ? '登入時需輸入 6 位動態碼' : '建議啟用以保護帳號'}</p>
              </div>
            </div>
            {mfaEnabled
              ? <Button variant="outline" size="sm" onClick={disableMFA} disabled={loading} className="text-red-500 border-red-200 hover:bg-red-50">關閉 2FA</Button>
              : <Button size="sm" onClick={startEnroll} disabled={loading} className="btn-natural">啟用 2FA</Button>
            }
          </div>
        )}

        {step === 'qr' && (
          <div className="space-y-4">
            <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 space-y-3">
              <p className="text-xs font-bold text-blue-700 uppercase tracking-widest flex items-center gap-1.5">
                <QrCode className="h-3.5 w-3.5" /> 步驟 1：掃描 QR Code
              </p>
              <p className="text-xs text-blue-800">使用 Google Authenticator 或 Authy 掃描以下 QR Code：</p>
              <div className="flex justify-center">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrUrl)}`}
                  alt="TOTP QR Code"
                  className="rounded-xl border border-blue-200"
                  width={180}
                  height={180}
                />
              </div>
              <details className="text-[10px] text-blue-600">
                <summary className="cursor-pointer hover:underline">無法掃描？手動輸入金鑰</summary>
                <p className="mt-1 font-mono break-all bg-white p-2 rounded-lg border border-blue-100">
                  {totpSecret?.secretKey}
                </p>
              </details>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-border-natural space-y-3">
              <p className="text-xs font-bold text-text-muted uppercase tracking-widest flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" /> 步驟 2：輸入 6 位驗證碼
              </p>
              <div className="flex gap-2">
                <Input
                  placeholder="123456"
                  value={otp}
                  onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="h-11 text-center text-xl font-mono tracking-widest rounded-xl"
                  maxLength={6}
                />
                <Button
                  onClick={confirmEnroll}
                  disabled={otp.length !== 6 || loading}
                  className="btn-natural h-11 px-6 rounded-xl"
                >
                  確認啟用
                </Button>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setStep('idle')} className="text-text-muted">
              取消
            </Button>
          </div>
        )}

        {step === 'done' && (
          <div className="flex items-center gap-3 p-4 bg-green-50 rounded-xl border border-green-100">
            <CheckCircle2 className="h-6 w-6 text-green-500 shrink-0" />
            <div>
              <p className="text-sm font-bold text-green-800">兩步驟驗證已成功啟用！</p>
              <p className="text-xs text-green-700">下次登入時系統將要求您輸入動態驗證碼。</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
