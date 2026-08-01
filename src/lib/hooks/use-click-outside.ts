import { type RefObject, useEffect } from "react";

/**
 * Dismiss a floating element on outside pointer-down or Escape, but only while
 * `active`. Pass a stable `onDismiss` (e.g. from `useCallback`).
 */
export function useClickOutside(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onDismiss: () => void
): void {
  useEffect(() => {
    if (!active) return;
    function onPointer(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onDismiss();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, active, onDismiss]);
}
