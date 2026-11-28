"use client";

import { KeyRound } from "lucide-react";
import { barButtonClass, noAutofill } from "@/components/ui/control";
import { Field } from "@/components/ui/field";
import { Popover } from "@/components/ui/popover";
import { useSettings } from "@/lib/settings/context";
import type { SchemeCredential, SecurityScheme, ServerInfo } from "@/lib/types";

interface ApiConfigProps {
  servers: ServerInfo[];

  securitySchemes: SecurityScheme[];

  baseUrl: string;
  onBaseUrlChange: (url: string) => void;
}

const controlClass =
  "w-full rounded-lg border border-line/80 bg-surface px-2.5 py-2 font-mono text-xs outline-none transition placeholder:text-stone-400 hover:border-stone-300 focus:border-accent/50 focus:ring-4 focus:ring-accent/15";

function schemeHint(scheme: SecurityScheme): string {
  if (scheme.type === "apiKey") {
    return `Sent in the ${scheme.in ?? "header"} as ${scheme.paramName ?? scheme.key}`;
  }
  if (scheme.type === "http") {
    const s = (scheme.scheme ?? "").toLowerCase();
    if (s === "basic") return "Basic auth with a username and password";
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
          {configured && <span className="h-1.5 w-1.5 animate-pop rounded-full bg-positive" />}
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
              className="w-full truncate rounded-lg border border-line/80 bg-surface py-2 pl-2.5 font-mono text-xs outline-none transition hover:border-stone-300 focus:border-accent/50 focus:ring-4 focus:ring-accent/15"
            >
              {servers.map((s) => (
                <option key={s.url} value={s.url}>
                  {s.description ? `${s.description} (${s.url})` : s.url}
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

        <div className="my-0.5 border-t border-line/60" />

        {hasSchemes ? (
          <div className="flex flex-col gap-3.5">
            <p className="text-xs font-semibold text-stone-500">Authentication</p>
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
