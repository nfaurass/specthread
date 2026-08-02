"use client";

import { Info } from "lucide-react";
import { CodeBlock } from "@/components/ui/code-block";
import { barButtonClass } from "@/components/ui/control";
import { CopyButton } from "@/components/ui/copy-button";
import { Popover } from "@/components/ui/popover";
import type { SpecMeta } from "@/lib/types";

/**
 * On-demand spec metadata that would otherwise crowd the bar: the source URL,
 * the long description, contact/license/terms, and every object defined here.
 */
export function SpecDetails({ meta, sourceUrl }: { meta: SpecMeta; sourceUrl?: string }) {
  const hasInfo = Boolean(meta.description || meta.contact || meta.license || meta.termsOfService);

  return (
    <Popover
      side="bottom"
      align="end"
      className="max-h-[70vh] w-96 overflow-y-auto"
      renderTrigger={({ toggle }) => (
        <button type="button" onClick={toggle} title="Spec details" className={barButtonClass}>
          <Info size={14} />
          Details
        </button>
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div>
            <h3 className="text-sm font-semibold text-stone-800">{meta.title}</h3>
            <p className="mt-0.5 font-mono text-[11px] text-stone-600">
              {meta.version && `v${meta.version}`}
              {meta.version && meta.openapiVersion && " · "}
              {meta.openapiVersion && `OpenAPI ${meta.openapiVersion}`}
            </p>
          </div>

          {sourceUrl && (
            <div className="flex items-center gap-2 text-xs">
              <span className="shrink-0 text-stone-600">Source</span>
              <a
                href={sourceUrl}
                target="_blank"
                rel="noreferrer"
                title={sourceUrl}
                className="min-w-0 truncate font-mono text-accent hover:underline"
              >
                {sourceUrl}
              </a>
              <CopyButton value={sourceUrl} label="Copy spec URL" bare className="shrink-0" />
            </div>
          )}
        </div>

        {meta.description && (
          <p className="text-xs leading-relaxed -mt-2 text-stone-700">{meta.description}</p>
        )}

        {hasInfo && (
          <dl className="flex flex-col gap-1 text-xs">
            {meta.contact?.email && (
              <MetaRow label="Contact">
                <a href={`mailto:${meta.contact.email}`} className="text-accent hover:underline">
                  {meta.contact.name ?? meta.contact.email}
                </a>
              </MetaRow>
            )}
            {meta.license && (
              <MetaRow label="License">
                {meta.license.url ? (
                  <a
                    href={meta.license.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent hover:underline"
                  >
                    {meta.license.name}
                  </a>
                ) : (
                  <span className="text-stone-700">{meta.license.name}</span>
                )}
              </MetaRow>
            )}
            {meta.termsOfService && (
              <MetaRow label="Terms">
                <a
                  href={meta.termsOfService}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  Terms of service
                </a>
              </MetaRow>
            )}
          </dl>
        )}

        {meta.schemas.length > 0 && (
          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-600">
              Schemas ({meta.schemas.length})
            </h4>
            <div className="flex flex-col gap-2">
              {meta.schemas.map((schema) => (
                <details key={schema.name} className="rounded-lg border border-line bg-sidebar">
                  <summary className="cursor-pointer px-3 py-2 text-xs">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="break-words font-mono font-medium text-stone-800">
                        {schema.name}
                      </span>
                      {schema.description && (
                        <span className="line-clamp-2 break-words font-sans font-normal text-stone-600">
                          {schema.description}
                        </span>
                      )}
                    </div>
                  </summary>
                  <CodeBlock
                    code={JSON.stringify(schema.example, null, 2)}
                    className="border-t border-line"
                  />
                </details>
              ))}
            </div>
          </div>
        )}
      </div>
    </Popover>
  );
}

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-16 shrink-0 text-stone-600">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
