import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  MapPin,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { CommercialTermsSummary } from "@/components/shared/CommercialTermsSummary";
import { EditorialPillLink } from "@/components/shared/EditorialPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { ScrollProgressBar } from "@/components/ui/MotionPrimitives";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  hasCommercialTerms,
  RETURN_REASON_LABELS,
  RETURN_REASON_OPTIONS,
  RETURN_STATUS_META,
  type CommercialTerms,
  type ReturnReason,
  type ReturnRequestItem,
} from "@/types/commercial";
import { RFQ_STATUS_META, type BuyerRFQSummary } from "./BuyerRfqsPage";

interface BuyerRFQDetail {
  id: string;
  reference: string;
  title: string;
  conversation_id: string | null;
  delivery_city: string;
  delivery_address: string | null;
  delivery_required: boolean;
  deadline_date: string | null;
  notes: string | null;
  status: BuyerRFQSummary["status"];
  created_at: string;
  items: {
    id: string;
    product_name: string;
    quantity: string;
    unit: string;
    specifications: Record<string, unknown>;
    notes: string | null;
  }[];
  invitations: {
    id: string;
    supplier_id: string;
    supplier_name: string;
    supplier_slug: string;
    supplier_city: string;
    supplier_verified: boolean;
    status: "pending" | "viewed" | "quoted" | "declined" | "expired";
  }[];
  quotations: {
    id: string;
    reference: string;
    supplier_id: string;
    supplier_name: string;
    supplier_slug: string;
    supplier_verified: boolean;
    subtotal_ht: string;
    delivery_fee: string;
    tax_rate: string;
    tax_amount: string;
    total_ttc: string;
    currency: string;
    delivery_lead_days: number | null;
    valid_until: string | null;
    notes: string | null;
    commercial_terms_snapshot?: CommercialTerms | null;
    status: "submitted" | "accepted" | "declined" | "expired" | "withdrawn";
    submitted_at: string;
    items: {
      id: string;
      description: string;
      quantity: string;
      unit: string;
      unit_price: string;
      line_total: string;
    }[];
  }[];
  return_requests?: ReturnRequestItem[];
}

const INVITATION_LABELS: Record<string, string> = {
  pending: "En attente",
  viewed: "Consulté",
  quoted: "Devis envoyé",
  declined: "Décliné",
  expired: "Expiré",
};

const QUOTE_STATUS_META: Record<
  string,
  { label: string; variant: "neutral" | "orange" | "verified" | "error" }
> = {
  submitted: { label: "Soumis", variant: "orange" },
  accepted: { label: "Accepté", variant: "verified" },
  declined: { label: "Décliné", variant: "error" },
  expired: { label: "Expiré", variant: "neutral" },
  withdrawn: { label: "Retiré", variant: "neutral" },
};

export function BuyerRfqDetailPage() {
  const { rfqId } = useParams<{ rfqId: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [returnFormQuoteId, setReturnFormQuoteId] = useState<string | null>(null);
  const [returnItemId, setReturnItemId] = useState<string>("");
  const [returnProductName, setReturnProductName] = useState("");
  const [returnQty, setReturnQty] = useState("");
  const [returnUnit, setReturnUnit] = useState("");
  const [returnReason, setReturnReason] = useState<ReturnReason>("non_conforming");
  const [returnDescription, setReturnDescription] = useState("");
  const [returnSuccess, setReturnSuccess] = useState<string | null>(null);

  const { data: rfq, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["buyer", "rfq", rfqId],
    queryFn: () => apiFetch<BuyerRFQDetail>(`/api/buyer/rfqs/${rfqId}`),
    enabled: Boolean(user && rfqId),
  });

  const acceptMutation = useMutation({
    mutationFn: (quotationId: string) =>
      apiFetch<BuyerRFQDetail>(`/api/buyer/quotations/${quotationId}/accept`, {
        method: "POST",
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["buyer", "rfq", rfqId], updated);
      void queryClient.invalidateQueries({ queryKey: ["buyer", "rfqs"] });
    },
  });

  const declineMutation = useMutation({
    mutationFn: (quotationId: string) =>
      apiFetch<BuyerRFQDetail>(`/api/buyer/quotations/${quotationId}/decline`, {
        method: "POST",
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["buyer", "rfq", rfqId], updated);
      void queryClient.invalidateQueries({ queryKey: ["buyer", "rfqs"] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiFetch<BuyerRFQDetail>(`/api/buyer/rfqs/${rfqId}/cancel`, {
        method: "POST",
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["buyer", "rfq", rfqId], updated);
      void queryClient.invalidateQueries({ queryKey: ["buyer", "rfqs"] });
    },
  });

  const returnMutation = useMutation({
    mutationFn: (quotationId: string) =>
      apiFetch<ReturnRequestItem>(`/api/buyer/quotations/${quotationId}/returns`, {
        method: "POST",
        body: JSON.stringify({
          quotation_item_id: returnItemId || null,
          product_name: returnProductName.trim(),
          quantity_affected: returnQty ? Number(returnQty) : null,
          unit: returnUnit.trim() || null,
          reason: returnReason,
          description: returnDescription.trim(),
        }),
      }),
    onSuccess: (created) => {
      setReturnFormQuoteId(null);
      setReturnDescription("");
      setReturnQty("");
      setReturnSuccess(
        `Signalement ${created.reference} transmis au fournisseur ${created.supplier_name}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["buyer", "rfq", rfqId] });
    },
  });

  const openReturnFormForQuote = (quote: BuyerRFQDetail["quotations"][number]) => {
    setReturnSuccess(null);
    returnMutation.reset();
    const first = quote.items[0];
    setReturnFormQuoteId(quote.id);
    setReturnItemId(first?.id ?? "");
    setReturnProductName(first?.description ?? "");
    setReturnUnit(first?.unit ?? "");
    setReturnQty("");
    setReturnReason("non_conforming");
    setReturnDescription("");
  };

  const handleReturnSubmit = (e: FormEvent, quotationId: string) => {
    e.preventDefault();
    if (!returnProductName.trim() || returnDescription.trim().length < 5) return;
    returnMutation.mutate(quotationId);
  };

  const actionInFlight =
    acceptMutation.isPending || declineMutation.isPending || cancelMutation.isPending;
  const actionError =
    acceptMutation.error ?? declineMutation.error ?? cancelMutation.error ?? null;

  return (
    <PublicLayout>
      <ScrollProgressBar />

      <div className="ed-wrap py-10 sm:py-14 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/app/rfqs"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#64748B] hover:text-[#0C0600]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour à mes demandes
          </Link>
          {rfq?.conversation_id && (
            <EditorialPillLink
              to={`/app/chat/${rfq.conversation_id}`}
              variant="outline"
              compact
              label="Reprendre la conversation IA"
            />
          )}
        </div>

        {isLoading && <Skeleton className="h-64 w-full rounded-[24px]" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Demande de devis introuvable."}
            onRetry={() => void refetch()}
          />
        )}

        {rfq && (
          <>
            {/* RFQ Header */}
            <section className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
              <div className="rounded-[18px] bg-white p-6 sm:p-8 flex flex-col md:flex-row md:items-start justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-medium text-[#EB7215] tabular-nums">
                      {rfq.reference}
                    </span>
                    <Badge variant={RFQ_STATUS_META[rfq.status].variant}>
                      {RFQ_STATUS_META[rfq.status].label}
                    </Badge>
                  </div>
                  <h1 className="ed-h-m text-[#0C0600]">{rfq.title}</h1>
                  <div className="flex flex-wrap items-center gap-5 text-[13px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#EB7215]" />
                      {rfq.delivery_city}
                      {rfq.delivery_address ? ` — ${rfq.delivery_address}` : ""}
                    </span>
                    <span>
                      {rfq.delivery_required ? "Livraison requise" : "Retrait sur place"}
                    </span>
                    {rfq.deadline_date && (
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <Calendar className="h-3.5 w-3.5" />
                        Échéance : {rfq.deadline_date}
                      </span>
                    )}
                  </div>
                </div>

                {rfq.status !== "accepted" && rfq.status !== "cancelled" && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={actionInFlight}
                    onClick={() => void cancelMutation.mutate()}
                  >
                    Annuler la demande
                  </Button>
                )}
              </div>
            </section>

            {actionError && (
              <div
                role="alert"
                className="rounded-[16px] bg-error/5 px-4 py-3 text-xs font-medium text-error ring-1 ring-error/25"
              >
                {actionError instanceof Error
                  ? actionError.message
                  : "Impossible d'effectuer cette action."}
              </div>
            )}

            {/* Requested Items & Invited Suppliers */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
                <div className="h-full rounded-[18px] bg-white p-6">
                  <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0C0600] pb-4 border-b border-[rgba(12,6,0,0.08)]">
                    Matériaux demandés
                  </h2>
                  <div className="divide-y divide-[rgba(12,6,0,0.07)] pt-3 text-sm">
                    {rfq.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between py-3 first:pt-1 last:pb-0"
                      >
                        <span className="text-[#0F172A]">{item.product_name}</span>
                        <span className="font-mono text-[13px] tabular-nums font-medium text-[#0C0600]">
                          {item.quantity} {item.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
                <div className="h-full rounded-[18px] bg-white p-6">
                  <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0C0600] pb-4 border-b border-[rgba(12,6,0,0.08)]">
                    Fournisseurs sollicités ({rfq.invitations.length})
                  </h2>
                  <div className="divide-y divide-[rgba(12,6,0,0.07)] pt-3 text-sm">
                    {rfq.invitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-2 py-3 first:pt-1 last:pb-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/suppliers/${inv.supplier_slug}`}
                            className="font-medium text-[#0C0600] hover:text-[#EB7215]"
                          >
                            {inv.supplier_name}
                          </Link>
                          {inv.supplier_verified && (
                            <ShieldCheck className="h-3.5 w-3.5 text-success" />
                          )}
                        </div>
                        <Badge variant="neutral">
                          {INVITATION_LABELS[inv.status] ?? inv.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Quotations comparison */}
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="ed-h-m text-[#0C0600]">
                  Comparaison des devis reçus ({rfq.quotations.length})
                </h2>
              </div>

              {rfq.quotations.length === 0 ? (
                <EmptyState
                  title="En attente de réponses fournisseurs"
                  description="Les devis soumis par les fournisseurs sollicités apparaîtront ici dès leur réception."
                />
              ) : (
                <div className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <div className="overflow-hidden rounded-[18px] bg-white">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[rgba(12,6,0,0.08)] bg-[#F8F9FA] text-[#64748B]">
                          <tr>
                            <th className="px-4 py-3.5 font-medium">Fournisseur</th>
                            <th className="px-4 py-3.5 font-medium">Référence</th>
                            <th className="px-4 py-3.5 font-medium">Sous-total HT</th>
                            <th className="px-4 py-3.5 font-medium">Livraison</th>
                            <th className="px-4 py-3.5 font-medium">TVA</th>
                            <th className="px-4 py-3.5 font-medium">Total TTC</th>
                            <th className="px-4 py-3.5 font-medium">Délai</th>
                            <th className="px-4 py-3.5 font-medium">Statut</th>
                            <th className="px-4 py-3.5 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[rgba(12,6,0,0.06)]">
                          {rfq.quotations.map((q) => {
                            const meta = QUOTE_STATUS_META[q.status] ?? {
                              label: q.status,
                              variant: "neutral" as const,
                            };
                            const canDecide =
                              q.status === "submitted" &&
                              rfq.status !== "accepted" &&
                              rfq.status !== "cancelled";
                            return (
                              <tr
                                key={q.id}
                                className="bg-white hover:bg-[#F8F9FA]/70 transition-colors"
                              >
                                <td className="px-4 py-3.5 font-medium text-[#0C0600]">
                                  <div className="flex items-center gap-1.5">
                                    <span>{q.supplier_name}</span>
                                    {q.supplier_verified && (
                                      <ShieldCheck className="h-3.5 w-3.5 text-success" />
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 font-mono tabular-nums text-[#64748B]">
                                  {q.reference}
                                </td>
                                <td className="px-4 py-3.5 font-mono tabular-nums">
                                  {q.subtotal_ht} {q.currency}
                                </td>
                                <td className="px-4 py-3.5 font-mono tabular-nums">
                                  {q.delivery_fee} {q.currency}
                                </td>
                                <td className="px-4 py-3.5 font-mono tabular-nums">
                                  {q.tax_amount} {q.currency} ({q.tax_rate}%)
                                </td>
                                <td className="px-4 py-3.5 font-mono font-medium tabular-nums text-[#0C0600]">
                                  {q.total_ttc} {q.currency}
                                </td>
                                <td className="px-4 py-3.5 font-mono tabular-nums text-[#64748B]">
                                  {q.delivery_lead_days ? (
                                    <span className="inline-flex items-center gap-1">
                                      <Clock className="h-3 w-3" />
                                      {q.delivery_lead_days} j
                                    </span>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td className="px-4 py-3.5">
                                  <Badge variant={meta.variant}>{meta.label}</Badge>
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  {canDecide ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <Button
                                        size="sm"
                                        variant="primary"
                                        disabled={actionInFlight}
                                        onClick={() => void acceptMutation.mutate(q.id)}
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                        Accepter
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={actionInFlight}
                                        onClick={() => void declineMutation.mutate(q.id)}
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  ) : q.status === "accepted" ? (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReturnFormForQuote(q)}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      Signaler un retour
                                    </Button>
                                  ) : (
                                    <span className="text-[#64748B]">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Commercial & Return Terms per Quotation */}
              {rfq.quotations.some((q) => hasCommercialTerms(q.commercial_terms_snapshot)) && (
                <div className="space-y-3 pt-2">
                  <h3 className="text-sm font-semibold text-[#0C0600]">
                    Conditions commerciales, livraison &amp; retours des devis
                  </h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    {rfq.quotations
                      .filter((q) => hasCommercialTerms(q.commercial_terms_snapshot))
                      .map((q) => (
                        <div
                          key={q.id}
                          className="rounded-[18px] bg-white p-5 ring-1 ring-[rgba(12,6,0,0.08)] space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-[rgba(12,6,0,0.06)] pb-2.5">
                            <span className="text-sm font-semibold text-[#0C0600]">
                              {q.supplier_name}
                            </span>
                            <span className="font-mono text-xs text-[#64748B]">{q.reference}</span>
                          </div>
                          <CommercialTermsSummary terms={q.commercial_terms_snapshot} compact />
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Buyer Return Report Form (linked strictly to an accepted quotation) */}
              {returnFormQuoteId &&
                (() => {
                  const targetQuote = rfq.quotations.find((q) => q.id === returnFormQuoteId);
                  if (!targetQuote) return null;
                  return (
                    <section className="rounded-[24px] bg-[#FDF1E8]/60 p-3 ring-1 ring-[#EB7215]/30">
                      <form
                        onSubmit={(e) => handleReturnSubmit(e, targetQuote.id)}
                        className="rounded-[18px] bg-white p-6 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#EB7215]">
                              <RotateCcw className="h-3.5 w-3.5" />
                              Signaler un produit à retourner / non-conformité
                            </div>
                            <h3 className="mt-1 text-base font-semibold text-[#0C0600]">
                              Devis {targetQuote.reference} — {targetQuote.supplier_name}
                            </h3>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              Ce signalement crée une trace écrite transmise directement au
                              fournisseur pour organiser un échange, un remplacement ou une reprise.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setReturnFormQuoteId(null)}
                            aria-label="Fermer le formulaire"
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        {hasCommercialTerms(targetQuote.commercial_terms_snapshot) && (
                          <div className="rounded-xl bg-[#F8F9FA] p-3.5 ring-1 ring-black/[0.06]">
                            <CommercialTermsSummary
                              terms={targetQuote.commercial_terms_snapshot}
                              compact
                            />
                          </div>
                        )}

                        <div className="grid gap-4 sm:grid-cols-2">
                          {targetQuote.items.length > 0 && (
                            <div>
                              <label className="block text-xs font-medium text-[#0C0600] mb-1">
                                Ligne du devis concernée
                              </label>
                              <Select
                                value={returnItemId}
                                onChange={(e) => {
                                  const id = e.target.value;
                                  setReturnItemId(id);
                                  const found = targetQuote.items.find((it) => it.id === id);
                                  if (found) {
                                    setReturnProductName(found.description);
                                    setReturnUnit(found.unit);
                                  }
                                }}
                              >
                                {targetQuote.items.map((it) => (
                                  <option key={it.id} value={it.id}>
                                    {it.description} ({it.quantity} {it.unit})
                                  </option>
                                ))}
                                <option value="">Autre produit du devis</option>
                              </Select>
                            </div>
                          )}

                          <div>
                            <label className="block text-xs font-medium text-[#0C0600] mb-1">
                              Motif du retour *
                            </label>
                            <Select
                              value={returnReason}
                              onChange={(e) => setReturnReason(e.target.value as ReturnReason)}
                            >
                              {RETURN_REASON_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </Select>
                          </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-[#0C0600] mb-1">
                              Produit concerné *
                            </label>
                            <Input
                              required
                              value={returnProductName}
                              onChange={(e) => setReturnProductName(e.target.value)}
                              placeholder="Ex. : Ciment CPJ 45 — sacs 50 kg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#0C0600] mb-1">
                              Quantité concernée ({returnUnit || "unité"})
                            </label>
                            <Input
                              type="number"
                              min="0.01"
                              step="any"
                              value={returnQty}
                              onChange={(e) => setReturnQty(e.target.value)}
                              placeholder="Optionnel"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#0C0600] mb-1">
                            Pourquoi ce produit doit-il être retourné ? *
                          </label>
                          <Textarea
                            required
                            rows={3}
                            value={returnDescription}
                            onChange={(e) => setReturnDescription(e.target.value)}
                            placeholder="Décrivez précisément le problème constaté (ex. : 25 sacs livrés déchirés/humides, référence différente du devis, écart sur le bon de livraison)…"
                          />
                        </div>

                        {returnMutation.isError && (
                          <p role="alert" className="text-xs font-medium text-error">
                            {returnMutation.error instanceof Error
                              ? returnMutation.error.message
                              : "Impossible d'envoyer le signalement."}
                          </p>
                        )}

                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setReturnFormQuoteId(null)}
                          >
                            Annuler
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={
                              returnMutation.isPending ||
                              !returnProductName.trim() ||
                              returnDescription.trim().length < 5
                            }
                          >
                            {returnMutation.isPending
                              ? "Envoi en cours..."
                              : "Envoyer le signalement au fournisseur"}
                          </Button>
                        </div>
                      </form>
                    </section>
                  );
                })()}

              {returnSuccess && (
                <div className="rounded-[16px] bg-success/10 px-4 py-3 text-xs font-medium text-success ring-1 ring-success/30">
                  {returnSuccess}
                </div>
              )}

              {/* Buyer Return Requests History */}
              {rfq.return_requests && rfq.return_requests.length > 0 && (
                <div className="space-y-3 pt-4">
                  <h2 className="ed-h-m text-[#0C0600]">
                    Retours &amp; signalements ({rfq.return_requests.length})
                  </h2>
                  <div className="space-y-3">
                    {rfq.return_requests.map((ret) => {
                      const statusMeta = RETURN_STATUS_META[ret.status] ?? {
                        label: ret.status,
                        variant: "neutral" as const,
                      };
                      return (
                        <div
                          key={ret.id}
                          className="rounded-[20px] bg-white p-5 ring-1 ring-[rgba(12,6,0,0.08)] space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-[#EB7215]">
                                {ret.reference}
                              </span>
                              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                              <span className="text-xs text-[#64748B]">
                                {ret.supplier_name} · Devis {ret.quotation_reference}
                              </span>
                            </div>
                            <span className="text-xs text-[#64748B]">
                              {new Date(ret.created_at).toLocaleDateString("fr-FR")}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-[#0C0600]">
                            {ret.product_name}
                            {ret.quantity_affected && (
                              <span className="ml-2 font-mono text-xs font-normal text-[#64748B]">
                                ({ret.quantity_affected} {ret.unit ?? ""})
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#64748B]">
                            Motif :{" "}
                            <strong className="text-[#0C0600]">
                              {RETURN_REASON_LABELS[ret.reason] ?? ret.reason}
                            </strong>
                          </div>
                          <p className="text-xs text-[#334155] whitespace-pre-wrap">
                            {ret.description}
                          </p>
                          {ret.supplier_response && (
                            <div className="rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs text-[#0F172A] ring-1 ring-black/[0.06]">
                              <span className="font-semibold text-[#EB7215]">
                                Réponse de {ret.supplier_name} :
                              </span>{" "}
                              {ret.supplier_response}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </PublicLayout>
  );
}
