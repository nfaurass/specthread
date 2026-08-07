import { ArrowLeft, House, Settings2 } from "lucide-react";
import Link from "next/link";
import { barButtonClass } from "@/components/ui/control";
import { ThemeToggle } from "./theme-toggle";

const REPO_URL = "https://github.com/nfaurass/specthread";

function GithubMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.37.5 0 5.87 0 12.5c0 5.3 3.438 9.8 8.205 11.387.6.113.82-.26.82-.577 0-.285-.01-1.04-.015-2.04-3.338.726-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.73.083-.73 1.205.085 1.84 1.237 1.84 1.237 1.07 1.835 2.807 1.305 3.492.998.108-.776.42-1.305.762-1.605-2.665-.303-5.466-1.332-5.466-5.93 0-1.31.468-2.38 1.235-3.22-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.3 1.23a11.5 11.5 0 0 1 3.003-.404c1.02.005 2.047.138 3.006.404 2.29-1.552 3.297-1.23 3.297-1.23.653 1.652.242 2.873.118 3.176.77.84 1.233 1.91 1.233 3.22 0 4.61-2.803 5.624-5.475 5.92.43.372.823 1.102.823 2.222 0 1.606-.014 2.9-.014 3.293 0 .32.216.694.825.576C20.565 22.296 24 17.798 24 12.5 24 5.87 18.627.5 12 .5z" />
    </svg>
  );
}

interface HeaderProps {
  /** When set, shows a back arrow on the left linking to this href (a sub-page). */
  backHref?: string;
  /** Return to the home page (the conversation picker + spec loader). */
  onHome?: () => void;
}

export function Header({ backHref, onHome }: HeaderProps) {
  return (
    <header className="relative flex items-center justify-center border-b border-line/70 bg-surface px-4 py-3">
      {backHref ? (
        <Link
          href={backHref}
          title="Back"
          className="absolute left-3 inline-flex h-8 w-8 items-center justify-center rounded-md text-stone-600 hover:bg-surface-sunken"
        >
          <ArrowLeft size={16} />
        </Link>
      ) : (
        onHome && (
          <button
            type="button"
            onClick={onHome}
            title="Back to your conversations"
            className={`absolute left-3 ${barButtonClass}`}
          >
            <House size={14} />
            Home
          </button>
        )
      )}
      <div className="flex items-center gap-2">
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          title="View on GitHub"
          className="text-stone-400 transition-colors hover:text-stone-800"
        >
          <GithubMark />
        </a>
        <span className="font-mono font-semibold text-stone-900">specthread</span>
      </div>
      <div className="absolute right-3 flex items-center gap-1">
        <ThemeToggle />
        {!backHref && (
          <Link href="/settings" title="Settings" className={barButtonClass}>
            <Settings2 size={14} />
            Settings
          </Link>
        )}
      </div>
    </header>
  );
}
