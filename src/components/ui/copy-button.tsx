"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

interface CopyButtonProps {
  value: string;
  className?: string;
  label?: string;
  /** Drop the border/background — for sitting inline next to other content. */
  bare?: boolean;
}

/** Small icon button that copies `value` and briefly confirms with a check. */
export function CopyButton({
  value,
  className = "",
  label = "Copy",
  bare = false
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard unavailable — nothing useful to do */
    }
  }

  const chrome = bare
    ? "hover:bg-surface-sunken"
    : "border border-line bg-surface hover:border-stone-300";

  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? "Copied" : label}
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-md p-1.5 text-stone-600 transition-colors hover:text-stone-700 ${chrome} ${className}`}
    >
      {copied ? <Check size={14} className="text-method-get" /> : <Copy size={14} />}
    </button>
  );
}
