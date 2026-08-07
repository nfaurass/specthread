import { ChevronRight, TriangleAlert } from "lucide-react";
import { memo } from "react";
import { responseHandle } from "@/core";
import type { ReferenceClick } from "@/lib/references";
import type { ChatError, ChatMessage, ProposedRequest } from "@/lib/types";
import { Markdown } from "./markdown";
import { RequestCard } from "./request-card";

interface ChatMessageViewProps {
  message: ChatMessage;
  runningRequestId: string | null;
  onConfirm: (messageId: string, partId: string) => void;
  onEditRequest: (messageId: string, partId: string, request: ProposedRequest) => void;
  /** Focus a clicked endpoint/schema reference in the sidebar. */
  onReference: (ref: ReferenceClick) => void;
}

/**
 * Memoized so a streaming reply only re-renders its own bubble, not every prior
 * message. Relies on a stable `onConfirm` / `onEditRequest` / `onReference`.
 */
export const ChatMessageView = memo(function ChatMessageView({
  message,
  runningRequestId,
  onConfirm,
  onEditRequest,
  onReference
}: ChatMessageViewProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-3/4 break-words rounded-2xl rounded-br-sm bg-surface px-4 py-3 text-sm leading-relaxed text-stone-800 shadow-sm">
          <Markdown text={message.text} onReference={onReference} />
        </div>
      </div>
    );
  }

  const parts = message.parts ?? [];
  const streaming = message.streaming === true;
  const lastPart = parts.at(-1);
  // Streaming text is its own progress signal, so no cursor there. A trailing
  // Lookups group carries its own "Looking things up…" state, so it stands in for
  // the loader too. We only show a loader while waiting for content: before
  // anything arrives, or in the gap after a request card.
  const showLoader = streaming && (parts.length === 0 || lastPart?.type === "request");

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {parts.map((part, index) => {
        if (part.type === "text") {
          return (
            <div key={part.id} className="min-w-0 text-sm leading-relaxed text-stone-800">
              <Markdown text={part.text} onReference={onReference} />
            </div>
          );
        }
        if (part.type === "lookups") {
          return (
            <LookupsPanel
              key={part.id}
              lookups={part.lookups}
              // Active only while it's the trailing part of a still-streaming reply
              // — i.e. the model is mid-lookup and hasn't resumed writing yet.
              active={streaming && index === parts.length - 1}
            />
          );
        }
        return (
          <RequestCard
            key={part.id}
            request={part.request}
            result={part.result}
            running={runningRequestId === part.id}
            handle={responseHandle(part.id)}
            onConfirm={() => onConfirm(message.id, part.id)}
            onEdit={(request) => onEditRequest(message.id, part.id, request)}
          />
        );
      })}

      {showLoader && <TypingDots />}

      {message.error &&
        (message.error.source === "cutoff" ? (
          <CutoffNotice message={message.error.message} />
        ) : (
          <ErrorPanel error={message.error} />
        ))}
    </div>
  );
});

const SOURCE_LABEL: Record<NonNullable<ChatError["source"]>, string> = {
  model: "The AI model returned an error",
  provider: "The AI provider request failed",
  request: "Couldn't build a valid request from the spec",
  server: "Something went wrong while handling the turn",
  network: "Couldn't reach the service",
  cutoff: "Response cut off"
};

/** A soft amber notice that the reply was truncated (not a failure). */
function CutoffNotice({ message }: { message: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-700">
      <div className="flex items-center gap-1.5 font-semibold">
        <TriangleAlert size={14} className="shrink-0" />
        {SOURCE_LABEL.cutoff}
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words text-amber-700/90">{message}</p>
    </div>
  );
}

/** A detailed, expandable error: category + summary + full technical trace. */
function ErrorPanel({ error }: { error: ChatError }) {
  return (
    <div className="min-w-0 rounded-lg border border-method-delete/30 bg-method-delete/10 px-3 py-2.5 text-xs leading-relaxed text-method-delete">
      <div className="flex items-center gap-1.5 font-semibold">
        <TriangleAlert size={14} className="shrink-0" />
        {SOURCE_LABEL[error.source ?? "server"]}
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words text-method-delete/90">{error.message}</p>
      {error.detail && (
        <details className="mt-2">
          <summary className="cursor-pointer select-none text-[11px] font-medium text-method-delete/80 underline decoration-dotted underline-offset-2 hover:text-method-delete [&::-webkit-details-marker]:hidden">
            Technical details
          </summary>
          <pre className="mt-1.5 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded border border-method-delete/20 bg-method-delete/5 p-2 font-mono text-[11px] leading-relaxed text-method-delete/90">
            {error.detail}
          </pre>
        </details>
      )}
    </div>
  );
}

/** A quiet three-dot loader shown while the assistant is thinking between chunks. */
function TypingDots() {
  return (
    <output className="flex items-center gap-1 py-1" aria-label="Assistant is responding">
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-stone-400 [animation-delay:-0.3s]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-stone-400 [animation-delay:-0.15s]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-stone-400" />
    </output>
  );
}

/**
 * Collapsed panel for one inline run of consecutive lookups, rendered where it
 * happened in the reply. `active` pulses the label while the model is still
 * looking things up (this group is the trailing part of a streaming turn).
 */
function LookupsPanel({ lookups, active }: { lookups: string[]; active: boolean }) {
  // Reproduce the prior look: one italic "Looked up `x`" line per call, in order.
  const text = lookups.map((lookup) => `_Looked up \`${lookup}\`_`).join("\n\n");
  return (
    <details className="group rounded-lg border border-line bg-sidebar text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-1.5 font-medium text-stone-500 hover:text-stone-700 [&::-webkit-details-marker]:hidden">
        <ChevronRight size={13} className="shrink-0 transition-transform group-open:rotate-90" />
        <span className={active ? "animate-pulse" : ""}>
          {active ? "Looking things up…" : "Lookups"}
        </span>
      </summary>
      <div className="border-t border-line px-3 py-2 text-stone-600">
        <Markdown text={text} />
      </div>
    </details>
  );
}
