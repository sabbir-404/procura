import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const EASE_SMOOTH = [0.22, 1, 0.36, 1];

export function PageTransition({ children, className = '' }) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
      transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_SMOOTH }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function FadeInSection({ children, delay = 0, className = '' }) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: prefersReduced ? 0 : 0.4, delay: prefersReduced ? 0 : delay, ease: EASE_SMOOTH }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerContainer({ children, className = '', delay = 0 }) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            delayChildren: prefersReduced ? 0 : delay,
            staggerChildren: prefersReduced ? 0 : 0.055,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '' }) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: prefersReduced ? 0 : 0.32, ease: EASE_SMOOTH },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedValue({ value }) {
  const prefersReduced = useReducedMotion();
  const isPureNumber = typeof value === 'number' && Number.isFinite(value);
  const [display, setDisplay] = useState(value);
  const prevValueRef = useRef(isPureNumber ? value : 0);

  useEffect(() => {
    if (!isPureNumber || prefersReduced) {
      prevValueRef.current = isPureNumber ? value : 0;
      setDisplay(value);
      return;
    }

    const from = Number.isFinite(prevValueRef.current) ? prevValueRef.current : 0;
    const to = value;
    prevValueRef.current = to;

    if (from === to) {
      setDisplay(to);
      return;
    }

    let frame;
    const duration = 220;
    const start = performance.now();

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setDisplay(to);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, isPureNumber, prefersReduced]);

  return <>{isPureNumber ? display.toLocaleString() : value}</>;
}

export function StatCardSkeleton() {
  return (
    <div className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-card animate-pulse space-y-3">
      <div className="flex items-center justify-between">
        <div className="h-3 w-24 bg-slate-200 rounded" />
        <div className="w-9 h-9 bg-slate-100 rounded-lg" />
      </div>
      <div className="h-7 w-28 bg-slate-200 rounded" />
      <div className="h-3 w-36 bg-slate-100 rounded" />
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-card overflow-hidden animate-pulse">
      <div className="h-10 bg-slate-50 border-b border-slate-200 px-4 flex items-center gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="h-3 flex-1 bg-slate-200 rounded" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-4 py-4 flex items-center gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div key={c} className="h-3.5 flex-1 bg-slate-100 rounded" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
