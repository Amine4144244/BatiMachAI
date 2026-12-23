import { BadgeCheck, BookOpenText, ChevronDown, ExternalLink } from "lucide-react";
import { createContext, useContext, useState, type HTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface SourcesContextValue {
  open: boolean;
  toggle: () => void;
}

const SourcesContext = createContext<SourcesContextValue | null>(null);

export interface SourcesProps extends HTMLAttributes<HTMLDivElement> {
  defaultOpen?: boolean;
}

export function Sources({
  defaultOpen = false,
  className,
  children,
  ...props
}: SourcesProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <SourcesContext.Provider value={{ open, toggle: () => setOpen((v) => !v) }}>
      <div className={cn("pt-1", className)} {...props}>
        {children}
      </div>
    </SourcesContext.Provider>
  );
}

export interface SourcesTriggerProps extends HTMLAttributes<HTMLButtonElement> {
  count: number;
}

export function SourcesTrigger({ count, className, ...props }: SourcesTriggerProps) {
  const ctx = useContext(SourcesContext);
  if (!ctx) return null;

  return (
    <button
      type="button"
      aria-expanded={ctx.open}
      onClick={ctx.toggle}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[11.5px] font-medium text-[#475569] transition-colors hover:border-[#EB7215]/50 hover:bg-[#FDF1E8]/60 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer",
        className,
      )}
      {...props}
    >
      <BookOpenText className="h-3.5 w-3.5 text-[#EB7215]" aria-hidden="true" />
      <span>
        {count} {count === 1 ? "source du catalogue" : "sources du catalogue"}
      </span>
      <ChevronDown
        className={cn("h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-150", ctx.open && "rotate-180")}
        aria-hidden="true"
      />
    </button>
  );
}

export function SourcesContent({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const ctx = useContext(SourcesContext);
  if (!ctx || !ctx.open) return null;

  return (
    <div
      className={cn(
        "mt-2 grid gap-2 sm:grid-cols-2 rounded-[14px] border border-[#E2E8F0] bg-[#FAFBFB] p-2.5",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface SourceProps {
  href: string;
  number: number;
  title: string;
  supplierName?: string;
  supplierCity?: string;
  verified?: boolean;
  imageUrl?: string | null;
  children?: ReactNode;
}

export function Source({
  href,
  number,
  title,
  supplierName,
  supplierCity,
  verified,
  imageUrl,
}: SourceProps) {
  return (
    <Link
      to={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-2.5 rounded-[10px] border border-[#E6EAEF] bg-white p-2.5 text-left transition-colors hover:border-[#EB7215]/60"
    >
      {imageUrl && (
        <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-md bg-[#F4F6F6]">
          <img src={imageUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5">
          <span className="tabular-nums text-[11px] font-bold text-[#C25E14]">
            [{number}]
          </span>
          <span className="truncate text-xs font-semibold text-[#0F172A] group-hover:text-[#EB7215]">
            {title}
          </span>
        </span>
        {(supplierName || supplierCity) && (
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
            {supplierName && <span className="truncate">{supplierName}</span>}
            {supplierCity && <span>· {supplierCity}</span>}
            {verified && (
              <span className="inline-flex items-center gap-0.5 font-medium text-[#18725E]">
                <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                Vérifié
              </span>
            )}
          </span>
        )}
      </span>
      <ExternalLink
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#EB7215]"
        aria-hidden="true"
      />
    </Link>
  );
}
