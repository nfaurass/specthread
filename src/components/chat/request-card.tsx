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
  /** Short, stable handle (e.g. `r7`) the assistant uses to refer to this run. */
  handle: string;
  onConfirm: () => void;
  onEdit: (request: ProposedRequest) => void;
}

type Tab = "params" | "body" | "headers" | "curl" | "response";

const editInputClass =
  "w-full rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-xs outline-none focus:border-accent/70 focus:ring-1 focus:ring-accent/20";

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

  // Lead with Params when the spec declares any, so required ones aren't missed.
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

  // Jump to the response once it lands.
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
    <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
      {/* Request line: id · method · copiable URL · run controls */}
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span
          title="Response id — how the assistant refers to this run when looking it up"
          className="shrink-0 select-none rounded-md border border-line bg-sidebar px-1.5 py-1 font-mono text-[10px] font-medium text-stone-500"
        >
          #{handle}
        </span>
        <MethodChip method={request.method} className="h-7 min-w-16" />
        <div className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-line bg-sidebar pl-2.5 pr-1">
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
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              ok
                ? "border-positive/30 bg-positive/15 text-positive"
                : "border-method-delete/30 bg-method-delete/15 text-method-delete"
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
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-surface-sunken disabled:opacity-60"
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
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-transparent bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/85 disabled:opacity-60"
        >
          {done ? <RotateCw size={13} /> : <Play size={13} />}
          {running ? "Running…" : done ? "Run again" : "Execute"}
        </button>
      </div>

      {request.rationale && (
        <p className="px-3 pb-2 text-xs leading-relaxed text-stone-600">{request.rationale}</p>
      )}

      <AuthBar request={request} onEdit={onEdit} />

      {hasParamError && (
        <p className="px-3 pb-2 text-xs text-method-delete">
          Some parameters need attention — fix the highlighted values in the Params tab before
          running.
        </p>
      )}

      {/* Tab bar */}
      <div className="flex items-center gap-1 border-b border-line px-2">
        {tabs.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`-mb-px border-b-2 px-2.5 py-1.5 text-xs font-medium transition-colors ${
                on
                  ? "border-accent text-stone-800"
                  : "border-transparent text-stone-600 hover:text-stone-700"
              }`}
            >
              {t.label}
              {t.id === "response" && done && (
                <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-positive align-middle" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content — floor matches the empty Body height so tabs don't jump. */}
      <div className="max-h-80 min-h-16 overflow-auto bg-sidebar">
        {tab === "params" && <ParamEditor request={request} onEdit={onEdit} />}

        {tab === "body" &&
          (request.body === undefined ? (
            <Empty>This request has no body.</Empty>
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
            <Empty>{running ? "Running the request…" : "Execute to see the response."}</Empty>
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

/** Full edit surface for a proposed request — method, URL, headers, and body. */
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
    <div className="overflow-hidden rounded-xl border border-accent/40 bg-surface shadow-sm">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as HttpMethod)}
          aria-label="Method"
          autoComplete="off"
          className="shrink-0 rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-xs outline-none focus:border-accent/70 focus:ring-1 focus:ring-accent/20"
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
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
        >
          <X size={13} />
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          title="Apply changes"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent/85"
        >
          <Check size={13} />
          Save
        </button>
      </div>

      <div className="flex flex-col gap-4 border-t border-line bg-sidebar px-3 py-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-700">Headers</span>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-800"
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
                  className="shrink-0 rounded-md p-1.5 text-stone-500 hover:bg-surface hover:text-method-delete"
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
            placeholder="{ }  — JSON, or leave empty for no body"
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
  return <div className="px-3 py-6 text-center text-xs text-stone-600">{children}</div>;
}

/**
 * Spec-driven auth for the request: shows which scheme is applied, lets the user
 * pick between alternatives when the endpoint accepts several (OR), and nudges
 * them to the Target API config when the chosen scheme has no credential yet.
 */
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
    <div className="flex flex-wrap items-center gap-2 px-3 pb-2 text-[11px]">
      <span className="font-medium text-stone-500">Auth</span>
      {options.length > 1 ? (
        <select
          value={choice}
          onChange={(e) => onEdit(applyAuthChoice(request, Number(e.target.value)))}
          aria-label="Authentication scheme"
          className="rounded-md border border-line bg-surface px-1.5 py-1 font-mono text-[11px] outline-none focus:border-accent/70 focus:ring-1 focus:ring-accent/20"
        >
          {options.map((o, i) => (
            <option key={o.label} value={i}>
              {o.label}
              {o.satisfied ? "" : " — no credential"}
            </option>
          ))}
        </select>
      ) : (
        <span className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-stone-600">
          {active?.label}
        </span>
      )}
      {active && !active.satisfied && (
        <span className="text-method-delete">
          No credential — add it in Target API (the key icon).
        </span>
      )}
    </div>
  );
}

/**
 * Editable view of the spec's declared parameters. Each value is type-checked and
 * flows back into the request's URL (path/query) or headers as the user types.
 */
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

  if (params.length === 0) return <Empty>This endpoint declares no parameters.</Empty>;

  const update = (param: Parameter, value: string) => {
    const next = { ...values, [paramKey(param)]: value };
    setValues(next);
    onEdit(applyParamValues(request, next));
  };

  // A path value can only be rebuilt while the structured target is intact.
  const pathLocked = !request.target;

  return (
    <div className="flex flex-col divide-y divide-line">
      {params.map((p) => {
        const key = paramKey(p);
        const value = values[key] ?? "";
        const error = validateParamValue(p, value);
        const readOnly = p.location === "path" && pathLocked;
        return (
          <div key={key} className="flex flex-col gap-1 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="break-all font-mono font-semibold text-stone-800">{p.name}</span>
              <span className="rounded bg-surface-sunken px-1.5 py-0.5 text-[10px] text-stone-600">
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
