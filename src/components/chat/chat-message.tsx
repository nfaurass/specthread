import { ChevronRight } from "lucide-react";
import { memo } from "react";
import type { ChatMessage, ProposedRequest } from "@/lib/types";
import { Markdown } from "./markdown";
import { RequestCard } from "./request-card";

interface ChatMessageViewProps {
  message: ChatMessage;
  runningRequestId: string | null;
  onConfirm: (messageId: string, partId: string) => void;
  onEditRequest: (messageId: string, partId: string, request: ProposedRequest) => void;
}

/**
 * Memoized so a streaming reply only re-renders its own bubble, not every prior
 * message. Relies on a stable `onConfirm` / `onEditRequest` (see `useChat`).
 */
export const ChatMessageView = memo(function ChatMessageView({
  message,
  runningRequestId,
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

  const parts = message.parts ?? [];
  const streaming = message.streaming === true;
  const lastPart = parts.at(-1);
  // Streaming text is its own progress signal, so no cursor there. We only show a
  // loader while waiting for content: before anything arrives (and no Thinking
  // panel is standing in) or in the gap after a request card.
  const showLoader =
    streaming && ((parts.length === 0 && !message.reasoning) || lastPart?.type === "request");

  return (
    <div className="flex flex-col gap-4">
      {message.reasoning && (
        <ReasoningPanel text={message.reasoning} active={streaming && parts.length === 0} />
      )}

      {parts.map((part) =>
        part.type === "text" ? (
          <div key={part.id} className="text-sm leading-relaxed text-stone-800">
            <Markdown text={part.text} />
          </div>
        ) : (
          <RequestCard
            key={part.id}
            request={part.request}
            result={part.result}
            running={runningRequestId === part.id}
            onConfirm={() => onConfirm(message.id, part.id)}
            onEdit={(request) => onEditRequest(message.id, part.id, request)}
          />
        )
      )}

      {showLoader && <TypingDots />}

      {message.error && (
        <div className="rounded-lg border border-method-delete/30 bg-method-delete/10 px-3 py-2 text-xs leading-relaxed text-method-delete">
          {message.error}
        </div>
      )}
    </div>
  );
});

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
