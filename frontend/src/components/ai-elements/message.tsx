import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type MessageRole = "user" | "assistant" | "system";

export interface MessageProps extends HTMLAttributes<HTMLDivElement> {
  from: MessageRole;
}

export function Message({ from, className, children, ...props }: MessageProps) {
  const isUser = from === "user";
  return (
    <div
      data-role={from}
      className={cn(
        "group/message flex w-full gap-3.5",
        isUser ? "bm-user-turn justify-end" : "bm-assistant-turn items-start justify-start",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface MessageAvatarProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function MessageAvatar({ className, children, ...props }: MessageAvatarProps) {
  return (
    <div
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface MessageContentProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "user" | "assistant";
}

export function MessageContent({
  variant = "assistant",
  className,
  children,
  ...props
}: MessageContentProps) {
  if (variant === "user") {
    return (
      <div
        className={cn(
          "max-w-[78%] rounded-[20px] rounded-br-[6px] border border-[#E6EAEF] bg-[#F1F4F8] px-4 py-2.5 text-[14.5px] leading-relaxed text-[#0F172A] whitespace-pre-wrap",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  }

  return (
    <div className={cn("flex-1 min-w-0 space-y-2.5", className)} {...props}>
      {children}
    </div>
  );
}

export function MessageResponse({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "max-w-[720px] text-[15px] leading-[1.78] text-[#17232E] whitespace-pre-wrap",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function MessageActions({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 pt-0.5 opacity-80 transition-opacity group-hover/message:opacity-100",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface MessageActionProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

export function MessageAction({
  label,
  className,
  children,
  ...props
}: MessageActionProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
