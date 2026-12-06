import React from 'react';
import { AnimatedValue } from './MotionPrimitives';

const TONE_MAP = {
  slate: {
    iconWrap: 'bg-slate-100 text-slate-600 border-slate-200/70',
    value: 'text-slate-900',
    sub: 'text-slate-500',
  },
  teal: {
    iconWrap: 'bg-teal-50 text-teal-600 border-teal-200/60',
    value: 'text-teal-700',
    sub: 'text-slate-500',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-200/60',
    value: 'text-emerald-700',
    sub: 'text-slate-500',
  },
  amber: {
    iconWrap: 'bg-amber-50 text-amber-600 border-amber-200/60',
    value: 'text-amber-700',
    sub: 'text-slate-500',
  },
  purple: {
    iconWrap: 'bg-purple-50 text-purple-600 border-purple-200/60',
    value: 'text-purple-700',
    sub: 'text-slate-500',
  },
  indigo: {
    iconWrap: 'bg-indigo-50 text-indigo-600 border-indigo-200/60',
    value: 'text-indigo-700',
    sub: 'text-slate-500',
  },
  blue: {
    iconWrap: 'bg-blue-50 text-blue-600 border-blue-200/60',
    value: 'text-blue-700',
    sub: 'text-slate-500',
  },
  sky: {
    iconWrap: 'bg-sky-50 text-sky-600 border-sky-200/60',
    value: 'text-sky-700',
    sub: 'text-slate-500',
  },
  rose: {
    iconWrap: 'bg-rose-50 text-rose-600 border-rose-200/60',
    value: 'text-rose-700',
    sub: 'text-slate-500',
  },
};

export default function SummaryCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = 'slate',
  cardKey,
  loading = false,
}) {
  const palette = TONE_MAP[tone] || TONE_MAP.slate;

  return (
    <div
      data-testid={cardKey ? `summary-card-${cardKey}` : undefined}
      className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/90 shadow-card h-full flex flex-col justify-between min-w-0"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 leading-snug">
          {label}
        </span>
        {Icon && (
          <div
            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${palette.iconWrap}`}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="mt-3">
        {loading ? (
          <div className="h-7 w-12 rounded-md bg-slate-200/80 animate-pulse" aria-label="Loading count" />
        ) : (
          <div
            data-testid={cardKey ? `summary-value-${cardKey}` : undefined}
            className={`text-2xl font-bold tracking-tight leading-none ${palette.value}`}
          >
            <AnimatedValue value={value} />
          </div>
        )}
        {subtitle && (
          <p className={`text-[11px] mt-1.5 leading-snug truncate ${palette.sub}`} title={subtitle}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
