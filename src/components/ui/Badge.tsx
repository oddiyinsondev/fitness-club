import React from 'react';

type BadgeTone = 'emerald' | 'amber' | 'rose' | 'sky' | 'slate' | 'violet';

const TONE_MAP: Record<BadgeTone, string> = {
  emerald:
    'bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400',
  amber: 'bg-amber-500/10 text-amber-600 ring-1 ring-amber-500/25 dark:text-amber-400',
  rose: 'bg-rose-500/10 text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-400',
  sky: 'bg-sky-500/10 text-sky-600 ring-1 ring-sky-500/25 dark:text-sky-400',
  slate: 'bg-slate-500/10 text-slate-600 ring-1 ring-slate-500/25 dark:text-slate-300',
  violet: 'bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-400',
};

export const Badge: React.FC<{ tone?: BadgeTone; children: React.ReactNode }> = ({
  tone = 'slate',
  children,
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE_MAP[tone]}`}
  >
    {children}
  </span>
);
