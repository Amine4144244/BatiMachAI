import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Calendar, CheckCircle2, MapPin, MessageSquare, Pencil } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";

interface RequestDetail {
  invitation_id: string;
  invitation_status: string;
  rfq_id: string;
  rfq_reference: string;
  title: string;
  delivery_city: string;
  delivery_address: string | null;
  delivery_required: boolean;
  deadline_date: string | null;
  notes: string | null;
  rfq_status: string;
  items: {
    id: string;
    product_name: string;
    quantity: number;
    unit: string;
  }[];
  existing_quotation: {
    id: string;
    reference: string;
    subtotal_ht: string;
    delivery_fee: string;
    tax_rate: string;
    tax_amount: string;
    total_ttc: string;
    currency: string;
    delivery_lead_days: number | null;
    valid_until: string | null;
    notes: string | null;
    revision_count?: number;
    buyer_negotiation_note?: string | null;
    buyer_negotiation_at?: string | null;
    status: string;
    items: {
      id: string;
      rfq_item_id: string | null;
      description: string;
      quantity: number;
      unit: string;
      unit_price: number;
      line_total: number;
    }[];
  } | null;
}

interface QuoteLineState {
  rfq_item_id: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: string;
}

export function SupplierRequestDetailPage() {
  const { rfqId } = useParams<{ rfqId: string }>();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "request", rfqId],
    queryFn: () => apiFetch<RequestDetail>(`/api/supplier/requests/${rfqId}`),
    enabled: Boolean(rfqId),
  });

  const [lines, setLines] = useState<QuoteLineState[]>([]);
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [taxRate, setTaxRate] = useState("20");
  const [leadDays, setLeadDays] = useState("2");
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [isRevising, setIsRevising] = useState(false);

  useEffect(() => {
    if (!data) return;
    const existing = data.existing_quotation;
    if (existing && existing.items?.length) {
      setLines(
        existing.items.map((it) => ({
          rfq_item_id: it.rfq_item_id || it.id,
          description: it.description,
          quantity: it.quantity,
          unit: it.unit,
          unit_price: String(it.unit_price),
        })),
      );
      setDeliveryFee(String(existing.delivery_fee ?? "0"));
      setTaxRate(String(existing.tax_rate ?? "20"));
      setLeadDays(existing.delivery_lead_days !== null ? String(existing.delivery_lead_days) : "");
      setValidUntil(existing.valid_until ?? "");
      setNotes(existing.notes ?? "");
    } else {
      setLines(
        data.items.map((it) => ({
          rfq_item_id: it.id,
          description: it.product_name,
          quantity: it.quantity,
          unit: it.unit,
          unit_price: "",
        })),
      );
    }
  }, [data]);

  const submitMutation = useMutation({
    mutationFn: () => {
      const existingId = isRevising ? data?.existing_quotation?.id : null;
      const endpoint = existingId
        ? `/api/supplier/quotations/${existingId}`
        : `/api/supplier/requests/${rfqId}/quotation`;
      const method = existingId ? "PUT" : "POST";
      return apiFetch(endpoint, {
        method,
        body: JSON.stringify({
          items: lines.map((l) => ({
            rfq_item_id: l.rfq_item_id,
            description: l.description,
            quantity: l.quantity,
            unit: l.unit,
            unit_price: Number(l.unit_price),
          })),
          delivery_fee: Number(deliveryFee) || 0,
          tax_rate: Number(taxRate) || 0,
          delivery_lead_days: leadDays ? Number(leadDays) : null,
          valid_until: validUntil || null,
          notes: notes || null,
        }),
      });
    },
    onSuccess: async () => {
      setIsRevising(false);
      await queryClient.invalidateQueries({ queryKey: ["supplier", "request", rfqId] });
      await queryClient.invalidateQueries({ queryKey: ["supplier", "requests"] });
      await queryClient.invalidateQueries({ queryKey: ["supplier", "quotations"] });
      await queryClient.invalidateQueries({ queryKey: ["supplier", "overview"] });
    },
  });

  const declineMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/supplier/requests/${rfqId}/decline`, { method: "POST" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supplier", "request", rfqId] });
      await queryClient.invalidateQueries({ queryKey: ["supplier", "requests"] });
    },
  });

  const subtotal = lines.reduce(
    (acc, l) => acc + (Number(l.quantity) || 0) * (Number(l.unit_price) || 0),
    0,
  );
  const fee = Number(deliveryFee) || 0;
  const tvaRate = Number(taxRate) || 0;
  const tvaAmount = ((subtotal + fee) * tvaRate) / 100;
  const totalTtc = subtotal + fee + tvaAmount;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitMutation.mutate();
  };

  return (
    <SupplierLayout>
      <div className="space-y-6">
        <Link
          to="/supplier/requests"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour aux demandes reçues
        </Link>

        {isLoading && <Skeleton className="h-64 w-full" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Demande inaccessible."}
            onRetry={() => void refetch()}
          />
        )}

        {data && (
          <>
            <Card>
              <CardContent className="p-6 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#EB7215] tabular-nums">
                    {data.rfq_reference}
                  </span>
                  <Badge variant="neutral">{data.invitation_status}</Badge>
                </div>
                <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
                  {data.title}
                </h1>
                <div className="flex flex-wrap gap-4 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#EB7215]" />
                    {data.delivery_city}
                    {data.delivery_address ? ` — ${data.delivery_address}` : ""}
                  </span>
                  <span>
                    {data.delivery_required ? "Livraison souhaitée" : "Retrait possible"}
                  </span>
                  {data.deadline_date && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Échéance : {data.deadline_date}
                    </span>
                  )}
                </div>
                {data.notes && <p className="text-xs text-ink/80">{data.notes}</p>}
              </CardContent>
            </Card>

            {data.existing_quotation && !isRevising ? (
              <Card className="ring-success/35">
                <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-success">
                    <CheckCircle2 className="h-4 w-4" />
                    Devis soumis :{" "}
                    <span className="font-mono">{data.existing_quotation.reference}</span>
                    {(data.existing_quotation.revision_count ?? 0) > 0 && (
                      <Badge variant="verified">
                        Révisé v{(data.existing_quotation.revision_count ?? 0) + 1}
                      </Badge>
                    )}
                  </div>
                  {data.existing_quotation.status === "submitted" &&
                    data.rfq_status !== "accepted" &&
                    data.rfq_status !== "cancelled" &&
                    data.rfq_status !== "closed" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setIsRevising(true)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Réviser le devis
                      </Button>
                    )}
                </CardHeader>
                <CardContent className="space-y-4">
                  {data.existing_quotation.buyer_negotiation_note && (
                    <div className="rounded-xl bg-[#FDF1E8]/80 p-3.5 text-xs ring-1 ring-[#F6BE93] space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-[#A7510F]">
                        <MessageSquare className="h-3.5 w-3.5 text-[#EB7215]" />
                        Demande de négociation de l&apos;acheteur
                      </div>
                      <p className="text-ink whitespace-pre-wrap">
                        « {data.existing_quotation.buyer_negotiation_note} »
                      </p>
                      {data.existing_quotation.status === "submitted" && (
                        <p className="text-[11px] text-[#A7510F]">
                          Cliquez sur « Réviser le devis » pour mettre à jour vos prix après accord.
                        </p>
                      )}
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-4 text-xs">
                    <div>
                      Sous-total HT :{" "}
                      <strong className="tabular-nums text-[#0C0600]">
                        {data.existing_quotation.subtotal_ht} {data.existing_quotation.currency}
                      </strong>
                    </div>
                    <div>
                      Livraison :{" "}
                      <strong className="tabular-nums text-[#0C0600]">
                        {data.existing_quotation.delivery_fee} {data.existing_quotation.currency}
                      </strong>
                    </div>
                    <div>
                      TVA ({data.existing_quotation.tax_rate}%) :{" "}
                      <strong className="tabular-nums text-[#0C0600]">
                        {data.existing_quotation.tax_amount} {data.existing_quotation.currency}
                      </strong>
                    </div>
                    <div>
                      Total TTC :{" "}
                      <strong className="tabular-nums text-[#0C0600]">
                        {data.existing_quotation.total_ttc} {data.existing_quotation.currency}
                      </strong>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : data.invitation_status === "declined" ? (
              <Card>
                <CardContent className="p-6 text-sm text-muted">
                  Vous avez décliné cette demande de devis.
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-bold text-[#0C0600]">
                    {isRevising
                      ? `Réviser le devis ${data.existing_quotation?.reference ?? ""}`
                      : "Préparer et soumettre un devis"}
                  </h2>
                  {isRevising && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setIsRevising(false)}
                    >
                      Annuler la révision
                    </Button>
                  )}
                </CardHeader>
                <CardContent>
                  {isRevising && data.existing_quotation?.buyer_negotiation_note && (
                    <div className="mb-4 rounded-xl bg-[#FDF1E8]/80 p-3.5 text-xs ring-1 ring-[#F6BE93] space-y-1">
                      <div className="font-bold text-[#A7510F]">
                        Message de négociation de l&apos;acheteur
                      </div>
                      <p className="text-ink whitespace-pre-wrap">
                        « {data.existing_quotation.buyer_negotiation_note} »
                      </p>
                    </div>
                  )}
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-3">
                      {lines.map((l, idx) => {
                        const lineTotal = (Number(l.quantity) || 0) * (Number(l.unit_price) || 0);
                        return (
                          <div
                            key={l.rfq_item_id}
                            className="grid gap-3 sm:grid-cols-[1.5fr_110px_140px_130px] items-center rounded-xl bg-tint p-3 text-xs ring-1 ring-black/[0.06]"
                          >
                            <div>
                              <div className="font-semibold text-ink">{l.description}</div>
                              <div className="text-muted">Unité : {l.unit}</div>
                            </div>
                            <div className="tabular-nums font-medium text-ink">
                              Qté : {l.quantity}
                            </div>
                            <div>
                              <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={l.unit_price}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, unit_price: e.target.value } : row,
                                    ),
                                  )
                                }
                                placeholder="Prix unit. HT"
                                className="h-8 bg-white tabular-nums"
                              />
                            </div>
                            <div className="text-right font-semibold tabular-nums text-[#0C0600]">
                              {lineTotal.toFixed(2)} MAD
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-4">
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          Frais livraison HT (MAD)
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={deliveryFee}
                          onChange={(e) => setDeliveryFee(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          TVA (%)
                        </label>
                        <Input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={taxRate}
                          onChange={(e) => setTaxRate(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          Délai livraison (jours)
                        </label>
                        <Input
                          type="number"
                          min="0"
                          value={leadDays}
                          onChange={(e) => setLeadDays(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          Validité du devis
                        </label>
                        <Input
                          type="date"
                          value={validUntil}
                          onChange={(e) => setValidUntil(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Conditions / remarques
                      </label>
                      <Textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Précisions transport, déchargement, paiement..."
                      />
                    </div>

                    {/* Deterministic preview summary */}
                    <div className="rounded-xl bg-[#FDF1E8]/60 p-4 grid gap-2 sm:grid-cols-4 text-xs ring-1 ring-[#F6BE93]">
                      <div>
                        Sous-total HT :{" "}
                        <strong className="tabular-nums text-[#0C0600]">
                          {subtotal.toFixed(2)} MAD
                        </strong>
                      </div>
                      <div>
                        Livraison :{" "}
                        <strong className="tabular-nums text-[#0C0600]">
                          {fee.toFixed(2)} MAD
                        </strong>
                      </div>
                      <div>
                        TVA ({tvaRate}%) :{" "}
                        <strong className="tabular-nums text-[#0C0600]">
                          {tvaAmount.toFixed(2)} MAD
                        </strong>
                      </div>
                      <div className="text-sm font-bold text-[#0C0600]">
                        Total TTC : <span className="tabular-nums">{totalTtc.toFixed(2)} MAD</span>
                      </div>
                    </div>

                    {submitMutation.isError && (
                      <p className="text-xs font-medium text-error">
                        {submitMutation.error instanceof Error
                          ? submitMutation.error.message
                          : "Erreur lors de l'envoi du devis."}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {isRevising ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setIsRevising(false)}
                        >
                          Annuler
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={declineMutation.isPending}
                          onClick={() => void declineMutation.mutate()}
                        >
                          Décliner la demande
                        </Button>
                      )}
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={submitMutation.isPending}
                      >
                        {submitMutation.isPending
                          ? "Enregistrement..."
                          : isRevising
                            ? "Envoyer le devis révisé"
                            : "Envoyer le devis"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </SupplierLayout>
  );
}
