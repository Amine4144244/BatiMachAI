import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, FileText, Lock, MapPin, MessageSquare } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { EditorialPillLink } from "@/components/shared/EditorialPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ScrollProgressBar } from "@/components/ui/MotionPrimitives";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";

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
      <ScrollProgressBar />

      <section className="border-b border-[rgba(12,6,0,0.08)] bg-white">
        <div className="ed-wrap py-12 sm:py-16 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#EB7215]">
              Espace Achats
            </p>
            <h1 className="ed-h-l mt-2.5 text-[#0C0600]">Mes demandes de devis.</h1>
            <p className="mt-3 max-w-[50ch] text-[15px] text-[#64748B]">
              Suivez vos demandes envoyées et comparez les offres reçues des fournisseurs vérifiés.
            </p>
          </div>
          <EditorialPillLink
            to="/app/chat"
            variant="brand"
            compact
            label="Nouvelle recherche IA"
            trailingIcon={<MessageSquare className="h-4 w-4" />}
          />
        </div>
      </section>

      <div className="ed-wrap py-10 sm:py-14 space-y-7">
        {!authLoading && !user && (
          <div className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
            <div className="rounded-[18px] bg-white p-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F8F9FA] text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.08)]">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-[22px] font-normal tracking-[-0.02em] text-[#0C0600]">
                Connexion requise
              </h2>
              <p className="mx-auto max-w-md text-[14px] text-[#64748B]">
                Connectez-vous pour consulter vos demandes de devis et les réponses des
                fournisseurs.
              </p>
              <div className="pt-1">
                <EditorialPillLink to="/login?redirect=/app/rfqs" variant="brand" compact label="Se connecter" />
              </div>
            </div>
          </div>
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
                  className={`rounded-full px-4 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                    statusFilter === f.id
                      ? "bg-[#0C0600] text-white"
                      : "bg-[#F8F9FA] text-[#64748B] ring-1 ring-[rgba(12,6,0,0.08)] hover:text-[#0C0600]"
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
              <div className="space-y-4">
                {data.map((rfq) => {
                  const meta = RFQ_STATUS_META[rfq.status];
                  return (
                    <Link key={rfq.id} to={`/app/rfqs/${rfq.id}`} className="block group">
                      <article className="rounded-[22px] bg-[#F8F9FA] p-2.5 ring-1 ring-[rgba(12,6,0,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(12,6,0,0.08),0_0_0_1px_rgba(235,114,21,0.35)]">
                        <div className="rounded-[16px] bg-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-medium text-[#EB7215] tabular-nums">
                                <FileText className="h-3.5 w-3.5" />
                                {rfq.reference}
                              </span>
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                            </div>

                            <h2 className="text-[19px] font-medium tracking-[-0.02em] text-[#0C0600] transition-colors group-hover:text-[#EB7215]">
                              {rfq.title}
                            </h2>

                            <p className="text-[13px] text-[#64748B]">{rfq.items_summary}</p>

                            <div className="flex flex-wrap items-center gap-4 pt-1 text-[12px] text-[#64748B]">
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-[#EB7215]" />
                                {rfq.delivery_city}
                              </span>
                              {rfq.deadline_date && (
                                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                                  <Calendar className="h-3.5 w-3.5" />
                                  Échéance : {rfq.deadline_date}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-5 shrink-0 border-t md:border-t-0 border-[rgba(12,6,0,0.06)] pt-3 md:pt-0 justify-between md:justify-end">
                            <div className="text-left md:text-right">
                              <div className="font-mono text-[18px] font-normal tabular-nums text-[#0C0600]">
                                {rfq.quotes_count} / {rfq.invited_count}
                              </div>
                              <div className="text-[11px] text-[#64748B]">devis reçus</div>
                            </div>
                            <span className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0C0600] px-4 text-[13px] font-medium text-white transition-colors group-hover:bg-[#F97316]">
                              Comparer
                              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                            </span>
                          </div>
                        </div>
                      </article>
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
