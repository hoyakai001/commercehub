import { useState } from 'react';
import { useDevControl, type RoleMock } from '../lib/devControl';

const ROLE_OPTIONS: { value: RoleMock; label: string }[] = [
  { value: null,      label: '真實資料' },
  { value: 'admin',   label: 'Admin（永久）' },
  { value: 'trial',   label: 'Trial（試用）' },
  { value: 'expired', label: 'Expired（過期）' },
];

export default function DevControlPanel() {
  const [open, setOpen] = useState(false);
  const { state, setAdminMode, setRoleMock } = useDevControl();

  const hasOverride = state.adminMode || state.roleMock !== null;

  return (
    <div
      style={{ zIndex: 2147483647, position: 'fixed', bottom: '1rem', left: '1rem' }}
      className="flex flex-col items-start gap-2 pointer-events-none"
    >
      {open && (
        <div
          className="pointer-events-auto w-56 rounded-2xl overflow-hidden shadow-2xl border border-slate-700"
          style={{ background: '#0f172a' }}
        >
          <div className="flex items-center justify-between px-3 py-2 bg-slate-800 border-b border-slate-700">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              DEV Control
            </span>
            <span className="text-[9px] font-bold text-amber-400 uppercase">
              {hasOverride ? '⚡ OVERRIDE' : 'Real Data'}
            </span>
          </div>

          <div className="p-3 space-y-3">
            {/* Admin Mode toggle */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-300">Admin Mode</span>
              <button
                onClick={() => setAdminMode(!state.adminMode)}
                className={`w-10 h-5 rounded-full transition-colors relative ${
                  state.adminMode ? 'bg-green-500' : 'bg-slate-600'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    state.adminMode ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Role Mock select */}
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-slate-300">Role Mock</span>
              <select
                value={state.roleMock ?? ''}
                onChange={e => setRoleMock((e.target.value || null) as RoleMock)}
                className="w-full h-8 rounded-lg bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-bold px-2"
              >
                {ROLE_OPTIONS.map(o => (
                  <option key={String(o.value)} value={o.value ?? ''}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Current state indicator */}
            <div className="text-[10px] font-mono text-slate-500 border-t border-slate-700 pt-2 space-y-0.5">
              <p>adminMode: <span className={state.adminMode ? 'text-green-400' : 'text-slate-400'}>{String(state.adminMode)}</span></p>
              <p>roleMock: <span className="text-amber-400">{state.roleMock ?? 'null'}</span></p>
            </div>
          </div>
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={() => setOpen(v => !v)}
        className={`pointer-events-auto w-10 h-10 rounded-full border shadow-xl flex items-center justify-center transition-colors relative ${
          hasOverride
            ? 'bg-amber-500 border-amber-400 hover:bg-amber-400'
            : 'bg-slate-800 border-slate-600 hover:bg-slate-700'
        }`}
        title="DEV Control Panel"
      >
        <span className="text-base">⚙</span>
        {hasOverride && (
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-amber-400 rounded-full border-2 border-slate-900" />
        )}
      </button>
    </div>
  );
}
