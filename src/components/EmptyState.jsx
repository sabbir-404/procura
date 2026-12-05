import React from 'react';

export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="py-12 px-4 text-center flex flex-col items-center justify-center gap-2.5 max-w-md mx-auto">
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-400 flex items-center justify-center">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="text-xs text-slate-500 leading-relaxed">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
