import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCheck,
  Inbox,
  Package,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import CountUp from "@/components/CountUp";
import SpotlightCard from "@/components/SpotlightCard";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { CardGridSkeleton, ErrorState } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";

interface OverviewData {
  supplier_name: string;
  supplier_slug: string;
  verification_status: string;
  profile_completion_pct: number;
  incoming_rfqs_count: number;
  pending_responses_count: number;
  submitted_quotations_count: number;
  accepted_quotations_count: number;
  products_count: number;
  unconfirmed_price_products_count: number;
  recent_requests: {
    invitation_id: string;
    rfq_id: string;
    rfq_reference: string;
    rfq_title: string;
    items_summary: string;
    delivery_city: string;
    invitation_status: string;
  }[];
  recent_quotations: {
    id: string;
    reference: string;
    rfq_reference: string;
    total_ttc: string;
    currency: string;
    status: string;
  }[];
}

export function SupplierDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "overview"],
    queryFn: () => apiFetch<OverviewData>("/api/supplier/overview"),
  });

  return (
    <SupplierLayout>
      <div className="space-y-6">
        {isLoading && <CardGridSkeleton count={4} />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Impossible de charger le tableau de bord."}
            onRetry={() => void refetch()}
          />
        )}

        {data && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
                    {data.supplier_name}
                  </h1>
                  {data.verification_status === "verified" ? (
                    <Badge variant="verified">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Vérifié
                    </Badge>
                  ) : (
                    <Badge variant="pending">Statut : {data.verification_status}</Badge>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted">
                  Suivez vos demandes entrantes, votre catalogue et vos devis soumis.
                </p>
              </div>
              <Link to={`/suppliers/${data.supplier_slug}`}>
                <Button variant="outline" size="sm">
                  Voir ma fiche publique
                </Button>
              </Link>
            </div>

            {/* KPI SpotlightCards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Demandes reçues",
                  value: data.incoming_rfqs_count,
                  icon: Inbox,
                },
                {
                  label: "En attente de réponse",
                  value: data.pending_responses_count,
                  icon: AlertTriangle,
                },
                {
                  label: "Devis soumis",
                  value: data.submitted_quotations_count,
                  icon: FileCheck,
                },
                {
                  label: "Devis acceptés",
                  value: data.accepted_quotations_count,
                  icon: CheckCircle2,
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <SpotlightCard
                    key={kpi.label}
                    theme="light"
                    spotlightColor="#EB7215"
                    intensity={0.11}
                    borderGlow={0.7}
                    className="rounded-2xl p-5 ring-1 ring-black/[0.08]"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-medium text-muted">{kpi.label}</div>
                        <div className="mt-1 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                          <CountUp to={kpi.value} duration={0.9} />
                        </div>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF1E8] text-[#EB7215] ring-1 ring-[#F6BE93]">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>
                  </SpotlightCard>
                );
              })}
            </div>

            {/* Profile Completion & Product Alerts */}
            <div className="grid gap-5 md:grid-cols-2">
              <Card>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-[#0C0600]">Complétion du profil</span>
                    <span className="font-bold tabular-nums text-[#EB7215]">
                      {data.profile_completion_pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/[0.06] overflow-hidden">
                    <div
                      className="h-full bg-[#F97316] transition-all"
                      style={{ width: `${data.profile_completion_pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>Ajoutez vos documents (RC/ICE) et zones de livraison.</span>
                    <Link
                      to="/supplier/profile"
                      className="font-semibold text-[#EB7215] hover:underline"
                    >
                      Compléter
                    </Link>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#0C0600]">
                      <Package className="h-4 w-4 text-[#EB7215]" />
                      Catalogue actif : {data.products_count} produit(s)
                    </div>
                    <p className="text-xs text-muted">
                      {data.unconfirmed_price_products_count > 0
                        ? `${data.unconfirmed_price_products_count} produit(s) affiché(s) en « Prix sur demande ».`
                        : "Tous vos produits actifs ont un tarif catalogue confirmé."}
                    </p>
                  </div>
                  <Link to="/supplier/products">
                    <Button variant="outline" size="sm">
                      Gérer
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            </div>

            {/* Recent RFQs & Recent Quotations */}
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <h2 className="font-heading text-base font-bold text-[#0C0600]">
                    Dernières demandes de devis
                  </h2>
                  <Link to="/supplier/requests" className="text-xs font-semibold text-[#EB7215]">
                    Tout voir
                  </Link>
                </CardHeader>
                <CardContent className="divide-y divide-black/[0.06] text-xs">
                  {data.recent_requests.length === 0 ? (
                    <p className="py-4 text-muted">Aucune demande reçue pour le moment.</p>
                  ) : (
                    data.recent_requests.map((req) => (
                      <Link
                        key={req.invitation_id}
                        to={`/supplier/requests/${req.rfq_id}`}
                        className="group flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-ink truncate group-hover:text-[#EB7215] transition-colors">
                            <span className="font-mono text-[#EB7215]">{req.rfq_reference}</span> —{" "}
                            {req.rfq_title}
                          </div>
                          <div className="text-muted truncate">
                            {req.delivery_city} • {req.items_summary}
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:text-[#EB7215] transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <h2 className="font-heading text-base font-bold text-[#0C0600]">
                    Derniers devis soumis
                  </h2>
                  <Link to="/supplier/quotations" className="text-xs font-semibold text-[#EB7215]">
                    Historique
                  </Link>
                </CardHeader>
                <CardContent className="divide-y divide-black/[0.06] text-xs">
                  {data.recent_quotations.length === 0 ? (
                    <p className="py-4 text-muted">Aucun devis soumis pour le moment.</p>
                  ) : (
                    data.recent_quotations.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div>
                          <div className="font-mono font-semibold text-[#0C0600]">{q.reference}</div>
                          <div className="text-muted">Pour {q.rfq_reference}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold tabular-nums text-[#0C0600]">
                            {q.total_ttc} {q.currency}
                          </div>
                          <Badge variant={q.status === "accepted" ? "verified" : "neutral"}>
                            {q.status}
                          </Badge>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </SupplierLayout>
  );
}
