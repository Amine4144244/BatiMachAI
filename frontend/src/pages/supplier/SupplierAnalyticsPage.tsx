import { useQuery } from "@tanstack/react-query";
import SpotlightCard from "@/components/SpotlightCard";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";

interface AnalyticsData {
  total_invitations: number;
  responded_invitations: number;
  response_rate_pct: number;
  avg_response_hours: number | null;
  submitted_quotations: number;
  accepted_quotations: number;
  conversion_rate_pct: number;
  accepted_volume_mad: string;
}

export function SupplierAnalyticsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "analytics"],
    queryFn: () => apiFetch<AnalyticsData>("/api/supplier/analytics"),
  });

  return (
    <SupplierLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
            Analytique fournisseur
          </h1>
          <p className="mt-1 text-sm text-muted">
            Indicateurs calculés exclusivement à partir des demandes et devis vérifiés en base.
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: "Demandes reçues", value: String(data.total_invitations) },
              { label: "Taux de réponse", value: `${data.response_rate_pct}%` },
              {
                label: "Temps moyen de réponse",
                value:
                  data.avg_response_hours !== null ? `${data.avg_response_hours} h` : "—",
              },
              { label: "Devis soumis", value: String(data.submitted_quotations) },
              {
                label: "Devis acceptés (taux)",
                value: `${data.accepted_quotations} (${data.conversion_rate_pct}%)`,
              },
              {
                label: "Volume des devis acceptés",
                value: `${data.accepted_volume_mad} MAD`,
              },
            ].map((m) => (
              <SpotlightCard
                key={m.label}
                theme="light"
                spotlightColor="#EB7215"
                intensity={0.11}
                borderGlow={0.7}
                className="rounded-2xl p-5 ring-1 ring-black/[0.08]"
              >
                <div className="text-xs font-medium text-muted">{m.label}</div>
                <div className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                  {m.value}
                </div>
              </SpotlightCard>
            ))}
          </div>
        )}
      </div>
    </SupplierLayout>
  );
}
