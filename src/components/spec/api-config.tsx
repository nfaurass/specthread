"use client";

import { KeyRound } from "lucide-react";
import { barButtonClass, noAutofill } from "@/components/ui/control";
import { Field } from "@/components/ui/field";
import { Popover } from "@/components/ui/popover";
import { useSettings } from "@/lib/settings/context";
import type { SchemeCredential, SecurityScheme, ServerInfo } from "@/lib/types";

interface ApiConfigProps {
  /** Servers declared by the loaded spec. */
  servers: ServerInfo[];
  /** Security schemes declared by the loaded spec (drives the auth inputs). */
  securitySchemes: SecurityScheme[];
  /** The active base URL proposed requests are built against. */
  baseUrl: string;
  onBaseUrlChange: (url: string) => void;
}

const controlClass =
  "w-full rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-xs outline-none focus:border-stone-400 focus:ring-1 focus:ring-stone-300";

/** Where an apiKey scheme sends its value, or how an http scheme carries its token. */
function schemeHint(scheme: SecurityScheme): string {
  if (scheme.type === "apiKey") {
    return `Sent as ${scheme.in ?? "header"} · ${scheme.paramName ?? scheme.key}`;
  }
  if (scheme.type === "http") {
    const s = (scheme.scheme ?? "").toLowerCase();
    if (s === "basic") return "HTTP Basic · username + password";
    return `Sent as Authorization: Bearer${scheme.bearerFormat ? ` (${scheme.bearerFormat})` : ""}`;
  }
  return "Sent as Authorization: Bearer";
}

function isBasic(scheme: SecurityScheme): boolean {
  return scheme.type === "http" && (scheme.scheme ?? "").toLowerCase() === "basic";
}

function isFilled(scheme: SecurityScheme, cred: SchemeCredential | undefined): boolean {
  if (!cred) return false;
  if (isBasic(scheme)) return Boolean(cred.username?.trim());
  return Boolean(cred.value?.trim());
}

/**
 * Target-API configuration: which server/base URL requests are built against,
 * plus authentication. When the spec declares security schemes we render an input
 * per scheme (spec-driven, so keys land wherever the spec says); otherwise we fall
 * back to a manual header name/value. Both are also editable in Settings.
 */
export function ApiConfig({ servers, securitySchemes, baseUrl, onBaseUrlChange }: ApiConfigProps) {
  const { settings, patch } = useSettings();
  const r = settings.requests;
  const setReq = (partial: Partial<typeof r>) => patch({ requests: { ...r, ...partial } });
  const setCred = (key: string, partial: Partial<SchemeCredential>) =>
    setReq({ credentials: { ...r.credentials, [key]: { ...r.credentials[key], ...partial } } });

  const hasSchemes = securitySchemes.length > 0;
  const configured = hasSchemes
    ? securitySchemes.some((s) => isFilled(s, r.credentials[s.key]))
    : r.authHeaderValue.trim().length > 0;

  // The select matches a declared server, or falls back to "custom" for overrides.
  const matched = servers.find((s) => s.url === baseUrl);
  const selectValue = matched ? matched.url : "custom";

  return (
    <Popover
      side="bottom"
      align="end"
      className="max-h-[70vh] w-80 overflow-y-auto"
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
              {...noAutofill}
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
            {...noAutofill}
            spellCheck={false}
            className={controlClass}
          />
        </Field>

        <div className="my-0.5 border-t border-line" />

        {hasSchemes ? (
          <div className="flex flex-col gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Authentication
            </p>
            {securitySchemes.map((scheme) => (
              <SchemeInput
                key={scheme.key}
                scheme={scheme}
                cred={r.credentials[scheme.key]}
                onChange={(partial) => setCred(scheme.key, partial)}
              />
            ))}
          </div>
        ) : (
          <>
            <Field label="Auth header name" htmlFor="quick-auth-name">
              <input
                id="quick-auth-name"
                value={r.authHeaderName}
                onChange={(e) => setReq({ authHeaderName: e.target.value })}
                placeholder="Authorization"
                {...noAutofill}
                spellCheck={false}
                className={controlClass}
              />
            </Field>
            <Field label="Auth header value" htmlFor="quick-auth-value">
              <input
                id="quick-auth-value"
                type="password"
                {...noAutofill}
                value={r.authHeaderValue}
                onChange={(e) => setReq({ authHeaderValue: e.target.value })}
                placeholder="Bearer …"
                className={controlClass}
              />
            </Field>
          </>
        )}
      </div>
    </Popover>
  );
}

/** One scheme's credential input(s): a single value, or username + password for basic. */
function SchemeInput({
  scheme,
  cred,
  onChange
}: {
  scheme: SecurityScheme;
  cred: SchemeCredential | undefined;
  onChange: (partial: Partial<SchemeCredential>) => void;
}) {
  const base = `cred-${scheme.key}`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-0.5">
        <span className="break-words font-mono text-xs font-medium text-stone-800">
          {scheme.key}
        </span>
        <span className="text-[10px] text-stone-500">{schemeHint(scheme)}</span>
      </div>
      {isBasic(scheme) ? (
        <div className="flex flex-col gap-1.5">
          <input
            id={`${base}-user`}
            value={cred?.username ?? ""}
            onChange={(e) => onChange({ username: e.target.value })}
            placeholder="Username"
            {...noAutofill}
            spellCheck={false}
            className={controlClass}
          />
          <input
            id={`${base}-pass`}
            type="password"
            value={cred?.password ?? ""}
            onChange={(e) => onChange({ password: e.target.value })}
            placeholder="Password"
            {...noAutofill}
            className={controlClass}
          />
        </div>
      ) : (
        <input
          id={`${base}-value`}
          type="password"
          value={cred?.value ?? ""}
          onChange={(e) => onChange({ value: e.target.value })}
          placeholder={scheme.type === "apiKey" ? "API key" : "Access token"}
          {...noAutofill}
          className={controlClass}
        />
      )}
    </div>
  );
}
