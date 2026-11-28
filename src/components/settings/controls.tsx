import type { ReactNode } from "react";

export const controlClass =
  "rounded-lg border border-line/80 bg-surface px-3 py-2 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 hover:border-stone-300 focus:border-accent/50 focus:ring-4 focus:ring-accent/15";

export const secondaryButtonClass =
  "inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-surface-sunken hover:text-stone-900 disabled:opacity-50";

export const destructiveButtonClass =
  "inline-flex items-center gap-1.5 rounded-full bg-method-delete/10 px-3.5 py-1.5 text-xs font-medium text-method-delete transition hover:bg-method-delete/15";

interface SectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function Section({ title, description, children }: SectionProps) {
  return (
    <section className="flex animate-rise flex-col gap-3">
      <div className="px-1">
        <h2 className="text-lg font-semibold tracking-tight text-stone-900">{title}</h2>
        {description && (
          <p className="mt-1 text-[13px] leading-relaxed text-stone-500">{description}</p>
        )}
      </div>
      <div className="flex flex-col divide-y divide-line/60 overflow-hidden rounded-2xl border border-line/70 bg-surface shadow-xs">
        {children}
      </div>
    </section>
  );
}

interface SettingRowProps {
  label: string;
  description?: string;
  htmlFor?: string;

  stack?: boolean;
  children: ReactNode;
}

export function SettingRow({ label, description, htmlFor, stack, children }: SettingRowProps) {
  return (
    <div
      className={`flex gap-4 px-5 py-3.5 ${stack ? "flex-col" : "items-center justify-between"}`}
    >
      <div className="min-w-0">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-medium text-stone-900">
            {label}
          </label>
        ) : (
          <span className="text-sm font-medium text-stone-900">{label}</span>
        )}
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{description}</p>
        )}
      </div>
      <div className={stack ? "w-full" : "shrink-0"}>{children}</div>
    </div>
  );
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
