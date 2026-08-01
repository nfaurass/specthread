import { memo } from "react";
import { methodPillClass } from "@/components/endpoints/method-chip";
import type { ChatMessage, ProposedRequest } from "@/lib/types";
import { RequestCard } from "./request-card";

interface ChatMessageViewProps {
  message: ChatMessage;
  running: boolean;
  onConfirm: (messageId: string) => void;
  onEditRequest: (messageId: string, request: ProposedRequest) => void;
}

/**
 * Memoized so a streaming reply only re-renders its own bubble, not every prior
 * message. Relies on a stable `onConfirm` / `onEditRequest` (see `useChat`).
 */
export const ChatMessageView = memo(function ChatMessageView({
  message,
  running,
  onConfirm,
  onEditRequest
}: ChatMessageViewProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-3/4 break-words rounded-2xl rounded-br-sm bg-white px-4 py-3 text-sm leading-relaxed text-stone-800 shadow-sm">
          <Markup text={message.text} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {(message.text || message.streaming) && (
        <div className="text-sm leading-relaxed text-stone-800">
          <Markup text={message.text} />
          {message.streaming && (
            <span className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse bg-stone-400" />
          )}
        </div>
      )}
      {message.error && (
        <div className="rounded-lg border border-method-delete/30 bg-method-delete/10 px-3 py-2 text-xs leading-relaxed text-method-delete">
          {message.error}
        </div>
      )}
      {message.request && (
        <RequestCard
          request={message.request}
          result={message.result}
          running={running}
          onConfirm={() => onConfirm(message.id)}
          onEdit={(request) => onEditRequest(message.id, request)}
        />
      )}
    </div>
  );
});

/**
 * Ultra-light inline formatting: `code` spans and **bold**. Enough to make the
 * mock replies read nicely without pulling in a markdown dependency this pass.
 */
function Markup({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  // Key by character offset (monotonic, unique) rather than array index.
  let offset = 0;
  return (
    <>
      {parts.map((part) => {
        const key = `${offset}:${part.length}`;
        offset += part.length;
        if (part.startsWith("`") && part.endsWith("`")) {
          const inner = part.slice(1, -1);
          // Color `METHOD /path` refs to match the composer/sidebar; keep them whole.
          const method = inner.match(/^([A-Z]+)\s\/\S*$/)?.[1];
          return (
            <code
              key={key}
              className={`whitespace-nowrap rounded px-1 py-0.5 font-mono text-[0.85em] ${
                method ? methodPillClass(method) : "bg-surface-sunken text-stone-700"
              }`}
            >
              {inner}
            </code>
          );
        }
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={key} className="font-semibold">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <span key={key}>{part}</span>;
      })}
    </>
  );
}
