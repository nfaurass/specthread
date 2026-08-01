"use client";

import type { ReactNode } from "react";
import { SettingsProvider } from "@/lib/settings/context";

/** Client-side context providers shared by every route. */
export function Providers({ children }: { children: ReactNode }) {
  return <SettingsProvider>{children}</SettingsProvider>;
}
