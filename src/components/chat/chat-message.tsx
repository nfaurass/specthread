import { ChevronRight } from "lucide-react";
import { memo } from "react";
import type { ChatMessage, ProposedRequest } from "@/lib/types";
import { Markdown } from "./markdown";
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
          <Markdown text={message.text} />
        </div>
      </div>
    );
  }

  // While looking up schemas the answer is empty — show the Thinking panel as the
  // activity, not an empty cursor.
  const showAnswer = message.text.length > 0 || (message.streaming === true && !message.reasoning);

  return (
    <div className="flex flex-col gap-4">
      {message.reasoning && (
        <ReasoningPanel
          text={message.reasoning}
          active={message.streaming === true && message.text.length === 0}
        />
      )}
      {showAnswer && (
        <div className="text-sm leading-relaxed text-stone-800">
          <Markdown text={message.text} />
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

/** Collapsed panel for the model's behind-the-scenes narration + schema lookups. */
function ReasoningPanel({ text, active }: { text: string; active: boolean }) {
  return (
    <details className="group rounded-lg border border-line bg-sidebar text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-1.5 font-medium text-stone-500 hover:text-stone-700 [&::-webkit-details-marker]:hidden">
        <ChevronRight size={13} className="shrink-0 transition-transform group-open:rotate-90" />
        <span className={active ? "animate-pulse" : ""}>
          {active ? "Thinking…" : "Thought process"}
        </span>
      </summary>
      <div className="border-t border-line px-3 py-2 text-stone-600">
        <Markdown text={text} />
      </div>
    </details>
  );
}
