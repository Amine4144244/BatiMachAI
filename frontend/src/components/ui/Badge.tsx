import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-tint text-muted ring-1 ring-inset ring-black/[0.08]",
        verified: "bg-success/10 text-success ring-1 ring-inset ring-success/25",
        pending: "bg-warning/12 text-warning ring-1 ring-inset ring-warning/30",
        orange: "bg-[#FDF1E8] text-[#A7510F] ring-1 ring-inset ring-[#F6BE93]",
        error: "bg-error/10 text-error ring-1 ring-inset ring-error/25",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
