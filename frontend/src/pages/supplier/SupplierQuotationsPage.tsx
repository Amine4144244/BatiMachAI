import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";

interface SupplierQuotationItem {
  id: string;
  rfq_id: string;
  rfq_reference: string;
  rfq_title: string;
  delivery_city: string;
  reference: string;
  total_ttc: string;
  currency: string;
  delivery_lead_days: number | null;
  revision_count?: number;
  buyer_negotiation_note?: string | null;
  status: "submitted" | "accepted" | "declined" | "expired" | "withdrawn";
  submitted_at: string;
}

const STATUS_BADGE: Record<
  SupplierQuotationItem["status"],
  { label: string; variant: "orange" | "verified" | "error" | "neutral" }
> = {
  submitted: { label: "Soumis", variant: "orange" },
  accepted: { label: "Accepté", variant: "verified" },
  declined: { label: "Décliné", variant: "error" },
  expired: { label: "Expiré", variant: "neutral" },
  withdrawn: { label: "Retiré", variant: "neutral" },
};

export function SupplierQuotationsPage() {
  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "quotations"],
    queryFn: () => apiFetch<SupplierQuotationItem[]>("/api/supplier/quotations"),
  });

  return (
    <SupplierLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
            Historique des devis
          </h1>
          <p className="mt-1 text-sm text-muted">
            Suivez les offres envoyées aux acheteurs et leur statut.
          </p>
        </div>

        {isLoading && <Skeleton className="h-56 w-full" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}
        {!isLoading && data.length === 0 && (
          <EmptyState
            title="Aucun devis soumis"
            description="Répondez à une demande de devis dans « Demandes reçues » pour voir vos offres ici."
          />
        )}

        {data.length > 0 && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/[0.06] bg-tint text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Réf. Devis</th>
                    <th className="px-4 py-3 font-semibold">Demande (RFQ)</th>
                    <th className="px-4 py-3 font-semibold">Ville</th>
                    <th className="px-4 py-3 font-semibold">Délai</th>
                    <th className="px-4 py-3 font-semibold">Total TTC</th>
                    <th className="px-4 py-3 font-semibold">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {data.map((q) => {
                    const meta = STATUS_BADGE[q.status];
                    return (
                      <tr key={q.id} className="bg-white hover:bg-tint/50 transition-colors">
                        <td className="px-4 py-3 font-mono font-semibold tabular-nums text-[#0C0600]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{q.reference}</span>
                            {(q.revision_count ?? 0) > 0 && (
                              <Badge variant="neutral">v{(q.revision_count ?? 0) + 1}</Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/supplier/requests/${q.rfq_id}`}
                            className="font-medium text-ink hover:text-[#EB7215]"
                          >
                            {q.rfq_reference} — {q.rfq_title}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-muted">{q.delivery_city}</td>
                        <td className="px-4 py-3 text-muted">
                          {q.delivery_lead_days ? `${q.delivery_lead_days} j` : "—"}
                        </td>
                        <td className="px-4 py-3 font-bold tabular-nums text-[#0C0600]">
                          {q.total_ttc} {q.currency}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={meta.variant}>{meta.label}</Badge>
                            {q.status === "submitted" && q.buyer_negotiation_note && (
                              <Link to={`/supplier/requests/${q.rfq_id}`}>
                                <Badge variant="orange">Négociation</Badge>
                              </Link>
                            )}
                          </div>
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
    </SupplierLayout>
  );
}
