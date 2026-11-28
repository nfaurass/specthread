"use client";

import { type ReactNode, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { methodPillClass, SCHEMA_PILL_CLASS } from "@/components/endpoints/method-chip";
import { parseReference, type ReferenceClick } from "@/lib/references";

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
    : "bg-black/5 text-stone-800 dark:bg-white/10";
  const cls = `whitespace-nowrap rounded-md px-1.5 py-0.5 font-mono text-[0.85em] ${tone}`;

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

function buildComponents(onReference?: (ref: ReferenceClick) => void): Components {
  return {
    ...BASE_COMPONENTS,
    code: ({ className, children }) => {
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
      className="text-accent underline decoration-accent/30 underline-offset-2 transition hover:decoration-accent"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1.5 pl-5">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5 marker:text-stone-400">{children}</li>,
  h1: ({ children }) => (
    <h1 className="text-xl font-semibold tracking-tight text-stone-900">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-[17px] font-semibold tracking-tight text-stone-900">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-[15px] font-semibold tracking-tight text-stone-900">{children}</h3>
  ),
  h4: ({ children }) => <h4 className="text-[15px] font-semibold text-stone-800">{children}</h4>,
  strong: ({ children }) => <strong className="font-semibold text-stone-900">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  hr: () => <hr className="border-line/70" />,
  blockquote: ({ children }) => (
    <blockquote className="border-l-[3px] border-stone-300 pl-4 text-stone-600">
      {children}
    </blockquote>
  ),
  pre: ({ children }) => (
    <pre className="overflow-auto rounded-2xl bg-surface-muted p-4 font-mono text-xs leading-relaxed text-stone-800">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-2xl border border-line/70">
      <table className="w-full border-collapse text-[13px]">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-surface-muted">{children}</thead>,
  th: ({ children }) => (
    <th className="border-b border-line/70 px-3 py-2 text-left text-xs font-semibold text-stone-600">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-line/50 px-3 py-2 align-top last:border-b-0">{children}</td>
  )
};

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
