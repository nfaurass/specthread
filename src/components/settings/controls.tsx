import type { ReactNode } from "react";

/** Shared class for text-like settings controls. */
export const controlClass =
  "rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm text-stone-800 outline-none focus:border-stone-400 focus:ring-1 focus:ring-stone-300";

interface SectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

/** A titled group of setting rows rendered as one card. */
export function Section({ title, description, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold text-stone-800">{title}</h2>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-stone-600">{description}</p>
        )}
      </div>
      <div className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
        {children}
      </div>
    </section>
  );
}

interface SettingRowProps {
  label: string;
  description?: string;
  htmlFor?: string;
  /** Stack the control beneath the label (for wide controls like textareas). */
  stack?: boolean;
  children: ReactNode;
}

export function SettingRow({ label, description, htmlFor, stack, children }: SettingRowProps) {
  return (
    <div className={`flex gap-4 px-4 py-3 ${stack ? "flex-col" : "items-center justify-between"}`}>
      <div className="min-w-0">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-medium text-stone-800">
            {label}
          </label>
        ) : (
          <span className="text-sm font-medium text-stone-800">{label}</span>
        )}
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-stone-600">{description}</p>
        )}
      </div>
      <div className={stack ? "w-full" : "shrink-0"}>{children}</div>
    </div>
  );
}

/** Stable-ish id for newly-added list rows (models, header pairs). */
export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
