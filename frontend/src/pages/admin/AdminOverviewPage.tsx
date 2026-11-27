import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch } from "@/lib/api";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";

interface AdminOverview {
  users_count: number;
  suppliers_count: number;
  verified_suppliers_count: number;
  pending_verification_count: number;
  active_products_count: number;
  rfqs_count: number;
  quotations_count: number;
  recent_audit_logs: {
    id: string;
    actor_email: string | null;
    action: string;
    entity_type: string;
    entity_id: string;
    created_at: string;
  }[];
}

export function AdminOverviewPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => apiFetch<AdminOverview>("/api/admin/overview"),
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-navy">
            Administration BatiMatch AI
          </h1>
          <p className="mt-1 text-xs text-navy/70">
            Supervision de la plateforme, vérifications fournisseurs et modération.
          </p>
        </div>

        {isLoading && <Skeleton className="h-44 w-full" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}

        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Utilisateurs", value: data.users_count },
                {
                  label: "Fournisseurs (vérifiés)",
                  value: `${data.suppliers_count} (${data.verified_suppliers_count})`,
                },
                { label: "Produits actifs", value: data.active_products_count },
                {
                  label: "RFQs / Devis",
                  value: `${data.rfqs_count} / ${data.quotations_count}`,
                },
              ].map((kpi) => (
                <Card key={kpi.label}>
                  <CardContent className="p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-navy/60">
                      {kpi.label}
                    </div>
                    <div className="mt-1 font-heading text-xl font-bold tabular-nums text-navy">
                      {kpi.value}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {data.pending_verification_count > 0 && (
              <Card className="border-orange/40 bg-orange/5">
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-navy">
                    <ShieldAlert className="h-5 w-5 text-orange" />
                    <span>
                      {data.pending_verification_count} fournisseur(s) en attente de vérification
                    </span>
                  </div>
                  <Link to="/admin/verification">
                    <Button size="sm" variant="primary">
                      Ouvrir la file
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <h2 className="font-heading text-sm font-bold text-navy">
                  Activité d&apos;audit récente
                </h2>
                <Link to="/admin/audit-logs" className="text-xs font-semibold text-orange">
                  Tout voir
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-concrete text-xs">
                {data.recent_audit_logs.length === 0 ? (
                  <p className="py-3 text-navy/65">Aucune action enregistrée.</p>
                ) : (
                  data.recent_audit_logs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">{log.action}</Badge>
                        <span className="text-navy/80">
                          {log.entity_type} ({log.entity_id.slice(0, 8)}…)
                        </span>
                      </div>
                      <span className="text-navy/60">{log.actor_email ?? "système"}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
