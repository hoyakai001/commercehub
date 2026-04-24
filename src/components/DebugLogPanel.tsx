import { useEffect, useRef, useState } from 'react';

type LogLevel = 'log' | 'warn' | 'error';

interface LogEntry {
  id: number;
  level: LogLevel;
  time: string;
  message: string;
}

let _counter = 0;

const levelStyle: Record<LogLevel, string> = {
  log:   'text-slate-300',
  warn:  'text-yellow-400',
  error: 'text-red-400',
};

const levelBadge: Record<LogLevel, string> = {
  log:   'bg-slate-600 text-slate-200',
  warn:  'bg-yellow-600 text-yellow-100',
  error: 'bg-red-600 text-red-100',
};

export default function DebugLogPanel() {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [open, setOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const push = (level: LogLevel, args: unknown[]) => {
      const message = args
        .map((a) =>
          typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)
        )
        .join(' ');
      setEntries((prev) => [
        ...prev.slice(-199),
        {
          id: ++_counter,
          level,
          time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
          message,
        },
      ]);
    };

    const origLog   = console.log.bind(console);
    const origWarn  = console.warn.bind(console);
    const origError = console.error.bind(console);

    console.log   = (...a) => { origLog(...a);   push('log', a); };
    console.warn  = (...a) => { origWarn(...a);  push('warn', a); };
    console.error = (...a) => { origError(...a); push('error', a); };

    return () => {
      console.log   = origLog;
      console.warn  = origWarn;
      console.error = origError;
    };
  }, []);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries, open]);

  return (
    <div
      style={{ zIndex: 99999 }}
      className="fixed bottom-4 right-4 flex flex-col items-end gap-2 pointer-events-none"
    >
      {open && (
        <div
          className="pointer-events-auto w-[420px] max-h-[320px] flex flex-col rounded-2xl overflow-hidden shadow-2xl border border-slate-700"
          style={{ background: '#1a1a2e' }}
        >
          <div className="flex items-center justify-between px-3 py-2 bg-slate-800 border-b border-slate-700">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Debug Log — {entries.length} 筆
            </span>
            <button
              onClick={() => setEntries([])}
              className="text-[9px] font-bold text-slate-500 hover:text-red-400 transition-colors"
            >
              清除
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1 font-mono text-[11px]">
            {entries.length === 0 ? (
              <p className="text-slate-600 text-center py-4">尚無 log</p>
            ) : (
              entries.map((e) => (
                <div key={e.id} className="flex gap-2 items-start">
                  <span className="text-slate-600 shrink-0 pt-px">{e.time}</span>
                  <span className={`shrink-0 px-1.5 py-px rounded text-[9px] font-black uppercase ${levelBadge[e.level]}`}>
                    {e.level}
                  </span>
                  <span className={`break-all leading-relaxed ${levelStyle[e.level]}`}>
                    {e.message}
                  </span>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto w-10 h-10 rounded-full bg-slate-800 border border-slate-600 shadow-xl flex items-center justify-center hover:bg-slate-700 transition-colors relative"
        title="Debug Log Panel"
      >
        <span className="text-lg">🐛</span>
        {entries.filter((e) => e.level === 'error').length > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-[9px] font-black text-white flex items-center justify-center">
            {Math.min(entries.filter((e) => e.level === 'error').length, 9)}
          </span>
        )}
      </button>
    </div>
  );
}
