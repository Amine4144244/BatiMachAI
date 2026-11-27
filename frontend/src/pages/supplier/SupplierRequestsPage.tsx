import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, MapPin } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "@/lib/api";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/StateBlocks";

interface SupplierInvitation {
  invitation_id: string;
  rfq_id: string;
  rfq_reference: string;
  rfq_title: string;
  items_summary: string;
  delivery_city: string;
  deadline_date: string | null;
  invitation_status: "pending" | "viewed" | "quoted" | "declined" | "expired";
  rfq_status: string;
  created_at: string;
}

const INV_META: Record<
  SupplierInvitation["invitation_status"],
  { label: string; variant: "orange" | "pending" | "verified" | "error" | "neutral" }
> = {
  pending: { label: "Nouveau", variant: "orange" },
  viewed: { label: "Consulté", variant: "pending" },
  quoted: { label: "Devis envoyé", variant: "verified" },
  declined: { label: "Décliné", variant: "error" },
  expired: { label: "Expiré", variant: "neutral" },
};

export function SupplierRequestsPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const path = statusFilter
    ? `/api/supplier/requests?status=${encodeURIComponent(statusFilter)}`
    : "/api/supplier/requests";

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "requests", statusFilter],
    queryFn: () => apiFetch<SupplierInvitation[]>(path),
  });

  return (
    <SupplierLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-navy">Demandes de devis reçues</h1>
          <p className="mt-1 text-sm text-navy/70">
            Consultez les demandes des acheteurs et préparez vos offres chiffrées.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "", label: "Toutes" },
            { id: "pending", label: "Nouvelles" },
            { id: "viewed", label: "Consultées" },
            { id: "quoted", label: "Devis envoyés" },
            { id: "declined", label: "Déclinées" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                statusFilter === f.id
                  ? "bg-navy text-white"
                  : "border border-concrete bg-white text-navy/80"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {isLoading && <CardGridSkeleton count={3} />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}
        {!isLoading && data.length === 0 && (
          <EmptyState
            title="Aucune demande de devis"
            description="Les nouvelles demandes correspondant à votre catalogue apparaîtront ici."
          />
        )}

        {data.length > 0 && (
          <div className="space-y-3">
            {data.map((inv) => {
              const meta = INV_META[inv.invitation_status];
              return (
                <Link key={inv.invitation_id} to={`/supplier/requests/${inv.rfq_id}`} className="block">
                  <Card className="transition-colors hover:border-orange/70">
                    <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-orange tabular-nums">
                            {inv.rfq_reference}
                          </span>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </div>
                        <h2 className="font-heading text-base font-bold text-navy">
                          {inv.rfq_title}
                        </h2>
                        <p className="text-xs text-navy/75">{inv.items_summary}</p>
                        <div className="flex flex-wrap gap-4 pt-1 text-xs text-navy/65">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-orange" />
                            {inv.delivery_city}
                          </span>
                          {inv.deadline_date && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              Échéance : {inv.deadline_date}
                            </span>
                          )}
                        </div>
                      </div>
                      <Button variant="outline" size="sm">
                        {inv.invitation_status === "quoted" ? "Voir le devis" : "Répondre"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </SupplierLayout>
  );
}
