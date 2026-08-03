import { ArrowLeft, House, Settings2 } from "lucide-react";
import Link from "next/link";
import { barButtonClass } from "@/components/ui/control";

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
      <span className="font-mono font-semibold text-stone-900">specthread</span>
      {!backHref && (
        <Link href="/settings" title="Settings" className={`absolute right-3 ${barButtonClass}`}>
          <Settings2 size={14} />
          Settings
        </Link>
      )}
    </header>
  );
}
