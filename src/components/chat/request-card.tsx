"use client";

import { Check, Pencil, Play, Plus, RotateCw, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MethodChip } from "@/components/endpoints/method-chip";
import { CodeBlock } from "@/components/ui/code-block";
import { CopyButton } from "@/components/ui/copy-button";
import {
  type ExecuteResult,
  HTTP_METHODS,
  type HttpMethod,
  type ProposedRequest
} from "@/lib/types";
import { ResponsePanel } from "./response-panel";

interface RequestCardProps {
  request: ProposedRequest;
  result?: ExecuteResult;
  running: boolean;
  onConfirm: () => void;
  onEdit: (request: ProposedRequest) => void;
}

type Tab = "body" | "headers" | "curl" | "response";

const TABS: { id: Tab; label: string }[] = [
  { id: "body", label: "Body" },
  { id: "headers", label: "Headers" },
  { id: "curl", label: "cURL" },
  { id: "response", label: "Response" }
];

const editInputClass =
  "w-full rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-xs outline-none focus:border-stone-400 focus:ring-1 focus:ring-stone-300";

export function RequestCard({ request, result, running, onConfirm, onEdit }: RequestCardProps) {
  const [tab, setTab] = useState<Tab>("body");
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
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
      {/* Request line: method · copiable URL · run controls */}
      <div className="flex items-center gap-2 px-3 py-2.5">
        <MethodChip method={request.method} className="w-16" />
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
                ? "border-method-get/30 bg-method-get/15 text-method-get"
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
          disabled={running}
          title={done ? "Run this request again" : "Execute this request"}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-transparent bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/85 disabled:opacity-60"
        >
          {done ? <RotateCw size={13} /> : <Play size={13} />}
          {running ? "Running…" : done ? "Run again" : "Execute"}
        </button>
      </div>

      {request.rationale && (
        <p className="px-3 pb-2 text-xs leading-relaxed text-stone-600">{request.rationale}</p>
      )}

      {/* Tab bar — every tab is always shown. */}
      <div className="flex items-center gap-1 border-b border-line px-2">
        {TABS.map((t) => {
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
                <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-method-get align-middle" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content — sized to fit, scrolls only when tall. */}
      <div className="max-h-80 overflow-auto bg-sidebar">
        {tab === "body" &&
          (request.body === undefined ? (
            <Empty>This request has no body.</Empty>
          ) : (
            <CodeBlock code={JSON.stringify(request.body, null, 2)} />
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

        {tab === "curl" && <CodeBlock code={curl} className="whitespace-pre-wrap break-all" />}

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
    const trimmed = bodyText.trim();
    let body: unknown;
    if (trimmed.length > 0) {
      try {
        body = JSON.parse(trimmed);
      } catch {
        setBodyError("Body isn't valid JSON.");
        return;
      }
    }
    const headers: Record<string, string> = {};
    for (const r of rows) {
      const name = r.name.trim();
      if (name) headers[name] = r.value;
    }
    onSave({ ...request, method, url: url.trim(), headers, body });
  }

  return (
    <div className="overflow-hidden rounded-xl border border-accent/40 bg-surface shadow-sm">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as HttpMethod)}
          aria-label="Method"
          className="shrink-0 rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-xs outline-none focus:border-stone-400 focus:ring-1 focus:ring-stone-300"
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

/** Render the proposed request as a copy-pasteable curl command. */
function toCurl(request: ProposedRequest): string {
  const lines = [`curl -X ${request.method} '${request.url}'`];
  for (const [name, value] of Object.entries(request.headers)) {
    lines.push(`  -H '${name}: ${value}'`);
  }
  if (request.body !== undefined) {
    lines.push(`  -d '${JSON.stringify(request.body)}'`);
  }
  return lines.join(" \\\n");
}
