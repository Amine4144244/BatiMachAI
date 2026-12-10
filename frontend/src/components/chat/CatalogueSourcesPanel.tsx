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
    <div className="bm-sources-panel flex h-full flex-col">
      <div className="bm-sources-panel-header">
        <div className="flex items-center gap-2">
          <BookOpenText className="h-4 w-4 text-orange" aria-hidden="true" />
          <h2>Sources du catalogue</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer les sources" className="bm-panel-close"><X className="h-4 w-4" /></button>
      </div>
      <div className="bm-sources-panel-body">
        {count === 0 ? (
          <p className="bm-sources-empty">Les fiches utilisées apparaîtront ici après une recherche.</p>
        ) : (
          <>
            <p className="bm-sources-count">{count} {count === 1 ? "fiche citée" : "fiches citées"}</p>
            {groups.map((group) => (
              <section key={group.id} className="bm-sources-group">
                <h3>{group.label}</h3>
                <div className="space-y-2">
                  {group.items.map((source) => (
                    <Link key={`${source.number}-${source.supplier_id}-${source.product_id}`} to={source.url} target="_blank" rel="noopener noreferrer" className="bm-panel-source-card">
                      {source.image_url && <span className="bm-panel-source-image"><img src={source.image_url} alt="" loading="lazy" /></span>}
                      <span className="bm-panel-source-content">
                        <span className="bm-panel-source-heading">
                          <span className="bm-panel-source-number">{String(source.number).padStart(2, "0")}</span>
                          <span className="bm-panel-source-title">{source.title}</span>
                        </span>
                        {source.supplier_name && (
                          <span className="bm-panel-supplier">
                            <span className="bm-panel-supplier-label">Fournisseur</span>
                            <span className="bm-panel-supplier-name">{source.supplier_name}</span>
                            {(source.supplier_type || source.supplier_city) && (
                              <span className="bm-panel-supplier-meta">
                                {[source.supplier_type === "carriere" ? "Carrière" : source.supplier_type?.replaceAll("_", " "), source.supplier_city].filter(Boolean).join(" · ")}
                              </span>
                            )}
                            {source.supplier_verified && <span className="bm-panel-supplier-verified"><BadgeCheck className="h-3 w-3" aria-hidden="true" /> Vérifié</span>}
                          </span>
                        )}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
