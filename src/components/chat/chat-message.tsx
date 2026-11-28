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

  onReference: (ref: ReferenceClick) => void;
}

export const ChatMessageView = memo(function ChatMessageView({
  message,
  runningRequestId,
  onConfirm,
  onEditRequest,
  onReference
}: ChatMessageViewProps) {
  if (message.role === "user") {
    return (
      <div className="flex animate-rise justify-end">
        <div className="max-w-[85%] break-words rounded-3xl rounded-br-lg bg-surface-muted px-4.5 py-2.5 text-[15px] leading-relaxed text-stone-900">
          <Markdown text={message.text} onReference={onReference} />
        </div>
      </div>
    );
  }

  const parts = message.parts ?? [];
  const streaming = message.streaming === true;
  const lastPart = parts.at(-1);

  const showLoader = streaming && (parts.length === 0 || lastPart?.type === "request");

  return (
    <div className="flex min-w-0 animate-rise flex-col gap-4">
      {parts.map((part, index) => {
        if (part.type === "text") {
          return (
            <div key={part.id} className="min-w-0 text-[15px] leading-[1.7] text-stone-800">
              <Markdown text={part.text} onReference={onReference} />
            </div>
          );
        }
        if (part.type === "lookups") {
          return (
            <LookupsPanel
              key={part.id}
              lookups={part.lookups}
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
  model: "The model returned an error",
  provider: "The provider request failed",
  request: "Couldn't build a valid request from the spec",
  server: "Something went wrong handling that message",
  network: "Couldn't connect",
  cutoff: "Reply cut off"
};

function CutoffNotice({ message }: { message: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-700">
      <div className="flex items-center gap-1.5 font-semibold">
        <TriangleAlert size={14} className="shrink-0" />
        {SOURCE_LABEL.cutoff}
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words text-amber-700/90">{message}</p>
    </div>
  );
}

function ErrorPanel({ error }: { error: ChatError }) {
  return (
    <div className="min-w-0 rounded-2xl bg-method-delete/8 px-4 py-3 text-xs leading-relaxed text-method-delete">
      <div className="flex items-center gap-1.5 font-semibold">
        <TriangleAlert size={14} className="shrink-0" />
        {SOURCE_LABEL[error.source ?? "server"]}
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words text-method-delete/90">{error.message}</p>
      {error.detail && (
        <details className="mt-2">
          <summary className="cursor-pointer select-none text-[11px] font-medium text-method-delete/80 transition hover:text-method-delete [&::-webkit-details-marker]:hidden">
            Details
          </summary>
          <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-method-delete/6 p-3 font-mono text-[11px] leading-relaxed text-method-delete/90">
            {error.detail}
          </pre>
        </details>
      )}
    </div>
  );
}

function TypingDots() {
  return (
    <output className="flex items-center gap-1.5 py-2" aria-label="Assistant is responding">
      <span className="h-2 w-2 animate-shimmer rounded-full bg-stone-400 [animation-delay:-0.6s]" />
      <span className="h-2 w-2 animate-shimmer rounded-full bg-stone-400 [animation-delay:-0.3s]" />
      <span className="h-2 w-2 animate-shimmer rounded-full bg-stone-400" />
    </output>
  );
}

function LookupsPanel({ lookups, active }: { lookups: string[]; active: boolean }) {
  const text = lookups.map((lookup) => `_Looked up \`${lookup}\`_`).join("\n\n");
  return (
    <details className="group rounded-2xl bg-surface-muted text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3.5 py-2.5 font-medium text-stone-500 transition-colors hover:text-stone-800 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={13}
          strokeWidth={2.5}
          className="shrink-0 transition-transform duration-300 group-open:rotate-90"
        />
        <span className={active ? "animate-shimmer" : ""}>
          {active ? "Looking things up" : "Lookups"}
        </span>
      </summary>
      <div className="animate-fade-in px-3.5 pb-3 text-stone-600">
        <Markdown text={text} />
      </div>
    </details>
  );
}
