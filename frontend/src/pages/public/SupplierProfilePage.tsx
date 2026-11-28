import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Clock,
  CreditCard,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import BorderGlow from "@/components/BorderGlow";
import CountUp from "@/components/CountUp";
import CursorGrid from "@/components/CursorGrid";
import Magnet from "@/components/Magnet";
import RubberSegment from "@/components/RubberSegment";
import SpotlightCard from "@/components/SpotlightCard";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import {
  apiFetch,
  type ProductSummaryPublic,
  type SupplierDetailPublic,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";

type ProfileTab = "overview" | "products" | "zones";

interface AskResponse {
  answer: string;
  matched_products: ProductSummaryPublic[];
  grounded_only: boolean;
}

export function SupplierProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tab, setTab] = useState<ProfileTab>("overview");
  const [question, setQuestion] = useState("");

  const { data: supplier, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["public", "supplier", slug],
    queryFn: () => apiFetch<SupplierDetailPublic>(`/api/public/suppliers/${slug}`),
    enabled: Boolean(slug),
  });

  const askMutation = useMutation({
    mutationFn: (q: string) =>
      apiFetch<AskResponse>(`/api/public/suppliers/${slug}/ask`, {
        method: "POST",
        body: JSON.stringify({ question: q }),
      }),
  });

  const handleRequestQuote = async () => {
    if (!supplier) return;
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/suppliers/${supplier.slug}`)}`);
      return;
    }
    const res = await apiFetch<{ conversation_id: string }>("/api/public/conversations", {
      method: "POST",
      body: JSON.stringify({
        initial_message: `Je souhaite préparer une demande de devis auprès de ${supplier.name} (${supplier.city}).`,
      }),
    });
    navigate(`/app/chat/${res.conversation_id}`);
  };

  const handleAsk = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    askMutation.mutate(question.trim());
  };

  const initials = supplier
    ? supplier.name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
    : "";

  return (
    <PublicLayout>
      {/* Interactive CursorGrid Profile Header */}
      <section className="relative overflow-hidden border-b border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-0">
          <CursorGrid
            cellSize={38}
            color="#EB7215"
            gridColor="rgba(12, 6, 0, 0.05)"
            gridStyle="lines"
            maxOpacity={0.18}
            fillOpacity={0.07}
            lightMode
            clickPulse={false}
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-dashed-grid-fade opacity-70" />

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 pt-6 pb-8 lg:px-6">
          <Link
            to="/suppliers"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour à l&apos;annuaire
          </Link>

          {isLoading && <Skeleton className="mt-6 h-56 w-full" />}
          {isError && (
            <div className="mt-6">
              <ErrorState
                message={error instanceof Error ? error.message : "Impossible de charger ce profil."}
                onRetry={() => void refetch()}
              />
            </div>
          )}

          {supplier && (
            <div className="mt-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white p-1.5 ring-1 ring-black/[0.08] shadow-xs">
                {supplier.logo_url ? (
                  <img
                    src={supplier.logo_url}
                    alt={supplier.name}
                    className="h-full w-full rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-xl bg-[#0C0600] font-heading text-lg font-bold text-white">
                    {initials}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <h1 className="font-heading text-[clamp(1.8rem,4vw,2.8rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#0C0600]">
                  {supplier.name}
                </h1>
                {supplier.is_verified ? (
                  <Badge variant="verified">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Vérifié
                  </Badge>
                ) : (
                  <Badge variant="pending">Vérification en cours</Badge>
                )}
              </div>

              {/* Tagline flanked by horizontal orange rules */}
              <div className="mx-auto mt-3 flex max-w-xl items-center justify-center gap-3 text-xs font-medium text-muted">
                <span className="h-[1px] flex-1 bg-[#EB7215]/40" />
                <span>
                  {supplier.city}, {supplier.region}
                </span>
                <span className="h-[1px] flex-1 bg-[#EB7215]/40" />
              </div>

              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <Magnet padding={24} magnetStrength={5} maxOffset={3}>
                  <Button variant="primary" size="lg" onClick={() => void handleRequestQuote()}>
                    <MessageSquare className="h-4 w-4" />
                    Demander un devis
                  </Button>
                </Magnet>
                {supplier.phone && (
                  <a href={`tel:${supplier.phone}`}>
                    <Button variant="outline" size="lg">
                      <Phone className="h-4 w-4 text-[#EB7215]" />
                      {supplier.phone}
                    </Button>
                  </a>
                )}
              </div>

              {/* 4-column KPI Spotlight strip */}
              <div className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4 text-left">
                <SpotlightCard
                  theme="light"
                  spotlightColor="#EB7215"
                  intensity={0.1}
                  borderGlow={0.6}
                  className="relative overflow-hidden rounded-2xl p-4 ring-1 ring-black/[0.08]"
                >
                  <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
                    <Package className="h-3.5 w-3.5 text-[#EB7215]" />
                    Produits actifs
                  </div>
                  <div className="mt-1 font-heading text-lg font-bold tabular-nums text-ink">
                    <CountUp to={supplier.products.length} duration={0.9} />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EB7215]/70" />
                </SpotlightCard>

                <SpotlightCard
                  theme="light"
                  spotlightColor="#EB7215"
                  intensity={0.1}
                  borderGlow={0.6}
                  className="relative overflow-hidden rounded-2xl p-4 ring-1 ring-black/[0.08]"
                >
                  <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
                    <Truck className="h-3.5 w-3.5 text-[#EB7215]" />
                    Zones livrées
                  </div>
                  <div className="mt-1 font-heading text-lg font-bold tabular-nums text-ink">
                    <CountUp to={supplier.delivery_zones.length} duration={0.9} />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EB7215]/70" />
                </SpotlightCard>

                <SpotlightCard
                  theme="light"
                  spotlightColor="#EB7215"
                  intensity={0.1}
                  borderGlow={0.6}
                  className="relative overflow-hidden rounded-2xl p-4 ring-1 ring-black/[0.08]"
                >
                  <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#EB7215]" />
                    Statut
                  </div>
                  <div className="mt-1 font-heading text-lg font-bold text-ink">
                    {supplier.is_verified ? "Vérifié" : "En attente"}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EB7215]/70" />
                </SpotlightCard>

                <SpotlightCard
                  theme="light"
                  spotlightColor="#EB7215"
                  intensity={0.1}
                  borderGlow={0.6}
                  className="relative overflow-hidden rounded-2xl p-4 ring-1 ring-black/[0.08]"
                >
                  <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
                    <MapPin className="h-3.5 w-3.5 text-[#EB7215]" />
                    Profil
                  </div>
                  <div className="mt-1 font-heading text-lg font-bold capitalize text-ink">
                    {supplier.supplier_type}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EB7215]/70" />
                </SpotlightCard>
              </div>
            </div>
          )}
        </div>
      </section>

      {supplier && (
        <div className="mx-auto max-w-[1220px] px-4 py-8 lg:px-6">
          <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
            <div className="space-y-5">
              <div>
                <RubberSegment
                  items={[
                    { value: "overview", label: "Aperçu" },
                    { value: "products", label: `Produits (${supplier.products.length})` },
                    { value: "zones", label: `Zones (${supplier.delivery_zones.length})` },
                  ]}
                  value={tab}
                  onChange={(val) => setTab(val as ProfileTab)}
                  trackColor="#F1F5F9"
                  thumbColor="#FFFFFF"
                  textColor="#64748B"
                  activeTextColor="#0C0600"
                  size="md"
                  radius={12}
                  inset={3}
                  equalSlots={false}
                  className="ring-1 ring-black/[0.06]"
                  aria-label="Sections du profil fournisseur"
                />
              </div>

              {tab === "overview" && (
                <Card>
                  <CardContent className="p-6 space-y-5">
                    <div>
                      <h2 className="font-heading text-base font-semibold text-ink">
                        Présentation
                      </h2>
                      <p className="mt-2 text-[14px] leading-relaxed text-muted">
                        {supplier.description ??
                          "Aucune description détaillée renseignée pour ce fournisseur."}
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 border-t border-black/[0.06] pt-5 text-[13px]">
                      {supplier.address && (
                        <div className="flex items-start gap-2.5">
                          <MapPin className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-semibold text-ink">Adresse</div>
                            <div className="text-muted">{supplier.address}</div>
                          </div>
                        </div>
                      )}
                      {supplier.email && (
                        <div className="flex items-start gap-2.5">
                          <Mail className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-semibold text-ink">E-mail</div>
                            <div className="text-muted">{supplier.email}</div>
                          </div>
                        </div>
                      )}
                      {supplier.business_hours && (
                        <div className="flex items-start gap-2.5">
                          <Clock className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-semibold text-ink">Horaires</div>
                            <div className="text-muted">{supplier.business_hours}</div>
                          </div>
                        </div>
                      )}
                      {supplier.payment_terms && (
                        <div className="flex items-start gap-2.5">
                          <CreditCard className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-semibold text-ink">Conditions de paiement</div>
                            <div className="text-muted">{supplier.payment_terms}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {tab === "products" &&
                (supplier.products.length === 0 ? (
                  <EmptyState
                    title="Catalogue vide"
                    description="Ce fournisseur n'a pas encore publié de produits actifs."
                  />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {supplier.products.map((prod) => (
                      <SpotlightCard
                        key={prod.id}
                        theme="light"
                        spotlightColor="#EB7215"
                        intensity={0.1}
                        borderGlow={0.7}
                        className="rounded-2xl p-0 ring-1 ring-black/[0.08]"
                      >
                        <CardHeader className="pb-2">
                          {prod.image_url && (
                            <div className="mb-3 h-36 w-full overflow-hidden rounded-xl bg-tint ring-1 ring-black/[0.06]">
                              <img
                                src={prod.image_url}
                                alt={prod.name}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="orange">{prod.category_name}</Badge>
                            <span className="text-xs font-semibold tabular-nums text-[#0C0600]">
                              {prod.price_confirmed && prod.unit_price
                                ? `${prod.unit_price} ${prod.currency} / ${prod.unit}`
                                : "Prix sur demande"}
                            </span>
                          </div>
                          <h3 className="pt-1 font-heading text-[15px] font-semibold text-ink">
                            {prod.name}
                          </h3>
                        </CardHeader>
                        <CardContent className="text-xs text-muted space-y-2">
                          <div>
                            Commande min. :{" "}
                            <strong className="tabular-nums text-ink">
                              {prod.min_order_qty} {prod.unit}
                            </strong>
                          </div>
                          {Object.keys(prod.specifications || {}).length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {Object.entries(prod.specifications)
                                .slice(0, 3)
                                .map(([k, v]) => (
                                  <span
                                    key={k}
                                    className="rounded-lg bg-tint px-2 py-0.5 ring-1 ring-black/[0.06]"
                                  >
                                    {k} : {String(v)}
                                  </span>
                                ))}
                            </div>
                          )}
                        </CardContent>
                      </SpotlightCard>
                    ))}
                  </div>
                ))}

              {tab === "zones" && (
                <Card>
                  <CardContent className="p-5">
                    {supplier.delivery_zones.length === 0 ? (
                      <p className="text-sm text-muted">
                        Aucune zone de livraison renseignée.
                      </p>
                    ) : (
                      <div className="divide-y divide-black/[0.06]">
                        {supplier.delivery_zones.map((zone) => (
                          <div
                            key={zone.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                          >
                            <div>
                              <div className="text-sm font-semibold text-ink">{zone.city}</div>
                              <div className="text-xs text-muted">{zone.region}</div>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                              {zone.estimated_delay_days && (
                                <Badge variant="orange">
                                  Délai : {zone.estimated_delay_days} j
                                </Badge>
                              )}
                              {zone.min_order_note && (
                                <span className="text-muted">{zone.min_order_note}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            <aside>
              <div className="sticky top-24">
                <BorderGlow
                  backgroundColor="#FFFFFF"
                  borderRadius={16}
                  glowColor="26 92 52"
                  colors={["#F2A162", "#EB7215", "#F97316"]}
                  glowRadius={22}
                  glowIntensity={0.55}
                  fillOpacity={0.18}
                >
                  <CardHeader>
                    <div className="flex items-center gap-2 text-[13px] font-bold text-[#A7510F]">
                      <Sparkles className="h-4 w-4 text-[#EB7215]" />
                      Assistant fournisseur
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Réponses basées uniquement sur le profil et le catalogue vérifiés de{" "}
                      {supplier.name}.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        const q = "Est-ce que ce fournisseur propose du ciment CPJ 45 ?";
                        setQuestion(q);
                        askMutation.mutate(q);
                      }}
                      className="w-full rounded-lg bg-tint px-3 py-2 text-left text-xs text-ink ring-1 ring-black/[0.06] transition-colors hover:bg-[#FDF1E8] hover:text-[#A7510F] hover:ring-[#F6BE93] cursor-pointer"
                    >
                      Ex. « Propose-t-il du ciment CPJ 45 ? »
                    </button>

                    <form onSubmit={handleAsk} className="flex gap-2">
                      <Input
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Votre question..."
                      />
                      <Button
                        type="submit"
                        size="md"
                        disabled={askMutation.isPending}
                        aria-label="Envoyer"
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                    </form>

                    {askMutation.data && (
                      <div className="rounded-xl bg-tint p-3 text-xs leading-relaxed text-ink ring-1 ring-black/[0.06] whitespace-pre-line">
                        {askMutation.data.answer}
                      </div>
                    )}
                    {askMutation.isError && (
                      <p className="text-xs text-error">
                        Impossible de traiter votre question pour le moment.
                      </p>
                    )}
                  </CardContent>
                </BorderGlow>
              </div>
            </aside>
          </div>
        </div>
      )}
    </PublicLayout>
  );
}
