"use client";

import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { methodPillClass, SCHEMA_PILL_CLASS } from "@/components/endpoints/method-chip";

/** Inline code reading as `METHOD /path` or `#Schema` is colored like a reference chip. */
function InlineCode({ children }: { children?: ReactNode }) {
  const text = String(children);
  const method = text.match(/^([A-Z]+)\s\/\S*$/)?.[1];
  const isSchema = /^#[A-Za-z0-9_.-]+$/.test(text);
  const tone = method
    ? methodPillClass(method)
    : isSchema
      ? SCHEMA_PILL_CLASS
      : "bg-surface-sunken text-stone-700";
  return (
    <code className={`whitespace-nowrap rounded px-1 py-0.5 font-mono text-[0.85em] ${tone}`}>
      {children}
    </code>
  );
}

const COMPONENTS: Components = {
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
  code: ({ className, children }) => {
    // Fenced blocks carry a `language-*` class or span multiple lines.
    const isBlock = (className?.includes("language-") ?? false) || String(children).includes("\n");
    return isBlock ? (
      <code className="font-mono">{children}</code>
    ) : (
      <InlineCode>{children}</InlineCode>
    );
  },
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
 * `METHOD /path` reference chips (matching the composer + sidebar).
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="[&>*+*]:mt-3">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
