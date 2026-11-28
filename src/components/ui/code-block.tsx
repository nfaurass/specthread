import { CopyButton } from "./copy-button";

interface CodeBlockProps {
  code: string;
  className?: string;
  showCopy?: boolean;

  scroll?: boolean;
}

export function CodeBlock({
  code,
  className = "",
  showCopy = true,
  scroll = true
}: CodeBlockProps) {
  return (
    <div className="group relative min-w-0">
      {showCopy && (
        <CopyButton
          value={code}
          className="absolute right-2.5 top-2.5 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-80"
        />
      )}
      <pre
        className={`${scroll ? "overflow-auto" : ""} px-4 py-3 ${showCopy ? "pr-12" : ""} font-mono text-[11.5px] leading-[1.65] text-stone-700 ${className}`}
      >
        {code}
      </pre>
    </div>
  );
}
