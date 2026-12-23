import { ArrowUpRight } from "lucide-react";
import type { ButtonHTMLAttributes, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface SuggestionsProps extends HTMLAttributes<HTMLDivElement> {
  layout?: "grid" | "pills";
}

export function Suggestions({
  layout = "grid",
  className,
  children,
  ...props
}: SuggestionsProps) {
  return (
    <div
      className={cn(
        layout === "grid"
          ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          : "flex flex-wrap items-center gap-2",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface SuggestionProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  suggestion: string;
  onClick?: (suggestion: string) => void;
  variant?: "card" | "pill";
}

export function Suggestion({
  suggestion,
  onClick,
  variant = "card",
  className,
  children,
  ...props
}: SuggestionProps) {
  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={() => onClick?.(suggestion)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-[#DCE2E8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1E293B] transition-all hover:border-[#EB7215] hover:bg-[#FDF1E8]/60 hover:text-[#B45309] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer",
          className,
        )}
        {...props}
      >
        {children ?? suggestion}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onClick?.(suggestion)}
      className={cn(
        "group flex min-h-[72px] items-start justify-between gap-4 rounded-[14px] border border-[#E2E8F0] bg-white px-4 py-3.5 text-left text-[13px] font-medium leading-snug text-[#1E293B] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:-translate-y-0.5 hover:border-[#EB7215]/60 hover:shadow-[0_10px_24px_rgba(15,23,42,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer",
        className,
      )}
      {...props}
    >
      <span>{children ?? suggestion}</span>
      <ArrowUpRight
        className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8] transition-colors group-hover:text-[#EB7215]"
        aria-hidden="true"
      />
    </button>
  );
}
