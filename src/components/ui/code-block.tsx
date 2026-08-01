import { CopyButton } from "./copy-button";

interface CodeBlockProps {
  code: string;
  className?: string;
  showCopy?: boolean;
}

/** Scrollable monospace block with an optional copy button pinned top-right. */
export function CodeBlock({ code, className = "", showCopy = true }: CodeBlockProps) {
  return (
    <div className="group relative">
      {showCopy && (
        <CopyButton
          value={code}
          className="absolute right-2 top-2 opacity-70 transition-opacity group-hover:opacity-100"
        />
      )}
      <pre
        className={`overflow-auto px-3 py-2.5 ${showCopy ? "pr-11" : ""} font-mono text-[11px] leading-relaxed text-stone-700 ${className}`}
      >
        {code}
      </pre>
    </div>
  );
}
