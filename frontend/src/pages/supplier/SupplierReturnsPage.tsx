import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Mail,
  Phone,
  RotateCcw,
  Settings,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { CommercialTermsSummary } from "@/components/shared/CommercialTermsSummary";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Select, Textarea } from "@/components/ui/Input";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";
import {
  hasCommercialTerms,
  RETURN_REASON_LABELS,
  RETURN_STATUS_META,
  type ReturnRequestItem,
  type ReturnRequestStatus,
} from "@/types/commercial";

const STATUS_FILTERS: { value: ReturnRequestStatus | "all"; label: string }[] = [
  { value: "all", label: "Tous" },
  { value: "reported", label: "Signalés" },
  { value: "under_review", label: "En examen" },
  { value: "accepted", label: "Acceptés" },
  { value: "rejected", label: "Refusés" },
  { value: "resolved", label: "Résolus" },
];

type UpdatableStatus = "under_review" | "accepted" | "rejected" | "resolved";

const DECISION_OPTIONS: { value: UpdatableStatus; label: string }[] = [
  { value: "under_review", label: "En cours d'examen" },
  { value: "accepted", label: "Accepter le retour / échange" },
  { value: "rejected", label: "Refuser (hors conditions)" },
  { value: "resolved", label: "Clôturer comme résolu" },
];

function ReturnCard({
  item,
  onUpdated,
}: {
  item: ReturnRequestItem;
  onUpdated: (updated: ReturnRequestItem) => void;
}) {
  const [nextStatus, setNextStatus] = useState<UpdatableStatus>(
    item.status === "reported" ? "under_review" : item.status,
  );
  const [responseText, setResponseText] = useState(item.supplier_response ?? "");
  const [savedNotice, setSavedNotice] = useState(false);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiFetch<ReturnRequestItem>(`/api/supplier/returns/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          supplier_response: responseText.trim() || null,
        }),
      }),
    onSuccess: (updated) => {
      onUpdated(updated);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    },
  });

  const statusMeta = RETURN_STATUS_META[item.status] ?? {
    label: item.status,
    variant: "neutral" as const,
  };

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-black/[0.06]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#EB7215] tabular-nums">
                {item.reference}
              </span>
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              <span className="text-xs text-muted">
                Devis <strong className="font-mono text-ink">{item.quotation_reference}</strong> ·{" "}
                {item.rfq_reference}
              </span>
            </div>
            <h2 className="font-heading text-base font-bold text-ink">
              {item.product_name}
              {item.quantity_affected && (
                <span className="ml-2 font-mono text-xs font-medium text-muted tabular-nums">
                  ({item.quantity_affected} {item.unit ?? ""})
                </span>
              )}
            </h2>
            <p className="text-xs text-muted">
              Motif :{" "}
              <strong className="text-ink">
                {RETURN_REASON_LABELS[item.reason] ?? item.reason}
              </strong>{" "}
              · Signalé le {new Date(item.created_at).toLocaleDateString("fr-FR")}
            </p>
          </div>

          <div className="rounded-xl bg-tint px-3 py-2 text-xs space-y-1 ring-1 ring-black/[0.06]">
            <div className="font-semibold text-ink">{item.buyer_name}</div>
            <div className="flex flex-wrap items-center gap-3 text-muted">
              {item.buyer_phone && (
                <a
                  href={`tel:${item.buyer_phone}`}
                  className="inline-flex items-center gap-1 hover:text-[#EB7215]"
                >
                  <Phone className="h-3 w-3" />
                  {item.buyer_phone}
                </a>
              )}
              {item.buyer_email && (
                <a
                  href={`mailto:${item.buyer_email}`}
                  className="inline-flex items-center gap-1 hover:text-[#EB7215]"
                >
                  <Mail className="h-3 w-3" />
                  {item.buyer_email}
                </a>
              )}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        <div className="rounded-xl bg-tint/70 p-3.5 text-sm text-ink leading-relaxed ring-1 ring-black/[0.05]">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
            Explication de l&apos;acheteur
          </div>
          <p className="whitespace-pre-wrap">{item.description}</p>
        </div>

        {hasCommercialTerms(item.commercial_terms_snapshot) && (
          <details className="rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 text-xs">
            <summary className="cursor-pointer font-semibold text-ink">
              Conditions commerciales en vigueur sur ce devis ({item.quotation_reference})
            </summary>
            <div className="mt-3 pt-3 border-t border-black/[0.06]">
              <CommercialTermsSummary terms={item.commercial_terms_snapshot} compact />
            </div>
          </details>
        )}

        <div className="grid gap-3 md:grid-cols-[240px_1fr] items-start pt-1">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Décision / statut</label>
            <Select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as UpdatableStatus)}
            >
              {DECISION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1">
              Réponse envoyée à l&apos;acheteur
            </label>
            <Textarea
              rows={2}
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              placeholder="Ex. : Remplacement programmé demain matin ou rappel des conditions de reprise…"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 font-medium text-success">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Statut enregistré et acheteur notifié.
              </span>
            )}
            {updateMutation.isError && (
              <span role="alert" className="font-medium text-error">
                {updateMutation.error instanceof Error
                  ? updateMutation.error.message
                  : "Impossible de mettre à jour la demande."}
              </span>
            )}
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={updateMutation.isPending}
            onClick={() => updateMutation.mutate()}
          >
            {updateMutation.isPending ? "Enregistrement..." : "Mettre à jour"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function SupplierReturnsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<ReturnRequestStatus | "all">("all");

  const { data: returns = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "returns"],
    queryFn: () => apiFetch<ReturnRequestItem[]>("/api/supplier/returns"),
  });

  const filtered =
    statusFilter === "all" ? returns : returns.filter((r) => r.status === statusFilter);

  const openCount = returns.filter(
    (r) => r.status === "reported" || r.status === "under_review",
  ).length;
  const acceptedCount = returns.filter((r) => r.status === "accepted").length;
  const resolvedCount = returns.filter((r) => r.status === "resolved").length;

  const handleUpdated = (updated: ReturnRequestItem) => {
    queryClient.setQueryData<ReturnRequestItem[]>(["supplier", "returns"], (prev) =>
      prev ? prev.map((r) => (r.id === updated.id ? updated : r)) : [updated],
    );
  };

  return (
    <SupplierLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl font-bold text-ink flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-[#EB7215]" aria-hidden="true" />
              Retours &amp; réclamations
            </h1>
            <p className="text-sm text-muted">
              Suivez les signalements de non-conformité ou de retour liés à vos devis acceptés et
              répondez avec une trace écrite claire.
            </p>
          </div>
          <Link to="/supplier/profile">
            <Button variant="outline" size="sm">
              <Settings className="h-3.5 w-3.5" />
              Modifier mes conditions commerciales
            </Button>
          </Link>
        </div>

        {/* Summary KPIs */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted">À traiter</div>
              <div className="mt-1 font-heading text-2xl font-bold tabular-nums text-[#EB7215]">
                {openCount}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted">Retours acceptés</div>
              <div className="mt-1 font-heading text-2xl font-bold tabular-nums text-success">
                {acceptedCount}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted">Dossiers résolus</div>
              <div className="mt-1 font-heading text-2xl font-bold tabular-nums text-ink">
                {resolvedCount}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Status filters */}
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#0C0600] text-white"
                    : "bg-white text-muted ring-1 ring-black/[0.08] hover:text-ink"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {isLoading && (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        )}

        {isError && (
          <ErrorState
            message={
              error instanceof Error
                ? error.message
                : "Impossible de charger les demandes de retour."
            }
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && filtered.length === 0 && (
          <EmptyState
            title={
              statusFilter === "all"
                ? "Aucun signalement de retour"
                : "Aucun dossier dans ce statut"
            }
            description="Les signalements envoyés par vos acheteurs après acceptation d'un devis apparaîtront ici."
          />
        )}

        {!isLoading && !isError && filtered.length > 0 && (
          <div className="space-y-4">
            {filtered.map((item) => (
              <ReturnCard key={item.id} item={item} onUpdated={handleUpdated} />
            ))}
          </div>
        )}
      </div>
    </SupplierLayout>
  );
}
