"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

interface CopyButtonProps {
  value: string;
  className?: string;
  label?: string;

  bare?: boolean;
}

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
    } catch {}
  }

  const chrome = bare
    ? "hover:bg-black/5 dark:hover:bg-white/10"
    : "border border-line/70 bg-surface/90 shadow-xs backdrop-blur hover:bg-surface-muted";

  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? "Copied" : label}
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-lg p-1.5 text-stone-500 transition hover:text-stone-800 ${chrome} ${className}`}
    >
      {copied ? (
        <Check key="done" size={14} className="animate-pop text-positive" />
      ) : (
        <Copy key="copy" size={14} />
      )}
    </button>
  );
}
