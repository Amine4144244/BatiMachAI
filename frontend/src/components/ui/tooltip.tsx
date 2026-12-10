"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export function Tooltip({
  content,
  children,
  side = "top",
  className,
  delayDuration = 120,
}: {
  content: string;
  children: React.ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
  delayDuration?: number;
}) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState({ x: 0, y: 0 });
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = React.useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const show = (e: React.MouseEvent | React.FocusEvent) => {
    clear();
    timerRef.current = setTimeout(() => {
      let x = 0;
      let y = 0;
      if (e.nativeEvent instanceof MouseEvent) {
        x = e.nativeEvent.clientX + 10;
        y = e.nativeEvent.clientY + 10;
      } else {
        const currentTarget = e.currentTarget as HTMLElement | null;
        if (!currentTarget) return;
        const rect = currentTarget.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = side === "top" ? rect.top - 8 : rect.bottom + 8;
      }
      setPos({ x, y });
      setOpen(true);
    }, delayDuration);
  };

  const hide = React.useCallback(() => {
    clear();
    setOpen(false);
  }, [clear]);

  return (
    <>
      <span
        style={{ display: "inline-flex" }}
        onMouseMove={show}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        {children}
      </span>
      {open && (
        createPortal(
          <div
            className={cn(
              "fixed z-[60] pointer-events-none",
              className
            )}
            style={{
              left: pos.x,
              top: pos.y,
              position: "fixed",
            }}
          >
            <div
              className={cn(
                "max-w-[220px] rounded-lg border border-black/[0.1] bg-black/[0.85] px-2.5 py-1.5 text-[10.5px] font-medium text-white shadow-lg opacity-0 animate-in fade-in zoom-in duration-100",
                side === "top" ? "translate-y-[-6px]" : side === "bottom" ? "translate-y-[6px]" : side === "left" ? "translate-x-[-6px]" : "translate-x-[6px]"
              )}
            >
              {content}
              <svg
                className={cn(
                  "absolute w-3 h-3 fill-black/[0.85]",
                  side === "top"
                    ? "top-full left-1/2 -translate-x-1/2 rotate-180"
                    : side === "bottom"
                    ? "bottom-full left-1/2 -translate-x-1/2"
                    : side === "left"
                    ? "left-full top-1/2 -translate-y-1/2 rotate-90"
                    : "right-full top-1/2 -translate-y-1/2 -rotate-90"
                )}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 2l3 3m0 0 3-3m-3 3-3-3m3 3v6" />
              </svg>
            </div>
          </div>,
          document.body
        )
      )}
    </>
  );
}
