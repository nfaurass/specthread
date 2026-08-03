/**
 * Shared class strings for the controls that sit side by side in the spec bar
 * (mode toggle, Load, settings, API config, change spec). Keeping one fixed
 * height here stops them drifting out of alignment as new ones are added.
 */

/** Bordered secondary button — 32px tall to match every other bar control. */
export const barButtonClass =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-surface-sunken hover:text-stone-800";

/** Square icon-only variant of the bar button. */
export const barIconButtonClass =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-stone-600 transition-colors hover:border-stone-300 hover:bg-surface-sunken hover:text-stone-800";

/** Filled primary bar button (Load). */
export const barPrimaryClass =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md bg-stone-900 px-4 text-xs font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-50 disabled:hover:bg-stone-900";

/** The spec-bar text input / textarea shell — same 32px min height. */
export const barInputClass =
  "h-8 rounded-md border border-line bg-surface px-3 font-mono text-xs outline-none placeholder:font-sans placeholder:text-stone-600 focus:border-accent/70 focus:ring-1 focus:ring-accent/20";

/** A read-only info chip in the spec bar (metadata badges, the URL pill) — 32px tall. */
export const barChipClass =
  "inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line bg-surface-sunken px-2.5 text-[11px] font-medium text-stone-600";

/**
 * Spread onto any field to fully disable autofill — the browser's own suggestions
 * plus the common password managers (1Password / LastPass / Dashlane), which
 * otherwise pop up on secret-looking inputs even with `autocomplete="off"`.
 */
export const noAutofill = {
  autoComplete: "off",
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-form-type": "other"
} as const;
