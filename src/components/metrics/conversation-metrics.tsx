"use client";

import { Hash, MessagesSquare, Timer, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { formatCount } from "@/lib/metrics";
import { useSettings } from "@/lib/settings/context";
import type { ConversationMetrics as Metrics } from "@/lib/types";

interface ConversationMetricsProps {
  metrics: Metrics;
}

/** Thin strip of live conversation metrics above the message list. */
export function ConversationMetrics({ metrics }: ConversationMetricsProps) {
  const {
    settings: { metrics: cfg }
  } = useSettings();

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 mx-auto">
      {cfg.messages && (
        <Metric icon={<MessagesSquare size={13} />} label="messages" value={metrics.messageCount} />
      )}
      {cfg.tokens && (
        <Metric
          icon={<Hash size={13} />}
          label="tokens"
          value={formatCount(metrics.totalTokens)}
          title={`${metrics.promptTokens} prompt · ${metrics.completionTokens} completion`}
        />
      )}
      {cfg.requests && (
        <Metric
          icon={<Zap size={13} />}
          label="requests"
          value={`${metrics.executedRequests}/${metrics.proposedRequests}`}
          title="executed / proposed"
        />
      )}
      {cfg.latency && metrics.avgLatencyMs !== null && (
        <Metric
          icon={<Timer size={13} />}
          label="avg latency"
          value={`${metrics.avgLatencyMs} ms`}
          title={metrics.lastLatencyMs !== null ? `last: ${metrics.lastLatencyMs} ms` : undefined}
        />
      )}
    </div>
  );
}

interface MetricProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  title?: string;
}

function Metric({ icon, label, value, title }: MetricProps) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px]" title={title}>
      <span className="text-stone-500">{icon}</span>
      <span className="font-semibold tabular-nums text-stone-700">{value}</span>
      <span className="text-stone-600">{label}</span>
    </span>
  );
}
