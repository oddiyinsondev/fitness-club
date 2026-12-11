import React from 'react';

interface BrandLogoProps {
  variant?: 'sidebar' | 'header' | 'mini' | 'card';
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ variant = 'header', subtitle }) => {
  if (variant === 'sidebar') {
    return (
      <div className="w-full space-y-2">
        <div className="flex w-full items-center justify-center overflow-hidden rounded-2xl border border-emerald-500/40 bg-black/95 px-2.5 py-2 shadow-lg shadow-emerald-500/15 dark:bg-transparent">
          <img
            src="/khanfit-logo.webp"
            alt="KHAN FIT Fitness Club"
            className="h-14 w-auto max-w-full object-contain drop-shadow-[0_0_12px_rgba(0,223,200,0.35)]"
          />
        </div>
        {subtitle && (
          <div className="text-center text-[11px] font-semibold uppercase tracking-wider text-emerald-500">
            {subtitle}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'mini') {
    return (
      <div className="flex items-center gap-2.5">
        <div className="flex h-11 items-center justify-center overflow-hidden rounded-xl border border-emerald-500/40 bg-black/95 px-2.5 py-1 shadow-md shadow-emerald-500/20 dark:bg-transparent">
          <img
            src="/khanfit-logo.webp"
            alt="KHAN FIT"
            className="h-9 w-auto object-contain drop-shadow-[0_0_10px_rgba(0,223,200,0.35)]"
          />
        </div>
        {subtitle && (
          <span className="text-[11px] font-semibold text-emerald-500">{subtitle}</span>
        )}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className="inline-flex items-center justify-center overflow-hidden rounded-xl border border-emerald-400/35 bg-black/90 px-2.5 py-1 dark:bg-transparent">
        <img
          src="/khanfit-logo.webp"
          alt="KHAN FIT"
          className="h-7 w-auto object-contain drop-shadow-[0_0_8px_rgba(0,223,200,0.3)]"
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3.5">
      <div className="flex h-16 items-center justify-center overflow-hidden rounded-2xl border border-emerald-500/45 bg-black/95 px-3 py-1.5 shadow-xl shadow-emerald-500/20 dark:bg-transparent">
        <img
          src="/khanfit-logo.webp"
          alt="KHAN FIT Fitness Club"
          className="h-13 w-auto object-contain drop-shadow-[0_0_14px_rgba(0,223,200,0.4)]"
        />
      </div>
      {subtitle && (
        <div className="hidden sm:block">
          <div className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            KHAN FIT · FITNESS CLUB OS
          </div>
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {subtitle}
          </div>
        </div>
      )}
    </div>
  );
};
