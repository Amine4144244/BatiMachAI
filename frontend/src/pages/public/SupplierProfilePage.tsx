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
import CountUp from "@/components/CountUp";
import RubberSegment from "@/components/RubberSegment";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { EditorialPillButton } from "@/components/shared/EditorialPrimitives";
import { SupplierProfileMiniMap } from "@/components/shared/SupplierProfileMiniMap";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import {
  apiFetch,
  startSupplierQuoteConversation,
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
  const [requestingQuote, setRequestingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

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
    if (!user.email_verified) {
      navigate("/app/chat");
      return;
    }
    setQuoteError(null);
    setRequestingQuote(true);
    try {
      const conversationId = await startSupplierQuoteConversation(
        supplier.name,
        supplier.city,
        "Je souhaite préparer une demande de devis auprès de",
      );
      navigate(`/app/chat/${conversationId}`);
    } catch (err) {
      setQuoteError(
        err instanceof Error ? err.message : "Impossible de démarrer la demande de devis.",
      );
    } finally {
      setRequestingQuote(false);
    }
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
      <section className="border-b border-[rgba(12,6,0,0.08)] bg-white">
        <div className="ed-wrap pt-8 pb-12 sm:pb-14">
          <Link
            to="/suppliers"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#64748B] hover:text-[#0C0600]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour à l&apos;annuaire
          </Link>

          {isLoading && <Skeleton className="mt-6 h-56 w-full rounded-[24px]" />}
          {isError && (
            <div className="mt-6">
              <ErrorState
                message={error instanceof Error ? error.message : "Impossible de charger ce profil."}
                onRetry={() => void refetch()}
              />
            </div>
          )}

          {supplier && (
            <div className="mt-8">
              {/* HERO: supplier identity sits beside the building itself. */}
              <div className={`grid overflow-hidden rounded-[24px] bg-[#0C0600] ${supplier.building_image_url ? "lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]" : ""}`}>
                <div className="flex min-h-[370px] flex-col justify-between gap-10 p-7 text-white sm:p-10 lg:p-12">
                  <div className="flex flex-wrap items-start justify-between gap-5">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[16px] bg-white p-1.5">
                    {supplier.logo_url ? (
                      <img
                        src={supplier.logo_url}
                        alt={supplier.name}
                        className="h-full w-full rounded-[11px] object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center rounded-[11px] bg-[#EB7215] text-lg font-medium text-white">
                        {initials}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                      {supplier.is_verified ? (
                        <Badge variant="verified">
                          <ShieldCheck className="h-3 w-3" />
                          Vérifié RC/ICE
                        </Badge>
                      ) : (
                        <Badge variant="pending">Vérification en cours</Badge>
                      )}
                  </div>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#F6BE93]">Fournisseur · {supplier.city}, {supplier.region}</p>
                    <h1 className="mt-4 max-w-[12ch] text-[clamp(3rem,6vw,5.5rem)] font-medium leading-[0.95] tracking-[-0.065em] break-words">{supplier.name}</h1>
                    <p className="mt-5 text-sm text-white/65 capitalize">{supplier.supplier_type}</p>
                    <div className="mt-8 flex flex-wrap items-center gap-2.5">
                    <EditorialPillButton
                      variant="brand"
                      disabled={requestingQuote}
                      label={requestingQuote ? "Ouverture..." : "Demander un devis"}
                      trailingIcon={<MessageSquare className="h-4 w-4" />}
                      onClick={() => void handleRequestQuote()}
                    />
                    {supplier.phone && (
                      <a
                        href={`tel:${supplier.phone}`}
                        className="inline-flex h-[48px] sm:h-[52px] items-center gap-2 rounded-full px-6 text-[14px] font-medium text-white ring-1 ring-white/35 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        <Phone className="h-4 w-4 text-[#F6BE93]" />
                        {supplier.phone}
                      </a>
                    )}
                  </div>
                  {supplier.building_map && <a href="#supplier-location" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#F6BE93] underline-offset-4 hover:underline">
                    <MapPin className="h-4 w-4" aria-hidden="true" />Voir l&apos;emplacement 3D
                  </a>}
                  {quoteError && (
                    <p className="mt-3 text-xs font-medium text-white" role="alert">{quoteError}</p>
                  )}
                </div>
              </div>
              {supplier.building_image_url && <figure className="relative min-h-[300px] overflow-hidden bg-[#F8F9FA] lg:min-h-[470px]">
                <img src={supplier.building_image_url} alt={`Image de présentation de ${supplier.name}`} className="absolute inset-0 h-full w-full object-cover" />
                <figcaption className="absolute bottom-4 left-4 rounded-full bg-[#0C0600]/85 px-4 py-2 text-xs text-white backdrop-blur-sm">Image fournie par le fournisseur</figcaption>
              </figure>}
              </div>

              {(supplier.building_map || supplier.is_verified) && <div id="supplier-location" className="mt-6 grid scroll-mt-28 gap-5 rounded-[24px] bg-[#F8F9FA] p-4 ring-1 ring-[rgba(12,6,0,0.08)] lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:p-6">
                <div className="flex flex-col justify-between p-3 sm:p-5">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#A7510F]">Localisation</p>
                    <h2 className="mt-3 text-[clamp(1.7rem,3vw,2.7rem)] font-medium leading-tight tracking-[-0.04em] text-[#0C0600]">Voir le lieu, avant la visite.</h2>
                    <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#64748B]">{supplier.building_map ? "Explorez la position publiée et la représentation 3D approximative du bâtiment." : "Aucun emplacement 3D publié pour ce profil."}</p>
                  </div>
                  <div className="mt-6 flex items-center gap-2 text-xs text-[#64748B]"><MapPin className="h-4 w-4 text-[#EB7215]" />{supplier.city}, {supplier.region}</div>
                </div>
                {supplier.building_map ? (
                  <div>
                    <SupplierProfileMiniMap location={supplier.building_map} name={supplier.name} />
                  </div>
                ) : <div className="flex min-h-[320px] items-center justify-center rounded-[18px] bg-white text-sm text-[#64748B]" role="status">Emplacement non publié</div>}
              </div>}

              {/* 4-column flat hairline KPI strip */}
              <div className="mt-10 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                <div className="rounded-[14px] bg-[#F8F9FA] p-4 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                    <Package className="h-3.5 w-3.5 text-[#EB7215]" />
                    Produits actifs
                  </div>
                  <div className="mt-2 font-mono text-2xl font-normal tabular-nums text-[#0C0600]">
                    <CountUp to={supplier.products.length} duration={0.8} />
                  </div>
                </div>

                <div className="rounded-[14px] bg-[#F8F9FA] p-4 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                    <Truck className="h-3.5 w-3.5 text-[#EB7215]" />
                    Zones livrées
                  </div>
                  <div className="mt-2 font-mono text-2xl font-normal tabular-nums text-[#0C0600]">
                    <CountUp to={supplier.delivery_zones.length} duration={0.8} />
                  </div>
                </div>

                <div className="rounded-[14px] bg-[#F8F9FA] p-4 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#EB7215]" />
                    Statut
                  </div>
                  <div className="mt-2 text-lg font-medium text-[#0C0600]">
                    {supplier.is_verified ? "Vérifié" : "En attente"}
                  </div>
                </div>

                <div className="rounded-[14px] bg-[#F8F9FA] p-4 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                    <MapPin className="h-3.5 w-3.5 text-[#EB7215]" />
                    Profil
                  </div>
                  <div className="mt-2 text-lg font-medium capitalize text-[#0C0600]">
                    {supplier.supplier_type}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {supplier && (
        <div className="ed-wrap py-10 sm:py-14">
          <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
            <div className="space-y-6">
              <div>
                <RubberSegment
                  items={[
                    { value: "overview", label: "Aperçu" },
                    { value: "products", label: `Produits (${supplier.products.length})` },
                    { value: "zones", label: `Zones (${supplier.delivery_zones.length})` },
                  ]}
                  value={tab}
                  onChange={(val) => setTab(val as ProfileTab)}
                  trackColor="#F8F9FA"
                  thumbColor="#FFFFFF"
                  textColor="#64748B"
                  activeTextColor="#0C0600"
                  size="md"
                  radius={999}
                  inset={3}
                  equalSlots={false}
                  className="ring-1 ring-[rgba(12,6,0,0.08)]"
                  aria-label="Sections du profil fournisseur"
                />
              </div>

              {tab === "overview" && (
                <div className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <div className="rounded-[18px] bg-white p-6 sm:p-8 space-y-6">
                    <div>
                      <h2 className="text-[20px] font-medium tracking-[-0.02em] text-[#0C0600]">
                        Présentation
                      </h2>
                      <p className="mt-2.5 text-[15px] leading-relaxed text-[#64748B]">
                        {supplier.description ??
                          "Aucune description détaillée renseignée pour ce fournisseur."}
                      </p>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2 border-t border-[rgba(12,6,0,0.08)] pt-6 text-[13px]">
                      {supplier.address && (
                        <div className="flex items-start gap-2.5">
                          <MapPin className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-medium text-[#0C0600]">Adresse</div>
                            <div className="text-[#64748B]">{supplier.address}</div>
                          </div>
                        </div>
                      )}
                      {supplier.email && (
                        <div className="flex items-start gap-2.5">
                          <Mail className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-medium text-[#0C0600]">E-mail</div>
                            <div className="text-[#64748B]">{supplier.email}</div>
                          </div>
                        </div>
                      )}
                      {supplier.business_hours && (
                        <div className="flex items-start gap-2.5">
                          <Clock className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-medium text-[#0C0600]">Horaires</div>
                            <div className="text-[#64748B]">{supplier.business_hours}</div>
                          </div>
                        </div>
                      )}
                      {supplier.payment_terms && (
                        <div className="flex items-start gap-2.5">
                          <CreditCard className="mt-0.5 h-4 w-4 text-[#EB7215] shrink-0" />
                          <div>
                            <div className="font-medium text-[#0C0600]">Conditions de paiement</div>
                            <div className="text-[#64748B]">{supplier.payment_terms}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === "products" &&
                (supplier.products.length === 0 ? (
                  <EmptyState
                    title="Catalogue vide"
                    description="Ce fournisseur n'a pas encore publié de produits actifs."
                  />
                ) : (
                  <div className="grid gap-5 sm:grid-cols-2">
                    {supplier.products.map((prod) => (
                      <div
                        key={prod.id}
                        className="rounded-[22px] bg-[#F8F9FA] p-2.5 ring-1 ring-[rgba(12,6,0,0.08)]"
                      >
                        <div className="rounded-[16px] bg-white p-5 space-y-3 h-full flex flex-col justify-between">
                          <div>
                            {prod.image_url && (
                              <div className="mb-3.5 h-36 w-full overflow-hidden rounded-[12px] bg-[#F8F9FA] ring-1 ring-[rgba(12,6,0,0.06)]">
                                <img
                                  src={prod.image_url}
                                  alt={prod.name}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant="orange">{prod.category_name}</Badge>
                              <span className="font-mono text-xs font-medium tabular-nums text-[#0C0600]">
                                {prod.price_confirmed && prod.unit_price
                                  ? `${prod.unit_price} ${prod.currency} / ${prod.unit}`
                                  : "Prix sur demande"}
                              </span>
                            </div>
                            <h3 className="mt-2.5 text-[16px] font-medium text-[#0C0600]">
                              {prod.name}
                            </h3>
                          </div>

                          <div className="text-xs text-[#64748B] space-y-2 pt-2 border-t border-[rgba(12,6,0,0.06)]">
                            <div>
                              Commande min. :{" "}
                              <span className="font-mono font-medium tabular-nums text-[#0C0600]">
                                {prod.min_order_qty} {prod.unit}
                              </span>
                            </div>
                            {Object.keys(prod.specifications || {}).length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {Object.entries(prod.specifications)
                                  .slice(0, 3)
                                  .map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="rounded-full bg-[#F8F9FA] px-2.5 py-0.5 ring-1 ring-[rgba(12,6,0,0.07)]"
                                    >
                                      {k} : {String(v)}
                                    </span>
                                  ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}

              {tab === "zones" && (
                <div className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <div className="rounded-[18px] bg-white p-6">
                    {supplier.delivery_zones.length === 0 ? (
                      <p className="text-sm text-[#64748B]">
                        Aucune zone de livraison renseignée.
                      </p>
                    ) : (
                      <div className="divide-y divide-[rgba(12,6,0,0.08)]">
                        {supplier.delivery_zones.map((zone) => (
                          <div
                            key={zone.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3.5 first:pt-0 last:pb-0"
                          >
                            <div>
                              <div className="text-[15px] font-medium text-[#0C0600]">
                                {zone.city}
                              </div>
                              <div className="text-xs text-[#64748B]">{zone.region}</div>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                              {zone.estimated_delay_days && (
                                <Badge variant="orange">
                                  Délai : {zone.estimated_delay_days} j
                                </Badge>
                              )}
                              {zone.min_order_note && (
                                <span className="text-[#64748B]">{zone.min_order_note}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <aside>
              <div className="sticky top-24 rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
                <div className="rounded-[18px] bg-white p-5 space-y-4">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#A7510F]">
                      <Sparkles className="h-4 w-4 text-[#EB7215]" />
                      Assistant fournisseur
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                      Réponses basées uniquement sur le profil et le catalogue vérifiés de{" "}
                      {supplier.name}.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const q = "Est-ce que ce fournisseur propose du ciment CPJ 45 ?";
                      setQuestion(q);
                      askMutation.mutate(q);
                    }}
                    className="w-full rounded-[12px] bg-[#F8F9FA] px-3.5 py-2.5 text-left text-xs text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.08)] transition-colors hover:bg-[#FDF1E8] hover:text-[#A7510F] hover:ring-[#F6BE93] cursor-pointer"
                  >
                    Ex. &laquo; Propose-t-il du ciment CPJ 45 ? &raquo;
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
                    <div className="rounded-[12px] bg-[#F8F9FA] p-3.5 text-xs leading-relaxed text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.08)] whitespace-pre-line">
                      {askMutation.data.answer}
                    </div>
                  )}
                  {askMutation.isError && (
                    <p className="text-xs text-error">
                      Impossible de traiter votre question pour le moment.
                    </p>
                  )}
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}
    </PublicLayout>
  );
}
