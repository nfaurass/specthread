export const barButtonClass =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-surface-muted px-3.5 text-[13px] font-medium text-stone-700 transition hover:bg-surface-sunken hover:text-stone-900";

export const barPrimaryClass =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-medium text-white shadow-xs transition hover:brightness-110 disabled:opacity-50 disabled:hover:brightness-100";

export const barInputClass =
  "h-9 rounded-xl border border-transparent bg-surface-muted px-3.5 font-mono text-xs outline-none transition placeholder:font-sans placeholder:text-[13px] placeholder:text-stone-500 hover:bg-surface-sunken/70 focus:border-accent/50 focus:bg-surface focus:ring-4 focus:ring-accent/15";

export const barChipClass =
  "inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-surface-muted px-3 text-[11px] font-medium text-stone-600";

export const noAutofill = {
  autoComplete: "off",
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-form-type": "other"
} as const;
