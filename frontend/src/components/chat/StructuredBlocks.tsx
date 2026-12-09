import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileCheck2,
  MapPin,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Link } from "react-router-dom";
import type {
  AgentSupplierCard,
  ComparisonRow,
  RFQDraftData,
  StructuredBlock,
} from "@/types/chat";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";

interface BlockRendererProps {
  blocks: StructuredBlock[];
  selectedSupplierIds: string[];
  onToggleSupplier: (supplierId: string) => void;
  onSelectFollowUp: (option: string) => void;
  onOpenContextPanel: () => void;
  onCompareSelected: () => void;
  onPrepareRFQ: () => void;
  onConfirmRFQ: (draft: RFQDraftData) => void;
}

export function StructuredBlocksList({
  blocks,
  selectedSupplierIds,
  onToggleSupplier,
  onSelectFollowUp,
  onOpenContextPanel,
  onCompareSelected,
  onPrepareRFQ,
  onConfirmRFQ,
}: BlockRendererProps) {
  if (!blocks || blocks.length === 0) return null;

  return (
    <div className="mt-3 space-y-3">
      {blocks.map((block, index) => {
        if (block.type === "search_status") {
          const { mode, indexed_products, worker } = block.data;
          const label = mode === "hybrid"
            ? "Recherche catalogue par mots-clés et similarité"
            : "Recherche catalogue par mots-clés uniquement";
          const detail = mode === "lexical"
            ? worker === "stopped" || worker === "error"
              ? "L’indexation des produits est momentanément indisponible."
              : indexed_products === 0
                ? "L’index sémantique n’est pas encore prêt."
                : "La recherche sémantique est momentanément indisponible."
            : worker === "stopped" || worker === "error"
              ? "L’indexation des nouveaux produits est momentanément indisponible."
              : null;
          return (
            <p key={index} className="text-xs text-navy/65" role="status">
              {label}{detail ? ` · ${detail}` : ""}
            </p>
          );
        }
        if (block.type === "sources") return null;
        if (block.type === "requirement_summary") {
          const d = block.data;
          return (
            <Card key={index} className="bg-offwhite/80">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-navy">
                  <ClipboardList className="h-4 w-4 text-orange" />
                  Besoins extraits
                </div>
                <Button variant="ghost" size="sm" onClick={onOpenContextPanel}>
                  Modifier
                </Button>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                <div className="flex flex-wrap gap-3 text-navy/80">
                  <span>
                    Ville : <strong className="text-navy">{d.city || "À préciser"}</strong>
                  </span>
                  <span>
                    Livraison :{" "}
                    <strong className="text-navy">
                      {d.delivery_required === true
                        ? "Oui"
                        : d.delivery_required === false
                          ? "Retrait sur place"
                          : "À confirmer"}
                    </strong>
                  </span>
                  {d.budget && (
                    <span>
                      Budget : <strong className="text-navy">{d.budget}</strong>
                    </span>
                  )}
                </div>
                {d.materials && d.materials.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {d.materials.map((m, idx) => (
                      <Badge key={idx} variant="neutral">
                        {m.quantity ? `${m.quantity} ${m.unit ?? ""} ` : ""}
                        {m.name}
                      </Badge>
                    ))}
                  </div>
                )}
                {d.missing_fields && d.missing_fields.length > 0 && (
                  <div className="text-[11px] text-warning font-medium">
                    À préciser : {d.missing_fields.join(" • ")}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        }

        if (block.type === "follow_up_questions") {
          return (
            <div
              key={index}
              className="rounded-[12px] border border-concrete bg-offwhite p-3.5 space-y-2.5"
            >
              <div className="text-xs font-semibold text-navy">{block.data.question}</div>
              <div className="flex flex-wrap gap-2">
                {block.data.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onSelectFollowUp(opt)}
                    className="rounded-full border border-concrete bg-white px-3 py-1.5 text-xs font-medium text-navy transition-colors hover:border-orange hover:text-orange cursor-pointer"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          );
        }

        if (block.type === "supplier_cards") {
          const suppliers: AgentSupplierCard[] = block.data.suppliers || [];
          return (
            <div key={index} className="space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                {suppliers.map((sup) => {
                  const isSelected = selectedSupplierIds.includes(sup.supplier_id);
                  return (
                    <Card
                      key={sup.supplier_id}
                      className={`transition-colors ${
                        isSelected ? "border-orange ring-1 ring-orange/40" : ""
                      }`}
                    >
                      <CardHeader className="p-3.5 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/suppliers/${sup.slug}`}
                              target="_blank"
                              className="inline-flex items-center gap-1 font-heading text-[13px] font-bold text-navy hover:text-orange"
                            >
                              {sup.name}
                              <ExternalLink className="h-3 w-3 opacity-60" />
                            </Link>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-navy/70">
                              <MapPin className="h-3.5 w-3.5 text-orange" />
                              {sup.city}
                            </div>
                          </div>
                          {sup.is_verified ? (
                            <Badge variant="verified">
                              <ShieldCheck className="h-3 w-3" />
                              Vérifié
                            </Badge>
                          ) : (
                            <Badge variant="pending">En attente</Badge>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2.5 text-xs">
                        {sup.match_reasons.length > 0 && (
                          <ul className="space-y-1 text-navy/80">
                            {sup.match_reasons.map((reason) => (
                              <li key={reason} className="flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                                <span>{reason}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {sup.matching_products.length > 0 && (
                          <div className="rounded-lg border border-concrete/80 bg-offwhite p-2 space-y-1">
                            {sup.matching_products.slice(0, 2).map((p) => (
                              <div key={p.id} className="flex items-center justify-between gap-2">
                                <span className="truncate font-medium text-navy">{p.name}</span>
                                <span className="shrink-0 tabular-nums text-navy/80">
                                  {p.price_confirmed && p.unit_price !== null
                                    ? `${p.unit_price} ${p.currency}/${p.unit}`
                                    : "Prix sur demande"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {sup.delivery_cities.length > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px] text-navy/70">
                            <Truck className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              Livraison : {sup.delivery_cities.slice(0, 4).join(", ")}
                            </span>
                          </div>
                        )}

                        <div className="pt-1 flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={isSelected ? "secondary" : "outline"}
                            className="flex-1 h-7 text-[11px]"
                            onClick={() => onToggleSupplier(sup.supplier_id)}
                          >
                            {isSelected ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Sélectionné
                              </>
                            ) : (
                              "Sélectionner pour devis"
                            )}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {selectedSupplierIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-orange/40 bg-orange/10 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-navy">
                    {selectedSupplierIds.length} fournisseur(s) sélectionné(s)
                  </span>
                  <div className="flex items-center gap-2">
                    {selectedSupplierIds.length >= 2 && (
                      <Button size="sm" variant="outline" onClick={onCompareSelected}>
                        Comparer la sélection
                      </Button>
                    )}
                    <Button size="sm" variant="primary" onClick={onPrepareRFQ}>
                      Préparer un devis (RFQ)
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        }

        if (block.type === "comparison_table") {
          const rows: ComparisonRow[] = block.data.rows || [];
          return (
            <Card key={index} className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-concrete bg-offwhite text-navy/75">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Fournisseur</th>
                      <th className="px-3.5 py-2.5 font-semibold">Produit</th>
                      <th className="px-3.5 py-2.5 font-semibold">Ville</th>
                      <th className="px-3.5 py-2.5 font-semibold">Livraison</th>
                      <th className="px-3.5 py-2.5 font-semibold">Tarif</th>
                      <th className="px-3.5 py-2.5 font-semibold">Qté min.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-concrete">
                    {rows.map((r) => (
                      <tr key={r.supplier_id} className="bg-white">
                        <td className="px-3.5 py-2.5 font-semibold text-navy">
                          <div className="flex items-center gap-1.5">
                            <span>{r.name}</span>
                            {r.is_verified && <ShieldCheck className="h-3.5 w-3.5 text-success" />}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-navy/85">{r.product_name}</td>
                        <td className="px-3.5 py-2.5 text-navy/75">{r.city}</td>
                        <td className="px-3.5 py-2.5 text-navy/80">{r.delivery_display}</td>
                        <td className="px-3.5 py-2.5 font-medium tabular-nums text-navy">
                          {r.unit_price_display}
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums text-navy/75">
                          {r.min_order_qty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          );
        }

        if (block.type === "rfq_review") {
          const draft = block.data;
          return (
            <Card key={index} className="border-navy/25">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-orange">
                  <FileCheck2 className="h-4 w-4" />
                  Récapitulatif de demande de devis (RFQ)
                </div>
                <h4 className="font-heading text-base font-bold text-navy">{draft.title}</h4>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid gap-2 sm:grid-cols-2 rounded-lg bg-offwhite p-3">
                  <div>
                    Ville de livraison : <strong>{draft.delivery_city || "À préciser"}</strong>
                  </div>
                  <div>
                    Livraison : <strong>{draft.delivery_required ? "Requise" : "Retrait"}</strong>
                  </div>
                  {draft.deadline_date && (
                    <div>
                      Échéance : <strong>{draft.deadline_date}</strong>
                    </div>
                  )}
                </div>

                <div>
                  <div className="font-semibold text-navy mb-1">Matériaux demandés</div>
                  <ul className="space-y-1 text-navy/85">
                    {draft.items.map((it, idx) => (
                      <li key={idx}>
                        • {it.product_name} —{" "}
                        <strong className="tabular-nums">
                          {it.quantity} {it.unit}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="font-semibold text-navy mb-1">
                    Fournisseurs destinataires ({draft.suppliers.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.suppliers.map((s) => (
                      <Badge key={s.supplier_id} variant={s.is_verified ? "verified" : "neutral"}>
                        {s.name}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-concrete">
                  <Button size="sm" variant="outline" onClick={onOpenContextPanel}>
                    Modifier les besoins
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => onConfirmRFQ(draft)}>
                    Confirmer et envoyer
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        }

        if (block.type === "empty_state") {
          return (
            <div
              key={index}
              className="rounded-[12px] border border-warning/35 bg-warning/10 p-4 text-xs space-y-2"
            >
              <div className="flex items-center gap-2 font-semibold text-navy">
                <AlertCircle className="h-4 w-4 text-warning" />
                {block.data.message}
              </div>
              <ul className="space-y-1 text-navy/80 pl-5 list-disc">
                {block.data.suggestions.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
