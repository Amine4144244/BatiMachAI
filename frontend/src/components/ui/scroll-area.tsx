"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function ScrollArea({
  className,
  children,
  ...props
}: React.ComponentPropsWithRef<"div"> & { children?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "overflow-y-auto",
        "[&::-webkit-scrollbar]:w-2",
        "[&::-webkit-scrollbar-track]:bg-transparent",
        "[&::-webkit-scrollbar-thumb]:rounded-full",
        "[&::-webkit-scrollbar-thumb]:bg-[#cbd5e1]/45",
        "[&::-webkit-scrollbar-thumb:hover]:bg-[#cbd5e1]/70",
        className
      )}
      style={{ scrollbarWidth: "thin" }}
      {...props}
    >
      {children}
    </div>
  );
}
