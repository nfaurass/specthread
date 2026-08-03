"use client";

import { type ReactNode, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { methodPillClass, SCHEMA_PILL_CLASS } from "@/components/endpoints/method-chip";
import { parseReference, type ReferenceClick } from "@/lib/references";

/**
 * Inline code reading as `METHOD /path` or `#Schema` is colored like a reference
 * chip — and, when a handler is provided, becomes a button that focuses the item
 * in the sidebar so the user can inspect it.
 */
function InlineCode({
  children,
  onReference
}: {
  children?: ReactNode;
  onReference?: (ref: ReferenceClick) => void;
}) {
  const text = String(children);
  const ref = parseReference(text);
  const tone = ref
    ? ref.kind === "endpoint"
      ? methodPillClass(ref.method)
      : SCHEMA_PILL_CLASS
    : "bg-surface-sunken text-stone-700";
  const cls = `whitespace-nowrap rounded px-1 py-0.5 font-mono text-[0.85em] ${tone}`;

  if (ref && onReference) {
    return (
      <button
        type="button"
        onClick={() => onReference(ref)}
        title="Show in the sidebar"
        className={`${cls} cursor-pointer align-baseline transition-opacity hover:opacity-75`}
      >
        {children}
      </button>
    );
  }
  return <code className={cls}>{children}</code>;
}

/** Build the markdown element map, closing over the reference-click handler. */
function buildComponents(onReference?: (ref: ReferenceClick) => void): Components {
  return {
    ...BASE_COMPONENTS,
    code: ({ className, children }) => {
      // Fenced blocks carry a `language-*` class or span multiple lines.
      const isBlock =
        (className?.includes("language-") ?? false) || String(children).includes("\n");
      return isBlock ? (
        <code className="font-mono">{children}</code>
      ) : (
        <InlineCode onReference={onReference}>{children}</InlineCode>
      );
    }
  };
}

const BASE_COMPONENTS: Components = {
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-accent underline underline-offset-2 hover:opacity-80"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5 marker:text-stone-400">{children}</li>,
  h1: ({ children }) => <h1 className="text-base font-semibold text-stone-900">{children}</h1>,
  h2: ({ children }) => <h2 className="text-sm font-semibold text-stone-900">{children}</h2>,
  h3: ({ children }) => <h3 className="text-sm font-semibold text-stone-800">{children}</h3>,
  h4: ({ children }) => <h4 className="text-sm font-semibold text-stone-800">{children}</h4>,
  strong: ({ children }) => <strong className="font-semibold text-stone-900">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  hr: () => <hr className="border-line" />,
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-line pl-3 text-stone-600">{children}</blockquote>
  ),
  pre: ({ children }) => (
    <pre className="overflow-auto rounded-lg bg-surface-sunken p-3 font-mono text-xs leading-relaxed text-stone-700">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-surface-sunken">{children}</thead>,
  th: ({ children }) => (
    <th className="border border-line px-2 py-1 text-left font-semibold text-stone-700">
      {children}
    </th>
  ),
  td: ({ children }) => <td className="border border-line px-2 py-1 align-top">{children}</td>
};

/**
 * Render assistant/user markdown with app-styled elements and method-colored
 * `METHOD /path` reference chips (matching the composer + sidebar). When
 * `onReference` is provided, those chips are clickable and focus the sidebar.
 */
export function Markdown({
  text,
  onReference
}: {
  text: string;
  onReference?: (ref: ReferenceClick) => void;
}) {
  const components = useMemo(() => buildComponents(onReference), [onReference]);
  return (
    <div className="[&>*+*]:mt-3">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
