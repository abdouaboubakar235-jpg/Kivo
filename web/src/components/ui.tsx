import type { ReactNode } from 'react';

export function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-5 w-9 rounded-full bg-slate-700 transition peer-checked:bg-emerald-500">
        <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition peer-checked:translate-x-4" />
      </span>
      {label && <span className="text-slate-300">{label}</span>}
    </label>
  );
}

const STATUS_STYLES: Record<string, string> = {
  idle: 'bg-slate-700 text-slate-200',
  running: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
  disabled: 'bg-slate-800 text-slate-500',
  error: 'bg-red-500/20 text-red-300 border border-red-500/40',
  active: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40',
  inactive: 'bg-slate-800 text-slate-400',
  validated: 'bg-emerald-500/20 text-emerald-300',
  needs_review: 'bg-amber-500/20 text-amber-300',
  rejected: 'bg-red-500/20 text-red-300',
};

export function Badge({ value }: { value: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[value] ?? 'bg-slate-700 text-slate-200'}`}>{value}</span>;
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  type = 'button',
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  type?: 'button' | 'submit';
  disabled?: boolean;
}) {
  const styles = {
    primary: 'bg-indigo-500 hover:bg-indigo-400 text-white',
    ghost: 'border border-slate-700 hover:border-slate-500 text-slate-200',
    danger: 'bg-red-500/80 hover:bg-red-500 text-white',
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:opacity-40 ${styles}`}>
      {children}
    </button>
  );
}
