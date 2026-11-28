import { AlertCircle, PackageSearch, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import SpotlightCard from "@/components/SpotlightCard";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-black/[0.06]", className)} />;
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.08]"
        >
          <Skeleton className="h-20 w-full rounded-none" />
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-10 w-full" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-20 rounded-lg" />
              <Skeleton className="h-6 w-24 rounded-lg" />
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-black/[0.06] px-4 py-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-7 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <SpotlightCard
      theme="light"
      spotlightColor="#EB7215"
      intensity={0.1}
      borderGlow={0.5}
      className="rounded-2xl px-6 py-12 text-center ring-1 ring-black/[0.08]"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF1E8] text-[#EB7215] ring-1 ring-[#F6BE93]">
        <PackageSearch className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-heading text-base font-semibold text-[#0C0600]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </SpotlightCard>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl bg-error/5 px-6 py-8 text-center ring-1 ring-error/25">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-error/10 text-error">
        <AlertCircle className="h-5 w-5" />
      </div>
      <p className="mt-3 text-sm font-medium text-[#0C0600]">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Réessayer
        </Button>
      )}
    </div>
  );
}
