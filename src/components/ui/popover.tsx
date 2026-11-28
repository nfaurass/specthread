"use client";

import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { createPortal } from "react-dom";
import { useClickOutside } from "@/lib/hooks/use-click-outside";

interface PopoverProps {
  renderTrigger: (state: { open: boolean; toggle: () => void }) => ReactNode;
  children: ReactNode;

  side?: "top" | "bottom";

  align?: "start" | "end";

  className?: string;
}

const OFFSET = 8;
const VIEWPORT_MARGIN = 12;

export function Popover({
  renderTrigger,
  children,
  side = "bottom",
  align = "start",
  className = ""
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  const insideRefs = useMemo(() => [triggerRef, panelRef], []);
  useClickOutside(insideRefs, open, close);

  const reposition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = panelRef.current?.offsetWidth ?? 0;

    const maxLeft = Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN);
    const left = Math.min(
      Math.max(align === "end" ? rect.right - width : rect.left, VIEWPORT_MARGIN),
      maxLeft
    );

    const next: CSSProperties = { left, maxWidth: vw - VIEWPORT_MARGIN * 2 };
    if (side === "bottom") {
      next.top = rect.bottom + OFFSET;
      next.maxHeight = Math.max(160, vh - rect.bottom - OFFSET - VIEWPORT_MARGIN);
    } else {
      next.bottom = vh - rect.top + OFFSET;
      next.maxHeight = Math.max(160, rect.top - OFFSET - VIEWPORT_MARGIN);
    }
    setStyle(next);
  }, [align, side]);

  useLayoutEffect(() => {
    if (open) reposition();
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, reposition]);

  const motion = {
    "top-start": "origin-bottom-left animate-pop-up",
    "top-end": "origin-bottom-right animate-pop-up",
    "bottom-start": "origin-top-left animate-pop",
    "bottom-end": "origin-top-right animate-pop"
  }[`${side}-${align}`];

  return (
    <div ref={triggerRef} className="relative">
      {renderTrigger({ open, toggle })}
      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={style}
            className={`fixed z-100 overflow-y-auto rounded-2xl border border-line/70 bg-surface p-3.5 shadow-xl ${motion} ${className}`}
          >
            {children}
          </div>,
          document.body
        )}
    </div>
  );
}
