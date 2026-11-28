export const barButtonClass =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-surface-sunken hover:text-stone-800";

export const barPrimaryClass =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md bg-inverse px-4 text-xs font-medium text-inverse-fg transition-colors hover:bg-inverse/85 disabled:opacity-50 disabled:hover:bg-inverse";

export const barInputClass =
  "h-8 rounded-md border border-line bg-surface px-3 font-mono text-xs outline-none placeholder:font-sans placeholder:text-stone-600 focus:border-accent/70 focus:ring-1 focus:ring-accent/20";

export const barChipClass =
  "inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line bg-surface-sunken px-2.5 text-[11px] font-medium text-stone-600";

export const noAutofill = {
  autoComplete: "off",
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-form-type": "other"
} as const;
