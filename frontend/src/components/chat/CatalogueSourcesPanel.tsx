import { BadgeCheck, BookOpenText, ExternalLink, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { CatalogueSource } from "@/types/chat";

export interface SourceGroup {
  id: string;
  label: string;
  items: CatalogueSource[];
}

interface CatalogueSourcesPanelProps {
  groups: SourceGroup[];
  onClose: () => void;
}

export function CatalogueSourcesPanel({ groups, onClose }: CatalogueSourcesPanelProps) {
  const count = groups.reduce((total, group) => total + group.items.length, 0);

  return (
    <div className="flex h-full w-[304px] max-w-[90vw] flex-col border-l border-[#E6EAEF] bg-[#F7F8FA] text-[#0F172A]">
      <div className="flex h-14 items-center justify-between gap-3 border-b border-[#E6EAEF] px-4 shrink-0">
        <div className="flex items-center gap-2">
          <BookOpenText className="h-4 w-4 text-[#EB7215]" aria-hidden="true" />
          <h2 className="font-heading text-[13px] font-bold text-[#0F172A]">
            Sources du catalogue
          </h2>
          {count > 0 && (
            <span className="rounded-full bg-[#FDF1E8] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#C25E14]">
              {count}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer les sources"
          className="grid h-7 w-7 place-items-center rounded-lg text-[#64748B] transition-colors hover:bg-[#EAECEF] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-4">
        {count === 0 ? (
          <p className="px-1 text-xs leading-relaxed text-[#64748B]">
            Les fiches produits et fournisseurs utilisées dans la conversation apparaîtront ici.
          </p>
        ) : (
          <div className="space-y-5">
            {groups.map((group) => (
              <section key={group.id}>
                <h3 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#94A3B8]">
                  {group.label}
                </h3>
                <div className="space-y-2">
                  {group.items.map((source) => (
                    <Link
                      key={`${source.number}-${source.supplier_id}-${source.product_id}`}
                      to={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start gap-2.5 rounded-[12px] border border-[#E6EAEF] bg-white p-3 text-left transition-all hover:border-[#EB7215]/60 hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215]"
                    >
                      {source.image_url && (
                        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#F4F6F8]">
                          <img
                            src={source.image_url}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-contain"
                          />
                        </span>
                      )}
                      <span className="flex flex-1 min-w-0 flex-col gap-1.5">
                        <span className="flex items-baseline gap-1.5">
                          <span className="tabular-nums text-[11px] font-bold text-[#C25E14]">
                            {String(source.number).padStart(2, "0")}
                          </span>
                          <span className="min-w-0 text-xs font-semibold leading-snug text-[#0F172A] group-hover:text-[#EB7215]">
                            {source.title}
                          </span>
                        </span>
                        {source.supplier_name && (
                          <span className="flex flex-col items-start gap-0.5 border-t border-[#F1F5F9] pt-1.5">
                            <span className="text-[11px] font-medium text-[#334155]">
                              {source.supplier_name}
                            </span>
                            {(source.supplier_type || source.supplier_city) && (
                              <span className="text-[10.5px] text-[#64748B]">
                                {[
                                  source.supplier_type === "carriere"
                                    ? "Carrière"
                                    : source.supplier_type?.replaceAll("_", " "),
                                  source.supplier_city,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            )}
                            {source.supplier_verified && (
                              <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#18725E]">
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
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
