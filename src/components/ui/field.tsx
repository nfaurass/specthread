import type { ReactNode } from "react";

interface FieldProps {
  label: string;
  /** Must match the `id` of the control rendered as children (for a11y). */
  htmlFor: string;
  children: ReactNode;
}

/** Labelled form control wrapper. */
export function Field({ label, htmlFor, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-[11px] font-medium text-stone-600">
        {label}
      </label>
      {children}
    </div>
  );
}
