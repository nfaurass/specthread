"use client";

import { Check, Pencil, Play, Plus, RotateCw, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MethodChip } from "@/components/endpoints/method-chip";
import { CodeBlock } from "@/components/ui/code-block";
import { CopyButton } from "@/components/ui/copy-button";
import {
  activeAuthOption,
  applyAuthChoice,
  applyParamValues,
  initialParamValues,
  paramKey,
  parseDraft,
  toCurl,
  validateParamValue
} from "@/core";
import {
  type ExecuteResult,
  HTTP_METHODS,
  type HttpMethod,
  type Parameter,
  type ProposedRequest
} from "@/lib/types";
import { ResponsePanel } from "./response-panel";

interface RequestCardProps {
  request: ProposedRequest;
  result?: ExecuteResult;
  running: boolean;

  handle: string;
  onConfirm: () => void;
  onEdit: (request: ProposedRequest) => void;
}

type Tab = "params" | "body" | "headers" | "curl" | "response";

const editInputClass =
  "w-full rounded-lg border border-line/80 bg-surface px-2.5 py-2 font-mono text-xs outline-none transition placeholder:text-stone-400 hover:border-stone-300 focus:border-accent/50 focus:ring-4 focus:ring-accent/15";

const softActionClass =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-surface-sunken hover:text-stone-900 disabled:opacity-50";

const primaryActionClass =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:brightness-110 disabled:opacity-50 disabled:hover:brightness-100";

export function RequestCard({
  request,
  result,
  running,
  handle,
  onConfirm,
  onEdit
}: RequestCardProps) {
  const params = request.parameters ?? [];
  const hasParams = params.length > 0;
  const paramValues = request.paramValues ?? initialParamValues(params);
  const hasParamError = params.some(
    (p) => validateParamValue(p, paramValues[paramKey(p)] ?? "") !== null
  );

  const tabs = useMemo<{ id: Tab; label: string }[]>(
    () => [
      ...(hasParams ? [{ id: "params" as const, label: "Params" }] : []),
      { id: "body", label: "Body" },
      { id: "headers", label: "Headers" },
      { id: "curl", label: "cURL" },
      { id: "response", label: "Response" }
    ],
    [hasParams]
  );

  const [tab, setTab] = useState<Tab>(hasParams ? "params" : "body");
  const [editing, setEditing] = useState(false);
  const done = result !== undefined;
  const ok = result ? result.status >= 200 && result.status < 300 : false;

  const headerEntries = Object.entries(request.headers);
  const curl = useMemo(() => toCurl(request), [request]);

  useEffect(() => {
    if (result) setTab("response");
  }, [result]);

  if (editing) {
    return (
      <RequestEditor
        request={request}
        onCancel={() => setEditing(false)}
        onSave={(next) => {
          onEdit(next);
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="min-w-0 animate-rise overflow-hidden rounded-2xl border border-line/70 bg-surface shadow-sm">
      <div className="flex items-center gap-2 px-3.5 py-3">
        <span
          title="The ID the assistant uses to find this run"
          className="shrink-0 select-none rounded-full bg-surface-muted px-2 py-1 font-mono text-[10px] font-medium text-stone-500"
        >
          #{handle}
        </span>
        <MethodChip method={request.method} className="h-7 min-w-16" />
        <div className="flex min-w-0 flex-1 items-center gap-1 rounded-xl bg-surface-muted py-0.5 pl-3 pr-1">
          <code
            className="min-w-0 flex-1 truncate font-mono text-xs text-stone-800"
            title={request.url}
          >
            {request.url}
          </code>
          <CopyButton value={request.url} label="Copy URL" bare className="shrink-0" />
        </div>
        {done && (
          <span
            className={`inline-flex shrink-0 animate-pop items-center gap-1 rounded-full px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              ok ? "bg-positive/12 text-positive" : "bg-method-delete/12 text-method-delete"
            }`}
          >
            {result?.status} {result?.statusText}
          </span>
        )}
        <button
          type="button"
          onClick={() => setEditing(true)}
          disabled={running}
          title="Edit this request"
          className={softActionClass}
        >
          <Pencil size={13} />
          Edit
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={running || hasParamError}
          title={
            hasParamError
              ? "Fix the highlighted parameters first"
              : done
                ? "Run this request again"
                : "Execute this request"
          }
          className={`${primaryActionClass} ${running ? "animate-shimmer" : ""}`}
        >
          {done ? <RotateCw size={13} /> : <Play size={13} fill="currentColor" />}
          {running ? "Running" : done ? "Run again" : "Execute"}
        </button>
      </div>

      {request.rationale && (
        <p className="px-4 pb-3 text-[13px] leading-relaxed text-stone-600">{request.rationale}</p>
      )}

      <AuthBar request={request} onEdit={onEdit} />

      {hasParamError && (
        <p className="px-4 pb-3 text-xs text-method-delete">
          Some parameters need fixing. Check the Params tab before you run this.
        </p>
      )}

      <div className="flex items-center gap-1 px-3 pb-2.5">
        {tabs.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                on
                  ? "bg-surface-muted text-stone-900"
                  : "text-stone-500 hover:bg-surface-muted/60 hover:text-stone-800"
              }`}
            >
              {t.label}
              {t.id === "response" && done && (
                <span className="ml-1.5 inline-block h-1.5 w-1.5 animate-pop rounded-full bg-positive align-middle" />
              )}
            </button>
          );
        })}
      </div>

      <div
        key={tab}
        className="max-h-80 min-h-16 animate-fade-in overflow-auto border-t border-line/60 bg-sidebar"
      >
        {tab === "params" && <ParamEditor request={request} onEdit={onEdit} />}

        {tab === "body" &&
          (request.body === undefined ? (
            <Empty>No body.</Empty>
          ) : (
            <CodeBlock code={JSON.stringify(request.body, null, 2)} scroll={false} />
          ))}

        {tab === "headers" &&
          (headerEntries.length === 0 ? (
            <Empty>No headers.</Empty>
          ) : (
            <dl className="flex flex-col divide-y divide-line">
              {headerEntries.map(([name, val]) => (
                <div key={name} className="flex gap-3 px-3 py-1.5 font-mono text-[11px]">
                  <dt className="w-32 shrink-0 text-stone-600">{name}</dt>
                  <dd className="min-w-0 break-all text-stone-700">{val}</dd>
                </div>
              ))}
            </dl>
          ))}

        {tab === "curl" && (
          <CodeBlock code={curl} className="whitespace-pre-wrap break-all" scroll={false} />
        )}

        {tab === "response" &&
          (result ? (
            <ResponsePanel result={result} />
          ) : (
            <Empty>{running ? "Running" : "Run it to see the response."}</Empty>
          ))}
      </div>
    </div>
  );
}

interface HeaderRow {
  id: string;
  name: string;
  value: string;
}

let rowCounter = 0;
function rowId(): string {
  rowCounter += 1;
  return `h-${rowCounter}`;
}

function RequestEditor({
  request,
  onCancel,
  onSave
}: {
  request: ProposedRequest;
  onCancel: () => void;
  onSave: (request: ProposedRequest) => void;
}) {
  const [method, setMethod] = useState<HttpMethod>(request.method);
  const [url, setUrl] = useState(request.url);
  const [rows, setRows] = useState<HeaderRow[]>(() =>
    Object.entries(request.headers).map(([name, value]) => ({ id: rowId(), name, value }))
  );
  const [bodyText, setBodyText] = useState(() =>
    request.body === undefined ? "" : JSON.stringify(request.body, null, 2)
  );
  const [bodyError, setBodyError] = useState<string | null>(null);

  const setRow = (id: string, partial: Partial<HeaderRow>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...partial } : r)));
  const addRow = () => setRows((prev) => [...prev, { id: rowId(), name: "", value: "" }]);
  const removeRow = (id: string) => setRows((prev) => prev.filter((r) => r.id !== id));

  function save() {
    const result = parseDraft(request, { method, url, headers: rows, bodyText });
    if (!result.ok) {
      setBodyError(result.error);
      return;
    }
    onSave(result.request);
  }

  return (
    <div className="animate-fade-in overflow-hidden rounded-2xl border border-accent/40 bg-surface shadow-md ring-4 ring-accent/8">
      <div className="flex items-center gap-2 px-3.5 py-3">
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as HttpMethod)}
          aria-label="Method"
          autoComplete="off"
          className="shrink-0 rounded-lg border border-line/80 bg-surface py-2 pl-2.5 font-mono text-xs outline-none transition hover:border-stone-300 focus:border-accent/50 focus:ring-4 focus:ring-accent/15"
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="Request URL"
          autoComplete="off"
          spellCheck={false}
          className={`${editInputClass} flex-1`}
        />
        <button
          type="button"
          onClick={onCancel}
          title="Discard changes"
          className={softActionClass}
        >
          <X size={13} />
          Cancel
        </button>
        <button type="button" onClick={save} title="Apply changes" className={primaryActionClass}>
          <Check size={13} />
          Save
        </button>
      </div>

      <div className="flex flex-col gap-5 border-t border-line/60 bg-sidebar px-4 py-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-700">Headers</span>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent transition hover:opacity-70"
            >
              <Plus size={13} />
              Add
            </button>
          </div>
          {rows.length === 0 ? (
            <p className="text-xs text-stone-500">No headers.</p>
          ) : (
            rows.map((r) => (
              <div key={r.id} className="flex items-center gap-2">
                <input
                  value={r.name}
                  onChange={(e) => setRow(r.id, { name: e.target.value })}
                  placeholder="Header"
                  aria-label="Header name"
                  autoComplete="off"
                  spellCheck={false}
                  className={`${editInputClass} flex-1`}
                />
                <input
                  value={r.value}
                  onChange={(e) => setRow(r.id, { value: e.target.value })}
                  placeholder="Value"
                  aria-label="Header value"
                  autoComplete="off"
                  spellCheck={false}
                  className={`${editInputClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={() => removeRow(r.id)}
                  title="Remove header"
                  className="shrink-0 rounded-full p-1.5 text-stone-400 transition hover:bg-method-delete/10 hover:text-method-delete"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-stone-700">Body</span>
          <textarea
            value={bodyText}
            onChange={(e) => {
              setBodyText(e.target.value);
              if (bodyError) setBodyError(null);
            }}
            rows={6}
            placeholder="JSON, or leave empty for no body"
            aria-label="Request body"
            autoComplete="off"
            spellCheck={false}
            className={`${editInputClass} resize-y leading-relaxed`}
          />
          {bodyError && <p className="text-xs text-method-delete">{bodyError}</p>}
        </div>
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-3 py-7 text-center text-xs text-stone-500">{children}</div>;
}

function AuthBar({
  request,
  onEdit
}: {
  request: ProposedRequest;
  onEdit: (request: ProposedRequest) => void;
}) {
  const options = request.authOptions ?? [];
  if (options.length === 0) return null;

  const choice = request.authChoice ?? 0;
  const active = activeAuthOption(request);

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pb-3 text-[11px]">
      <span className="font-medium text-stone-500">Auth</span>
      {options.length > 1 ? (
        <select
          value={choice}
          onChange={(e) => onEdit(applyAuthChoice(request, Number(e.target.value)))}
          aria-label="Authentication scheme"
          className="rounded-lg border border-line/80 bg-surface py-1 pl-2 font-mono text-[11px] outline-none transition hover:border-stone-300 focus:border-accent/50 focus:ring-4 focus:ring-accent/15"
        >
          {options.map((o, i) => (
            <option key={o.label} value={i}>
              {o.label}
              {o.satisfied ? "" : " (no credential)"}
            </option>
          ))}
        </select>
      ) : (
        <span className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-stone-600">
          {active?.label}
        </span>
      )}
      {active && !active.satisfied && (
        <span className="text-method-delete">No credential yet. Add one under Target API.</span>
      )}
    </div>
  );
}

function ParamEditor({
  request,
  onEdit
}: {
  request: ProposedRequest;
  onEdit: (request: ProposedRequest) => void;
}) {
  const params = request.parameters ?? [];
  const [values, setValues] = useState<Record<string, string>>(
    () => request.paramValues ?? initialParamValues(params)
  );

  if (params.length === 0) return <Empty>This endpoint has no parameters.</Empty>;

  const update = (param: Parameter, value: string) => {
    const next = { ...values, [paramKey(param)]: value };
    setValues(next);
    onEdit(applyParamValues(request, next));
  };

  const pathLocked = !request.target;

  return (
    <div className="flex flex-col divide-y divide-line">
      {params.map((p) => {
        const key = paramKey(p);
        const value = values[key] ?? "";
        const error = validateParamValue(p, value);
        const readOnly = p.location === "path" && pathLocked;
        return (
          <div key={key} className="flex flex-col gap-1.5 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="break-all font-mono font-semibold text-stone-800">{p.name}</span>
              <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-[10px] text-stone-600">
                {p.location}
              </span>
              <span className="font-mono text-stone-500">{p.type}</span>
              {p.required && (
                <span className="text-[10px] font-semibold uppercase tracking-wide text-method-delete">
                  required
                </span>
              )}
            </div>
            {p.description && (
              <p className="break-words text-[11px] leading-relaxed text-stone-600">
                {p.description}
              </p>
            )}
            <input
              value={value}
              onChange={(e) => update(p, e.target.value)}
              readOnly={readOnly}
              placeholder={p.required ? "required" : "optional"}
              aria-label={`${p.name} value`}
              aria-invalid={error !== null}
              autoComplete="off"
              spellCheck={false}
              title={readOnly ? "Edit this path value in the request URL" : undefined}
              className={`${editInputClass} ${
                error
                  ? "border-method-delete focus:border-method-delete focus:ring-method-delete/30"
                  : ""
              } ${readOnly ? "opacity-60" : ""}`}
            />
            {error && <p className="text-[11px] text-method-delete">{error}</p>}
          </div>
        );
      })}
    </div>
  );
}
