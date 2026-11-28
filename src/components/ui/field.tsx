import type { ReactNode } from "react";

interface FieldProps {
  label: string;

  htmlFor: string;
  children: ReactNode;
}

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
