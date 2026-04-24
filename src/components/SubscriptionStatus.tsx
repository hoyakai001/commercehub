import { useEffect } from 'react';
import { SUBSCRIPTION_UI, CONTACT_METHODS } from '../config/env';
import { paymentService } from '../services/paymentService';
import { formatCountdown } from '../lib/authorizationRule';
import type { SubscriptionState } from '../hooks/useSubscription';

interface Props {
  subscription: SubscriptionState;
}

export default function SubscriptionStatus({ subscription }: Props) {
  const {
    isAdmin,
    isLifetime,
    isLocked,
    lockReason,
    totalSecondsLeft,
    expireAt,
    isExpired,
  } = subscription;

  const remainingMs = totalSecondsLeft === Infinity ? Infinity : totalSecondsLeft * 1000;
  const isWarning = !isAdmin && !isLocked && remainingMs !== Infinity && remainingMs < SUBSCRIPTION_UI.warningThresholdMs;

  const enabledContacts = CONTACT_METHODS.filter(c => c.enabled);

  useEffect(() => {
    console.log('[SubscriptionStatus] changed →', {
      isAdmin, isLocked, isExpired, isLifetime, lockReason, expireAt,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, isLocked, isExpired, isLifetime, lockReason]);

  // ── Admin or Lifetime: permanent label ──
  if (isAdmin || isLifetime) {
    return (
      <div className="mb-2 px-3 py-2 rounded-xl text-center bg-slate-50 border border-border-natural">
        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
          {SUBSCRIPTION_UI.labels.status}
        </p>
        <p className="text-xs font-black text-accent mt-0.5">
          {SUBSCRIPTION_UI.labels.permanent}
        </p>
      </div>
    );
  }

  // ── Locked states ──
  if (isLocked) {
    const isExpiredLock = lockReason === 'expired';
    const lockDisplay: Record<string, { label: string; style: string }> = {
      expired:   { label: SUBSCRIPTION_UI.labels.expired, style: 'bg-red-50 border-red-200 text-red-600' },
      pending:   { label: '帳號審核中',                    style: 'bg-amber-50 border-amber-200 text-amber-600' },
      suspended: { label: '帳號已暫停',                    style: 'bg-slate-100 border-slate-300 text-slate-600' },
    };
    const cfg = lockDisplay[lockReason ?? ''] ?? lockDisplay.suspended;
    return (
      <div className="mb-2 space-y-2">
        <div className={`px-3 py-2 rounded-xl text-center border ${cfg.style}`}>
          <p className="text-[9px] font-black uppercase tracking-widest opacity-60">
            {SUBSCRIPTION_UI.labels.status}
          </p>
          <p className="text-xs font-black mt-0.5">{cfg.label}</p>
        </div>
        {isExpiredLock && <UpgradeBlock contacts={enabledContacts} />}
      </div>
    );
  }

  // ── Active, no expiry set ──
  if (!expireAt) {
    return (
      <div className="mb-2 px-3 py-2 rounded-xl text-center bg-slate-50 border border-border-natural">
        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
          {SUBSCRIPTION_UI.labels.status}
        </p>
        <p className="text-xs font-black text-slate-700 mt-0.5">啟用中</p>
      </div>
    );
  }

  // ── Active countdown ──
  const timeStr = formatCountdown(subscription);

  return (
    <div className="mb-2 space-y-2">
      <div className={`px-3 py-2 rounded-xl text-center border ${
        isWarning
          ? 'bg-amber-50 border-amber-200'
          : 'bg-slate-50 border-border-natural'
      }`}>
        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
          {SUBSCRIPTION_UI.labels.remaining}
        </p>
        {isWarning && (
          <p className="text-[8px] font-black text-amber-500 uppercase tracking-widest mt-0.5">
            {SUBSCRIPTION_UI.labels.expiringSoon}
          </p>
        )}
        <p className={`text-xs font-black mt-0.5 ${isWarning ? 'text-amber-600' : 'text-slate-700'}`}>
          {timeStr}
        </p>
      </div>

      {isWarning && <UpgradeBlock contacts={enabledContacts} />}
    </div>
  );
}

// ── 續期入口子元件 ──────────────────────────────────────────────────────────
interface UpgradeBlockProps {
  contacts: typeof CONTACT_METHODS;
}

function UpgradeBlock({ contacts }: UpgradeBlockProps) {
  const primary = contacts[0];

  return (
    <div className="space-y-1.5">
      {(primary || true) && (
        <button
          onClick={() => paymentService.requestSubscriptionUpgrade()}
          className="flex items-center justify-center w-full px-3 py-2 rounded-xl text-[11px] font-black text-white bg-accent hover:bg-accent/90 shadow-sm shadow-accent/20 transition-colors"
        >
          {SUBSCRIPTION_UI.labels.upgrade} →
        </button>
      )}

      {contacts.length > 1 && (
        <div className="flex flex-wrap gap-1 justify-center">
          {contacts.slice(1).map(c => (
            <a
              key={c.key}
              href={c.href}
              target={c.href.startsWith('mailto') || c.href.startsWith('tel') ? undefined : '_blank'}
              rel="noopener noreferrer"
              className="px-2 py-0.5 rounded-lg border border-border-natural text-[9px] font-bold text-slate-500 hover:text-accent hover:border-accent/40 transition-colors bg-white"
            >
              {c.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
