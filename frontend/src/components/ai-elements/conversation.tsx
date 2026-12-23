import { ArrowDown } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

interface ConversationContextValue {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  isAtBottom: boolean;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
}

const ConversationContext = createContext<ConversationContextValue | null>(null);

function useConversation() {
  const ctx = useContext(ConversationContext);
  if (!ctx) {
    throw new Error("Conversation subcomponents must be rendered inside <Conversation>.");
  }
  return ctx;
}

export interface ConversationProps extends HTMLAttributes<HTMLDivElement> {
  /** Change this value (e.g., message count + streaming length) to trigger stick-to-bottom. */
  stickKey?: string | number;
}

export function Conversation({
  className,
  children,
  stickKey,
  ...props
}: ConversationProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const isAtBottomRef = useRef(true);

  const checkIsAtBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance <= 72;
    isAtBottomRef.current = nearBottom;
    setIsAtBottom(nearBottom);
    return nearBottom;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isAtBottomRef.current = true;
    setIsAtBottom(true);
  }, []);

  useEffect(() => {
    if (isAtBottomRef.current) {
      const el = scrollRef.current;
      if (el) {
        el.scrollTo({ top: el.scrollHeight, behavior: "auto" });
      }
    }
  }, [stickKey]);

  return (
    <ConversationContext.Provider value={{ scrollRef, isAtBottom, scrollToBottom }}>
      <div className={cn("relative flex-1 min-h-0 flex flex-col", className)} {...props}>
        <div
          ref={scrollRef}
          onScroll={checkIsAtBottom}
          className="bm-answer-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8"
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {children}
        </div>
      </div>
    </ConversationContext.Provider>
  );
}

export function ConversationContent({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("mx-auto w-full max-w-[820px] space-y-7 pb-6", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export interface ConversationEmptyStateProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  icon?: ReactNode;
  eyebrow?: string;
  title: ReactNode;
  description?: string;
}

export function ConversationEmptyState({
  icon,
  eyebrow,
  title,
  description,
  children,
  className,
  ...props
}: ConversationEmptyStateProps) {
  return (
    <div
      className={cn(
        "bm-empty-state mx-auto flex max-w-[700px] flex-col items-center text-center",
        className,
      )}
      {...props}
    >
      {icon && <div className="bm-empty-mark mb-5">{icon}</div>}
      {eyebrow && (
        <p className="bm-eyebrow mb-3 uppercase">{eyebrow}</p>
      )}
      <h2 className="font-heading text-[clamp(28px,4vw,46px)] font-semibold tracking-[-0.04em] leading-[1.08] text-[#0F172A]">
        {title}
      </h2>
      {description && (
        <p className="mt-4 max-w-[520px] text-[14px] leading-relaxed text-[#64748B]">
          {description}
        </p>
      )}
      {children && <div className="mt-10 w-full">{children}</div>}
    </div>
  );
}

export function ConversationScrollButton({
  className,
  ...props
}: HTMLAttributes<HTMLButtonElement>) {
  const { isAtBottom, scrollToBottom } = useConversation();
  if (isAtBottom) return null;

  return (
    <button
      type="button"
      onClick={() => scrollToBottom("smooth")}
      aria-label="Aller au dernier message"
      className={cn(
        "absolute bottom-4 left-1/2 z-10 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#0F172A] shadow-[0_6px_20px_rgba(15,23,42,0.12)] backdrop-blur-md transition-all hover:border-[#EB7215]/60 hover:text-[#EB7215] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer",
        className,
      )}
      {...props}
    >
      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Dernier message</span>
    </button>
  );
}
