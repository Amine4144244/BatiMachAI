import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AgentStatusProps {
  currentStatus: string | null;
  completedSteps: string[];
  className?: string;
}

/**
 * Displays ONLY real streamed SSE status events emitted by the BatiMatch backend
 * (never invented reasoning). Shows completed phases compactly above the active phase.
 */
export function AgentStatus({
  currentStatus,
  completedSteps,
  className,
}: AgentStatusProps) {
  if (!currentStatus && completedSteps.length === 0) return null;

  return (
    <div
      className={cn(
        "inline-flex flex-col gap-1.5 rounded-[12px] border border-[#EAECEF] bg-white/80 px-3.5 py-2.5 text-xs",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      {completedSteps.map((step, idx) => (
        <div key={`${step}-${idx}`} className="flex items-center gap-2 text-[#64748B]">
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#26865B]/12 text-[#26865B]">
            <Check className="h-2.5 w-2.5 stroke-[2.75]" aria-hidden="true" />
          </span>
          <span>{step}</span>
        </div>
      ))}
      {currentStatus && (
        <div className="flex items-center gap-2 font-medium text-[#0F172A]">
          <span className="relative flex h-2 w-2 shrink-0 ml-1 mr-1">
            <span className="bm-status-ping absolute inline-flex h-full w-full rounded-full bg-[#EB7215]/60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#EB7215]" />
          </span>
          <span className="bm-status-shimmer">{currentStatus}</span>
        </div>
      )}
    </div>
  );
}
