import { ArrowLeft } from "lucide-react";
import Link from "next/link";

interface HeaderProps {
  /** When set, shows a back arrow on the left linking to this href. */
  backHref?: string;
}

export function Header({ backHref }: HeaderProps) {
  return (
    <header className="relative flex items-center justify-center border-b border-line/70 bg-surface px-4 py-3">
      {backHref && (
        <Link
          href={backHref}
          title="Back"
          className="absolute left-3 inline-flex h-8 w-8 items-center justify-center rounded-md text-stone-600 hover:bg-surface-sunken"
        >
          <ArrowLeft size={16} />
        </Link>
      )}
      <span className="font-mono font-semibold text-stone-900">specthread</span>
    </header>
  );
}
