import { ArrowUp, Square } from "lucide-react";
import {
  forwardRef,
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

export type PromptStatus = "ready" | "submitted" | "streaming" | "error";

export function PromptInput({
  className,
  children,
  ...props
}: FormHTMLAttributes<HTMLFormElement>) {
  return (
    <form
      className={cn(
        "mx-auto flex w-full max-w-[820px] items-end gap-2 rounded-[18px] border border-[#DCE2E8] bg-white p-2 pl-4 shadow-[0_8px_28px_rgba(15,23,42,0.06),0_1px_2px_rgba(15,23,42,0.04)] transition-all focus-within:border-[#EB7215]/75 focus-within:shadow-[0_0_0_3px_rgba(235,114,21,0.12),0_10px_28px_rgba(15,23,42,0.07)]",
        className,
      )}
      {...props}
    >
      {children}
    </form>
  );
}

export interface PromptInputTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  onSubmitShortcut?: () => void;
}

export const PromptInputTextarea = forwardRef<
  HTMLTextAreaElement,
  PromptInputTextareaProps
>(({ className, value, onKeyDown, onSubmitShortcut, ...props }, ref) => {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);

  const setRefs = (el: HTMLTextAreaElement | null) => {
    internalRef.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };

  useEffect(() => {
    const el = internalRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSubmitShortcut?.();
    }
    onKeyDown?.(e);
  };

  return (
    <textarea
      ref={setRefs}
      rows={1}
      value={value}
      onKeyDown={handleKeyDown}
      className={cn(
        "flex-1 max-h-[168px] min-h-[24px] resize-none border-0 bg-transparent py-2 text-[14.5px] leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none",
        className,
      )}
      {...props}
    />
  );
});
PromptInputTextarea.displayName = "PromptInputTextarea";

export function PromptInputToolbar({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "mx-auto mb-2 flex w-full max-w-[820px] flex-wrap items-center gap-1.5 px-1",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface PromptInputSubmitProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  status?: PromptStatus;
  onStop?: () => void;
}

export function PromptInputSubmit({
  status = "ready",
  onStop,
  disabled,
  className,
  ...props
}: PromptInputSubmitProps) {
  const isBusy = status === "submitted" || status === "streaming";

  if (isBusy && onStop) {
    return (
      <button
        type="button"
        onClick={onStop}
        aria-label="Arrêter la génération"
        title="Arrêter la génération"
        className={cn(
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#0F172A] text-white shadow-xs transition-colors hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer",
          className,
        )}
        {...props}
      >
        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="submit"
      disabled={disabled || isBusy}
      aria-label="Envoyer le message"
      title="Envoyer (Entrée)"
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#EB7215] text-white shadow-[0_2px_8px_rgba(235,114,21,0.28)] transition-all hover:bg-[#D66813] disabled:bg-[#E8ECF0] disabled:text-[#94A3B8] disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] focus-visible:ring-offset-1 cursor-pointer",
        className,
      )}
      {...props}
    >
      <ArrowUp className="h-[18px] w-[18px] stroke-[2.25]" aria-hidden="true" />
    </button>
  );
}
