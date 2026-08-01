"use client";

import { KeyRound } from "lucide-react";
import { barButtonClass } from "@/components/ui/control";
import { Field } from "@/components/ui/field";
import { Popover } from "@/components/ui/popover";
import { useSettings } from "@/lib/settings/context";
import type { ServerInfo } from "@/lib/types";

interface ApiConfigProps {
  /** Servers declared by the loaded spec. */
  servers: ServerInfo[];
  /** The active base URL proposed requests are built against. */
  baseUrl: string;
  onBaseUrlChange: (url: string) => void;
}

const controlClass =
  "w-full rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-xs outline-none focus:border-stone-400 focus:ring-1 focus:ring-stone-300";

/**
 * Target-API configuration: which server/base URL requests are built against,
 * plus the reusable auth header pre-filled onto proposed requests. Both are also
 * editable from Settings → Requests.
 */
export function ApiConfig({ servers, baseUrl, onBaseUrlChange }: ApiConfigProps) {
  const { settings, patch } = useSettings();
  const r = settings.requests;
  const configured = r.authHeaderValue.trim().length > 0;
  const setReq = (partial: Partial<typeof r>) => patch({ requests: { ...r, ...partial } });

  // The select matches a declared server, or falls back to "custom" for overrides.
  const matched = servers.find((s) => s.url === baseUrl);
  const selectValue = matched ? matched.url : "custom";

  return (
    <Popover
      side="bottom"
      align="end"
      className="w-80"
      renderTrigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          title="Configure target API"
          className={barButtonClass}
        >
          <KeyRound size={14} />
          Target API
          {configured && <span className="h-1.5 w-1.5 rounded-full bg-method-get" />}
        </button>
      )}
    >
      <div className="flex flex-col gap-3">
        {servers.length > 0 && (
          <Field label="Server" htmlFor="target-server">
            <select
              id="target-server"
              value={selectValue}
              onChange={(e) => {
                if (e.target.value !== "custom") onBaseUrlChange(e.target.value);
              }}
              className="w-full truncate rounded-md border border-line bg-surface py-1.5 pl-2 pr-8 font-mono text-xs outline-none focus:border-stone-400 focus:ring-1 focus:ring-stone-300"
            >
              {servers.map((s) => (
                <option key={s.url} value={s.url}>
                  {s.description ? `${s.description} — ${s.url}` : s.url}
                </option>
              ))}
              <option value="custom">Custom…</option>
            </select>
          </Field>
        )}
        <Field label="Base URL" htmlFor="target-base-url">
          <input
            id="target-base-url"
            value={baseUrl}
            onChange={(e) => onBaseUrlChange(e.target.value)}
            placeholder="https://api.example.com"
            autoComplete="off"
            spellCheck={false}
            className={controlClass}
          />
        </Field>
        <div className="my-0.5 border-t border-line" />
        <Field label="Auth header name" htmlFor="quick-auth-name">
          <input
            id="quick-auth-name"
            value={r.authHeaderName}
            onChange={(e) => setReq({ authHeaderName: e.target.value })}
            placeholder="Authorization"
            autoComplete="off"
            spellCheck={false}
            className={controlClass}
          />
        </Field>
        <Field label="Auth header value" htmlFor="quick-auth-value">
          <input
            id="quick-auth-value"
            type="password"
            autoComplete="off"
            value={r.authHeaderValue}
            onChange={(e) => setReq({ authHeaderValue: e.target.value })}
            placeholder="Bearer …"
            className={controlClass}
          />
        </Field>
      </div>
    </Popover>
  );
}
