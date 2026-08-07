"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

type Theme = "light" | "dark";

const STORAGE_KEY = "specthread.theme";

function currentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => setTheme(currentTheme()), []);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const stopTransitions = document.createElement("style");
    stopTransitions.textContent = "*,*::before,*::after{transition:none !important}";
    document.head.appendChild(stopTransitions);
    document.documentElement.setAttribute("data-theme", next);
    void document.body.offsetHeight;
    requestAnimationFrame(() => stopTransitions.remove());
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {}
    setTheme(next);
  };

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-stone-600 transition-colors hover:bg-surface-sunken hover:text-stone-800"
    >
      {isDark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
