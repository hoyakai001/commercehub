import { Lock, RefreshCw, Clock, ShieldOff } from 'lucide-react';
import { ENV } from '../config/env';
import { Button } from '@/components/ui/button';
import { authService } from '../services/authService';
import type { LockReason } from '../lib/authorizationRule';

interface Props {
  reason: LockReason;
  userName?: string;
}

const CONFIG: Record<LockReason, {
  icon: typeof Lock;
  iconColor: string;
  bgColor: string;
  title: string;
  body: string;
}> = {
  pending: {
    icon: Clock,
    iconColor: 'text-amber-400',
    bgColor: 'from-amber-950/80 to-slate-950/95',
    title: '帳號審核中',
    body: '您的帳號已建立，正等待管理員審核。審核通過後您將可以登入系統。',
  },
  expired: {
    icon: RefreshCw,
    iconColor: 'text-red-400',
    bgColor: 'from-red-950/80 to-slate-950/95',
    title: '授權已到期',
    body: '您的使用授權已到期。請聯繫我們以續費，您的所有數據將完整保留。',
  },
  suspended: {
    icon: ShieldOff,
    iconColor: 'text-slate-400',
    bgColor: 'from-slate-800/90 to-slate-950/95',
    title: '帳號已暫停',
    body: '您的帳號已被管理員暫停。如有疑問請聯繫支援。',
  },
};

export default function SubscriptionLock({ reason, userName }: Props) {
  const cfg = CONFIG[reason];
  const Icon = cfg.icon;

  return (
    <div className={`fixed inset-0 z-[99999] bg-gradient-to-br ${cfg.bgColor} backdrop-blur-sm flex items-center justify-center p-4`}>
      <div className="max-w-md w-full text-center space-y-8">
        <div className="flex justify-center">
          <div className={`w-24 h-24 rounded-full bg-white/5 border border-white/10 flex items-center justify-center`}>
            <Icon className={`h-12 w-12 ${cfg.iconColor}`} />
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl font-black text-white tracking-tight">{cfg.title}</h1>
          {userName && <p className="text-slate-400 text-sm">帳號：{userName}</p>}
          <p className="text-slate-300 leading-relaxed">{cfg.body}</p>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 space-y-3">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">聯繫支援</p>
          <p className="text-white font-bold text-lg break-all">{ENV.supportContact}</p>
          <button
            onClick={() => {
              const contact = ENV.supportContact;
              if (contact.includes('@')) {
                window.location.href = `mailto:${contact}?subject=帳號${cfg.title}`;
              } else {
                window.open(`https://line.me/ti/p/~${contact}`, '_blank');
              }
            }}
            className="w-full h-11 bg-white text-slate-900 font-bold rounded-xl hover:bg-slate-100 transition-colors text-sm"
          >
            立即聯繫 →
          </button>
        </div>

        <Button
          variant="ghost"
          className="text-slate-500 hover:text-white text-xs"
          onClick={() => authService.logout()}
        >
          登出帳號
        </Button>
      </div>
    </div>
  );
}
