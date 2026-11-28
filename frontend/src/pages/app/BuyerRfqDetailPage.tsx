import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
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

  return (
    <PublicLayout>
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-dashed-grid-fade" />
        <div className="relative mx-auto max-w-[1163px] px-4 py-8 lg:px-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/app/rfqs"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à mes demandes
            </Link>
            {rfq?.conversation_id && (
              <Link to={`/app/chat/${rfq.conversation_id}`}>
                <Button variant="outline" size="sm">
                  Reprendre la conversation IA
                </Button>
              </Link>
            )}
          </div>

          {isLoading && <Skeleton className="h-64 w-full" />}
          {isError && (
            <ErrorState
              message={error instanceof Error ? error.message : "Demande de devis introuvable."}
              onRetry={() => void refetch()}
            />
          )}

          {rfq && (
            <>
              {/* RFQ Header Card */}
              <Card>
                <CardContent className="p-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold text-[#EB7215] tabular-nums">
                        {rfq.reference}
                      </span>
                      <Badge variant={RFQ_STATUS_META[rfq.status].variant}>
                        {RFQ_STATUS_META[rfq.status].label}
                      </Badge>
                    </div>
                    <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
                      {rfq.title}
                    </h1>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#EB7215]" />
                        {rfq.delivery_city}
                        {rfq.delivery_address ? ` — ${rfq.delivery_address}` : ""}
                      </span>
                      <span>
                        {rfq.delivery_required ? "Livraison requise" : "Retrait sur place"}
                      </span>
                      {rfq.deadline_date && (
                        <span className="inline-flex items-center gap-1">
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
                      disabled={cancelMutation.isPending}
                      onClick={() => void cancelMutation.mutate()}
                    >
                      Annuler la demande
                    </Button>
                  )}
                </CardContent>
              </Card>

              {/* Requested Items & Invited Suppliers */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <h2 className="font-heading text-base font-bold text-[#0C0600]">
                      Matériaux demandés
                    </h2>
                  </CardHeader>
                  <CardContent className="divide-y divide-black/[0.06] text-sm">
                    {rfq.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                      >
                        <span className="font-medium text-ink">{item.product_name}</span>
                        <span className="tabular-nums font-semibold text-[#0C0600]">
                          {item.quantity} {item.unit}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <h2 className="font-heading text-base font-bold text-[#0C0600]">
                      Fournisseurs sollicités ({rfq.invitations.length})
                    </h2>
                  </CardHeader>
                  <CardContent className="divide-y divide-black/[0.06] text-sm">
                    {rfq.invitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/suppliers/${inv.supplier_slug}`}
                            className="font-medium text-ink hover:text-[#EB7215]"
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
                  </CardContent>
                </Card>
              </div>

              {/* Quotations comparison */}
              <div className="space-y-4">
                <h2 className="font-heading text-xl font-bold text-[#0C0600]">
                  Comparaison des devis reçus ({rfq.quotations.length})
                </h2>

                {rfq.quotations.length === 0 ? (
                  <EmptyState
                    title="En attente de réponses fournisseurs"
                    description="Les devis soumis par les fournisseurs sollicités apparaîtront ici dès leur réception."
                  />
                ) : (
                  <Card className="overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-black/[0.06] bg-tint text-muted">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Fournisseur</th>
                            <th className="px-4 py-3 font-semibold">Référence</th>
                            <th className="px-4 py-3 font-semibold">Sous-total HT</th>
                            <th className="px-4 py-3 font-semibold">Livraison</th>
                            <th className="px-4 py-3 font-semibold">TVA</th>
                            <th className="px-4 py-3 font-semibold">Total TTC</th>
                            <th className="px-4 py-3 font-semibold">Délai</th>
                            <th className="px-4 py-3 font-semibold">Statut</th>
                            <th className="px-4 py-3 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06]">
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
                              <tr key={q.id} className="bg-white hover:bg-tint/50 transition-colors">
                                <td className="px-4 py-3 font-semibold text-ink">
                                  <div className="flex items-center gap-1.5">
                                    <span>{q.supplier_name}</span>
                                    {q.supplier_verified && (
                                      <ShieldCheck className="h-3.5 w-3.5 text-success" />
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3 font-mono tabular-nums text-muted">
                                  {q.reference}
                                </td>
                                <td className="px-4 py-3 tabular-nums">
                                  {q.subtotal_ht} {q.currency}
                                </td>
                                <td className="px-4 py-3 tabular-nums">
                                  {q.delivery_fee} {q.currency}
                                </td>
                                <td className="px-4 py-3 tabular-nums">
                                  {q.tax_amount} {q.currency} ({q.tax_rate}%)
                                </td>
                                <td className="px-4 py-3 font-bold tabular-nums text-[#0C0600]">
                                  {q.total_ttc} {q.currency}
                                </td>
                                <td className="px-4 py-3 text-muted">
                                  {q.delivery_lead_days ? (
                                    <span className="inline-flex items-center gap-1">
                                      <Clock className="h-3 w-3" />
                                      {q.delivery_lead_days} j
                                    </span>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <Badge variant={meta.variant}>{meta.label}</Badge>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {canDecide ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <Button
                                        size="sm"
                                        variant="primary"
                                        disabled={acceptMutation.isPending}
                                        onClick={() => void acceptMutation.mutate(q.id)}
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                        Accepter
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={declineMutation.isPending}
                                        onClick={() => void declineMutation.mutate(q.id)}
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  ) : (
                                    <span className="text-muted">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
