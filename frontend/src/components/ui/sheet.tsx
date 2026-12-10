"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface SheetContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SheetContext = React.createContext<SheetContextValue | null>(null);

export function Sheet({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <SheetContext.Provider value={{ open, onOpenChange }}>
      {children}
    </SheetContext.Provider>
  );
}

export function SheetTrigger({ children }: { children: React.ReactElement }) {
  const ctx = React.useContext(SheetContext);
  if (!ctx) throw new Error("SheetTrigger must be used within a Sheet");
  const { open, onOpenChange } = ctx;
  return (
    <button
      type="button"
      onClick={() => onOpenChange(!open)}
      aria-expanded={open}
      className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors hover:bg-muted hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
    >
      {children}
    </button>
  );
}

export function SheetClose({ className }: { className?: string }) {
  const ctx = React.useContext(SheetContext);
  if (!ctx) throw new Error("SheetClose must be used within a Sheet");
  return (
    <button
      type="button"
      onClick={() => ctx.onOpenChange(false)}
      aria-label="Fermer"
      className={cn("inline-flex items-center justify-center rounded-md p-1.5 text-navy/60 hover:bg-tint hover:text-navy", className)}
    >
      <X className="h-5 w-5" />
    </button>
  );
}

export function SheetOverlay({ className }: { className?: string }) {
  const ctx = React.useContext(SheetContext);
  if (!ctx || !ctx.open) return null;
  return createPortal(
    <div
      className={cn("fixed inset-0 z-49 bg-black/[0.4] backdrop-blur-sm", className)}
      onClick={() => ctx.onOpenChange(false)}
    />,
    document.body
  );
}

export function SheetContent({
  children,
  side = "left",
  className,
}: {
  children?: React.ReactNode;
  side?: "left" | "right";
  className?: string;
}) {
  const ctx = React.useContext(SheetContext);
  if (!ctx || !ctx.open) return null;
  const isLeft = side === "left";
  return createPortal(
    <div
      className={cn(
        "fixed inset-y-0 z-50 flex flex-col",
        isLeft ? "left-0" : "right-0",
        "w-full md:max-w-[480px] lg:max-w-[560px]",
        className
      )}
    >
      <div className="flex flex-1 flex-col ring-1 ring-black/[0.08] shadow-xl">{children}</div>
    </div>,
    document.body
  );
}

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />;
}

export function SheetTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-lg font-semibold tracking-tight", className)} {...props} />;
}

export function SheetDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-navy/60", className)} {...props} />;
}

export function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center justify-between gap-2 p-6 border-t", className)} {...props} />;
}
