import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, FileText, Lock, MapPin, MessageSquare } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/StateBlocks";

export interface BuyerRFQSummary {
  id: string;
  reference: string;
  title: string;
  delivery_city: string;
  delivery_required: boolean;
  deadline_date: string | null;
  status: "draft" | "sent" | "partially_quoted" | "quoted" | "accepted" | "closed" | "cancelled";
  items_summary: string;
  invited_count: number;
  quotes_count: number;
  created_at: string;
}

export const RFQ_STATUS_META: Record<
  BuyerRFQSummary["status"],
  { label: string; variant: "neutral" | "orange" | "pending" | "verified" | "error" }
> = {
  draft: { label: "Brouillon", variant: "neutral" },
  sent: { label: "Envoyé", variant: "orange" },
  partially_quoted: { label: "Devis partiels", variant: "pending" },
  quoted: { label: "Devis reçus", variant: "verified" },
  accepted: { label: "Offre acceptée", variant: "verified" },
  closed: { label: "Clôturé", variant: "neutral" },
  cancelled: { label: "Annulé", variant: "error" },
};

export function BuyerRfqsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>("");

  const queryPath = statusFilter
    ? `/api/buyer/rfqs?status=${encodeURIComponent(statusFilter)}`
    : "/api/buyer/rfqs";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["buyer", "rfqs", statusFilter],
    queryFn: () => apiFetch<BuyerRFQSummary[]>(queryPath),
    enabled: Boolean(user),
  });

  return (
    <PublicLayout>
      <section className="relative border-b border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-dashed-grid-fade" />
        <div className="relative mx-auto max-w-[1163px] px-4 py-10 lg:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <Badge variant="orange">Espace Achats</Badge>
            <h1 className="mt-2 font-heading text-[clamp(1.75rem,3vw,2.4rem)] font-extrabold leading-[1.08] tracking-[-0.025em] text-[#0C0600]">
              Mes demandes de devis (RFQs)
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              Suivez vos demandes envoyées et comparez les offres reçues des fournisseurs.
            </p>
          </div>
          <Link to="/app/chat">
            <Button variant="primary" size="md">
              <MessageSquare className="h-4 w-4" />
              Nouvelle recherche IA
            </Button>
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-[1163px] px-4 py-8 lg:px-6 space-y-6">

        {!authLoading && !user && (
          <Card>
            <CardContent className="p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-offwhite text-navy">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="font-heading text-lg font-bold text-navy">
                Connexion requise
              </h2>
              <p className="mx-auto max-w-md text-sm text-navy/75">
                Connectez-vous pour consulter vos demandes de devis et les réponses des
                fournisseurs.
              </p>
              <Link to="/login?redirect=/app/rfqs">
                <Button variant="primary">Se connecter</Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {user && (
          <>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "", label: "Toutes" },
                { id: "sent", label: "Envoyées" },
                { id: "partially_quoted", label: "Devis partiels" },
                { id: "quoted", label: "Devis reçus" },
                { id: "accepted", label: "Acceptées" },
                { id: "cancelled", label: "Annulées" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    statusFilter === f.id
                      ? "bg-[#0C0600] text-white"
                      : "bg-tint text-muted ring-1 ring-black/[0.08] hover:text-ink"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {isLoading && <CardGridSkeleton count={3} />}
            {isError && (
              <ErrorState
                message={error instanceof Error ? error.message : "Impossible de charger vos RFQs."}
                onRetry={() => void refetch()}
              />
            )}

            {data && data.length === 0 && (
              <EmptyState
                title="Aucune demande de devis"
                description="Démarrez une recherche dans l'assistant IA pour sélectionner des fournisseurs et envoyer votre premier RFQ."
                action={
                  <Link to="/app/chat">
                    <Button variant="primary">Ouvrir l&apos;assistant IA</Button>
                  </Link>
                }
              />
            )}

            {data && data.length > 0 && (
              <div className="space-y-3">
                {data.map((rfq) => {
                  const meta = RFQ_STATUS_META[rfq.status];
                  return (
                    <Link key={rfq.id} to={`/app/rfqs/${rfq.id}`} className="block">
                      <Card className="transition-colors hover:ring-[#EB7215]/70">
                        <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-orange tabular-nums">
                                <FileText className="h-3.5 w-3.5" />
                                {rfq.reference}
                              </span>
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                            </div>
                            <h2 className="font-heading text-base font-bold text-navy">
                              {rfq.title}
                            </h2>
                            <p className="text-xs text-navy/75">{rfq.items_summary}</p>
                            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-navy/65">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-orange" />
                                {rfq.delivery_city}
                              </span>
                              {rfq.deadline_date && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5" />
                                  Échéance : {rfq.deadline_date}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-5 shrink-0">
                            <div className="text-right text-xs">
                              <div className="font-bold text-navy tabular-nums">
                                {rfq.quotes_count} / {rfq.invited_count}
                              </div>
                              <div className="text-navy/60">devis reçus</div>
                            </div>
                            <Button variant="outline" size="sm">
                              Comparer
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
}
