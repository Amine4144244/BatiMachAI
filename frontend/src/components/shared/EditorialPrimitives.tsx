import { ArrowRight } from "lucide-react";
import { useEffect, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Vertical slot-machine text swap on hover/focus (.roll from design.md §6.B).
 */
export function RollText({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn("ed-roll-wrap", className)}>
      <span className="ed-roll-text">{children}</span>
    </span>
  );
}

type PillVariant = "ink" | "light" | "brand" | "outline" | "outline-dark";

const PILL_BASE =
  "ed-roll-trigger inline-flex h-[48px] sm:h-[52px] items-center justify-center gap-2 rounded-full px-6 sm:px-7 text-[15px] font-medium whitespace-nowrap transition-colors duration-200 cursor-pointer disabled:pointer-events-none disabled:opacity-50";

const PILL_VARIANTS: Record<PillVariant, string> = {
  ink: "bg-[#0C0600] text-white hover:bg-[#1C1008] shadow-[0_1px_2px_rgba(12,6,0,0.18)]",
  light: "bg-white text-[#0C0600] hover:bg-[#FDF1E8] shadow-[0_2px_10px_rgba(12,6,0,0.2)]",
  brand: "bg-[#F97316] text-white hover:bg-[#EA6A0C] shadow-[0_2px_10px_rgba(249,115,22,0.28)]",
  outline:
    "bg-transparent text-[#0C0600] shadow-[inset_0_0_0_1px_rgba(12,6,0,0.28)] hover:bg-[#0C0600]/[0.04] hover:shadow-[inset_0_0_0_1px_rgba(12,6,0,0.45)]",
  "outline-dark":
    "bg-transparent text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.38)] hover:bg-white/10 hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.65)]",
};

interface EditorialPillLinkProps extends LinkProps {
  variant?: PillVariant;
  compact?: boolean;
  label: string;
  trailingIcon?: ReactNode;
}

export function EditorialPillLink({
  variant = "ink",
  compact = false,
  label,
  trailingIcon,
  className,
  ...props
}: EditorialPillLinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        PILL_BASE,
        compact && "h-10 sm:h-10 px-5 text-[14px]",
        PILL_VARIANTS[variant],
        className,
      )}
    >
      <RollText>{label}</RollText>
      {trailingIcon}
    </Link>
  );
}

interface EditorialPillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PillVariant;
  compact?: boolean;
  label: string;
  trailingIcon?: ReactNode;
}

export function EditorialPillButton({
  variant = "ink",
  compact = false,
  label,
  trailingIcon,
  className,
  ...props
}: EditorialPillButtonProps) {
  return (
    <button
      {...props}
      className={cn(
        PILL_BASE,
        compact && "h-10 sm:h-10 px-5 text-[14px]",
        PILL_VARIANTS[variant],
        className,
      )}
    >
      <RollText>{label}</RollText>
      {trailingIcon}
    </button>
  );
}

interface EditorialInlineLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to?: string;
  label: string;
}

export function EditorialInlineLink({ to, label, className, ...props }: EditorialInlineLinkProps) {
  const classes = cn(
    "ed-roll-trigger inline-flex items-center gap-1.5 text-[14px] font-medium text-[#EB7215] hover:text-[#A7510F] transition-colors",
    className,
  );
  if (to) {
    return (
      <Link to={to} className={classes}>
        <RollText>{label}</RollText>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    );
  }
  return (
    <a {...props} className={classes}>
      <RollText>{label}</RollText>
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}

/**
 * Ambient looping background video with poster fallback and reduced-motion pause.
 */
export function StageVideo({
  src,
  poster,
  className,
}: {
  src: string;
  poster: string;
  className?: string;
}) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  if (reducedMotion) {
    return (
      <img
        src={poster}
        alt=""
        aria-hidden="true"
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }

  return (
    <video
      src={src}
      poster={poster}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
