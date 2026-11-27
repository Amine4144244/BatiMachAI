import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";

interface AdminRFQ {
  id: string;
  reference: string;
  title: string;
  buyer_name: string;
  delivery_city: string;
  status: string;
  invited_count: number;
  quotes_count: number;
}

interface AuditLogItem {
  id: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export function AdminRfqsPage() {
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "rfqs"],
    queryFn: () => apiFetch<AdminRFQ[]>("/api/admin/rfqs"),
  });

  return (
    <AdminLayout>
      <div className="space-y-5">
        <h1 className="font-heading text-2xl font-bold text-navy">Suivi des RFQs</h1>
        {isLoading && <Skeleton className="h-56 w-full" />}
        {isError && (
          <ErrorState message="Erreur de chargement." onRetry={() => void refetch()} />
        )}
        {!isLoading && data.length === 0 && (
          <EmptyState
            title="Aucune demande de devis"
            description="Les RFQs créés par les acheteurs apparaîtront ici."
          />
        )}
        {data.length > 0 && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-concrete bg-offwhite text-navy/75">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Réf.</th>
                    <th className="px-4 py-3 font-semibold">Demande</th>
                    <th className="px-4 py-3 font-semibold">Acheteur</th>
                    <th className="px-4 py-3 font-semibold">Ville</th>
                    <th className="px-4 py-3 font-semibold">Devis / Invités</th>
                    <th className="px-4 py-3 font-semibold">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-concrete">
                  {data.map((r) => (
                    <tr key={r.id} className="bg-white">
                      <td className="px-4 py-3 font-semibold tabular-nums text-orange">
                        {r.reference}
                      </td>
                      <td className="px-4 py-3 font-medium text-navy">{r.title}</td>
                      <td className="px-4 py-3 text-navy/75">{r.buyer_name}</td>
                      <td className="px-4 py-3 text-navy/75">{r.delivery_city}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {r.quotes_count} / {r.invited_count}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral">{r.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}

export function AdminAuditLogsPage() {
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "audit-logs"],
    queryFn: () => apiFetch<AuditLogItem[]>("/api/admin/audit-logs"),
  });

  return (
    <AdminLayout>
      <div className="space-y-5">
        <h1 className="font-heading text-2xl font-bold text-navy">Journaux d&apos;audit</h1>
        {isLoading && <Skeleton className="h-56 w-full" />}
        {isError && (
          <ErrorState message="Erreur de chargement." onRetry={() => void refetch()} />
        )}
        {!isLoading && data.length === 0 && (
          <EmptyState
            title="Journal vide"
            description="Les actions d'administration sont enregistrées ici automatiquement."
          />
        )}
        {data.length > 0 && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-concrete bg-offwhite text-navy/75">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Acteur</th>
                    <th className="px-4 py-3 font-semibold">Entité</th>
                    <th className="px-4 py-3 font-semibold">Détails</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-concrete">
                  {data.map((log) => (
                    <tr key={log.id} className="bg-white">
                      <td className="px-4 py-3">
                        <Badge variant="neutral">{log.action}</Badge>
                      </td>
                      <td className="px-4 py-3 text-navy/80">{log.actor_email ?? "système"}</td>
                      <td className="px-4 py-3 text-navy/75">
                        {log.entity_type} ({log.entity_id.slice(0, 8)})
                      </td>
                      <td className="px-4 py-3 text-navy/65 font-mono text-[11px]">
                        {JSON.stringify(log.details)}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-navy/65">
                        {new Date(log.created_at).toLocaleString("fr-FR")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
