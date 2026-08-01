"use client";

import { type ReactNode, useCallback, useRef, useState } from "react";
import { useClickOutside } from "@/lib/hooks/use-click-outside";

interface PopoverProps {
  /** Render the trigger; call `toggle` to open/close. */
  renderTrigger: (state: { open: boolean; toggle: () => void }) => ReactNode;
  children: ReactNode;
  /** Open above or below the trigger. */
  side?: "top" | "bottom";
  /** Align the panel's left or right edge to the trigger. */
  align?: "start" | "end";
  /** Extra panel classes (e.g. width). */
  className?: string;
}

/** Anchored floating panel with outside-click / Escape dismissal. */
export function Popover({
  renderTrigger,
  children,
  side = "bottom",
  align = "start",
  className = ""
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  useClickOutside(ref, open, close);

  const position = `${side === "top" ? "bottom-full mb-2" : "top-full mt-2"} ${
    align === "end" ? "right-0" : "left-0"
  }`;

  return (
    <div ref={ref} className="relative">
      {renderTrigger({ open, toggle })}
      {open && (
        <div
          className={`absolute z-20 rounded-lg border border-line bg-surface p-3 shadow-lg ${position} ${className}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
