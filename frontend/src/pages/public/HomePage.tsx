import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  Layers,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Beams from "@/components/Beams";
import BlurText from "@/components/BlurText";
import ClickSpark from "@/components/ClickSpark";
import CountUp from "@/components/CountUp";
import CursorGrid from "@/components/CursorGrid";
import GlareHover from "@/components/GlareHover";
import LightRays from "@/components/LightRays";
import LogoLoop, { type LogoItem } from "@/components/LogoLoop";
import Magnet from "@/components/Magnet";
import Noise from "@/components/Noise";
import RotatingText from "@/components/RotatingText";
import RubberSegment from "@/components/RubberSegment";
import ShinyText from "@/components/ShinyText";
import SpotlightCard from "@/components/SpotlightCard";
import TiltedCard from "@/components/TiltedCard";
import Topography from "@/components/Topography";
import { AuthModal } from "@/components/auth/AuthModal";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { SupplierCard } from "@/components/shared/SupplierCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import {
  MOTION_EASE,
  ScrollProgressBar,
  ScrollReveal,
  StaggerGrid,
  StaggerItem,
} from "@/components/ui/MotionPrimitives";
import { CardGridSkeleton, Skeleton } from "@/components/ui/StateBlocks";
import {
  apiFetch,
  type CategoryPublic,
  type PaginatedSuppliersResponse,
  type PublicMetaResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";

const QUICK_PROMPTS = [
  "500 sacs de ciment CPJ 45 à Casablanca",
  "Fer à béton HA Ø12 (3 tonnes) à Rabat",
  "Sable lavé 0/4 et gravier à Marrakech",
];

const HERO_TRADES = [
  "ciment CPJ 45",
  "fer à béton HA",
  "granulats & sable",
  "briques & agglos",
];

const B2B_TABS = [
  {
    id: "catalogue",
    label: "Catalogue structuré",
    title: "Présentez vos matériaux et tarifs confirmés (ou sur demande)",
    description:
      "Chaque fiche produit affiche vos unités, quantités minimales et disponibilités réelles sans surcharger vos équipes commerciales.",
  },
  {
    id: "leads",
    label: "Demandes qualifiées",
    title: "Recevez des RFQ complets adaptés à vos zones de livraison",
    description:
      "Fini les appels incomplets : l'assistant collecte matériau, tonnage, spécification et ville avant de vous solliciter.",
  },
  {
    id: "quotes",
    label: "Devis déterministes",
    title: "Répondez en quelques clics avec calcul automatique HT / TVA / TTC",
    description:
      "Émettez vos offres chiffrées depuis votre tableau de bord et suivez les acceptations en temps réel.",
  },
];

export function HomePage() {
  const [searchMode, setSearchMode] = useState<"ai" | "filters">("ai");
  const [prompt, setPrompt] = useState("");
  const [filterQuery, setFilterQuery] = useState("");
  const [filterCity, setFilterCity] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeB2bTab, setActiveB2bTab] = useState("catalogue");

  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: categories, isLoading: catsLoading } = useQuery({
    queryKey: ["public", "categories"],
    queryFn: () => apiFetch<CategoryPublic[]>("/api/public/categories"),
  });

  const { data: meta } = useQuery({
    queryKey: ["public", "meta"],
    queryFn: () => apiFetch<PublicMetaResponse>("/api/public/meta"),
  });

  const { data: featuredSuppliers, isLoading: supLoading } = useQuery({
    queryKey: ["public", "suppliers", "featured"],
    queryFn: () =>
      apiFetch<PaginatedSuppliersResponse>(
        "/api/public/suppliers?verified_only=true&page_size=3",
      ),
  });

  const categoryLoopItems: LogoItem[] = useMemo(() => {
    if (!categories || categories.length === 0) return [];
    return categories.map((cat) => ({
      title: cat.name_fr,
      ariaLabel: `Explorer ${cat.name_fr}`,
      node: (
        <Link
          to={`/materials?category=${cat.slug}`}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-medium text-ink ring-1 ring-black/[0.08] shadow-2xs transition-colors hover:bg-[#FDF1E8] hover:text-[#A7510F] hover:ring-[#F6BE93]"
        >
          <Layers className="h-3.5 w-3.5 text-[#EB7215]" />
          <span>{cat.name_fr}</span>
        </Link>
      ),
    }));
  }, [categories]);

  const launchConversation = async (text: string) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await apiFetch<{ conversation_id: string }>("/api/public/conversations", {
        method: "POST",
        body: JSON.stringify({ initial_message: text }),
      });
      navigate(`/app/chat/${res.conversation_id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Impossible de démarrer la recherche.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (searchMode === "filters") {
      const params = new URLSearchParams();
      if (filterQuery.trim()) params.set("q", filterQuery.trim());
      if (filterCity) params.set("city", filterCity);
      navigate(`/suppliers?${params.toString()}`);
      return;
    }

    const text = prompt.trim();
    if (text.length < 2) {
      setSubmitError("Décrivez brièvement les matériaux ou la ville de votre chantier.");
      return;
    }
    if (!user) {
      setSubmitError(null);
      setAuthModalOpen(true);
      return;
    }
    await launchConversation(text);
  };

  const canSubmit =
    searchMode === "ai"
      ? prompt.trim().length >= 2
      : Boolean(filterQuery.trim() || filterCity);

  const selectedTab = B2B_TABS.find((t) => t.id === activeB2bTab) ?? B2B_TABS[0];

  return (
    <PublicLayout>
      <ScrollProgressBar />

      {/* Split Editorial Architectural Hero with CursorGrid + LightRays + TiltedCard Visual */}
      <section className="relative overflow-hidden border-b border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-0">
          <CursorGrid
            cellSize={42}
            color="#EB7215"
            gridColor="rgba(12, 6, 0, 0.055)"
            gridStyle="dashed"
            maxOpacity={0.22}
            fillOpacity={0.07}
            gridOpacity={0.65}
            edgeFade={0.4}
            lightMode
            clickPulse={false}
          />
        </div>
        <div className="pointer-events-none absolute inset-0 opacity-60">
          <LightRays
            raysOrigin="top-right"
            raysColor="#F97316"
            raysSpeed={0.6}
            lightSpread={0.75}
            rayLength={1.4}
            glow={0.45}
            haze={0.25}
            intensity={0.45}
            opacity={0.26}
            lightMode
            followMouse
            mouseInfluence={0.25}
          />
        </div>

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 pt-10 pb-14 sm:pt-14 sm:pb-18 lg:px-6">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            {/* Left Column: Headline + Preserved Multi-Mode Chat Search Box */}
            <div className="lg:col-span-7 text-left">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-medium text-ink ring-1 ring-black/[0.08] shadow-2xs backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F97316]" />
                <span>Approvisionnement BTP au Maroc</span>
                <span className="text-black/20">|</span>
                <RotatingText
                  texts={HERO_TRADES}
                  effect="slide"
                  rotationInterval={2600}
                  mainClassName="font-semibold text-[#EB7215]"
                />
              </div>

              <h1 className="max-w-2xl font-heading text-[clamp(30px,4.4vw,54px)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#0C0600]">
                <BlurText
                  as="span"
                  text="Trouvez les bons fournisseurs pour votre chantier."
                  animateBy="words"
                  effect="focus"
                  delay={40}
                  blur={5}
                  trigger="load"
                />
              </h1>

              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.12, ease: MOTION_EASE }}
                className="mt-4 max-w-[58ch] text-[15px] sm:text-base leading-relaxed text-muted"
              >
                Décrivez vos besoins en français ou en darija. BatiMatch AI identifie les
                fournisseurs vérifiés, vérifie leurs zones de livraison et structure vos demandes de
                devis.
              </motion.p>

              {/* Preserved Home Page Multi-Mode AI + Filter Search Bar */}
              <form onSubmit={(e) => void handleSubmit(e)} className="mt-7 max-w-2xl text-left">
                <div className="search-gradient-border rounded-xl p-[1.5px] shadow-[0_10px_34px_rgba(235,114,21,0.1)]">
                  <div className="rounded-[10.5px] bg-white p-3 sm:p-4">
                    {searchMode === "ai" ? (
                      <textarea
                        rows={3}
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Je construis une maison à Rabat et je cherche 500 sacs de ciment CPJ 45 et du fer à béton avec livraison..."
                        aria-label="Décrivez votre besoin en matériaux"
                        className="w-full resize-none border-0 bg-transparent text-base sm:text-[15px] text-[#0C0600] placeholder:text-muted/70 focus:outline-none"
                      />
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-[1fr_210px] py-1">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#EB7215]" />
                          <Input
                            value={filterQuery}
                            onChange={(e) => setFilterQuery(e.target.value)}
                            placeholder="Matériau ou nom de fournisseur..."
                            className="pl-9"
                          />
                        </div>
                        <div className="relative">
                          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#EB7215]" />
                          <Select
                            value={filterCity}
                            onChange={(e) => setFilterCity(e.target.value)}
                            className="pl-9"
                          >
                            <option value="">Toutes les villes</option>
                            {(meta?.cities ?? []).map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>
                    )}

                    {submitError && (
                      <p className="mt-1.5 text-xs font-medium text-error">{submitError}</p>
                    )}

                    {/* Bottom Toolbar inside search bar */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSearchMode("ai");
                            setSubmitError(null);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            searchMode === "ai"
                              ? "bg-[#FDF1E8] text-[#A7510F] ring-1 ring-[#F6BE93]"
                              : "text-muted hover:bg-tint hover:text-ink"
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#EB7215]" />
                          Assistant IA
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchMode("filters");
                            setSubmitError(null);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            searchMode === "filters"
                              ? "bg-[#FDF1E8] text-[#A7510F] ring-1 ring-[#F6BE93]"
                              : "text-muted hover:bg-tint hover:text-ink"
                          }`}
                        >
                          <Filter className="h-3.5 w-3.5 text-[#EB7215]" />
                          Filtres rapides
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="hidden sm:inline text-[11px] text-muted">
                          {searchMode === "ai"
                            ? "Compte gratuit requis pour l'assistant IA"
                            : "Recherche directe dans l'annuaire"}
                        </span>
                        <button
                          type="submit"
                          disabled={submitting || !canSubmit}
                          aria-label="Lancer la recherche"
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-all cursor-pointer ${
                            canSubmit
                              ? "bg-[#F97316] text-white hover:bg-[#EA6A0C]"
                              : "bg-tint text-muted cursor-not-allowed"
                          }`}
                        >
                          <span>{submitting ? "Création..." : "Rechercher"}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </form>

              {searchMode === "ai" && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setPrompt(q)}
                      className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[11px] text-muted ring-1 ring-black/[0.08] transition-colors hover:bg-[#FDF1E8] hover:text-[#A7510F] hover:ring-[#F6BE93] cursor-pointer"
                    >
                      Ex. « {q} »
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Interactive Architectural Showcase Image (TiltedCard) */}
            <div className="lg:col-span-5">
              <TiltedCard
                imageSrc="/images/hero-construction.jpg"
                altText="Chantier BTP moderne au Maroc — béton structural et acier"
                containerWidth="100%"
                containerHeight={420}
                imageWidth="100%"
                imageHeight="100%"
                radius={22}
                rotateAmplitude={7}
                scaleOnHover={1.015}
                glare={0.4}
                glareColor="#F97316"
                showTooltip={false}
                displayOverlayContent
                overlayDepth={24}
                overlayContent={
                  <div className="flex h-full flex-col justify-between p-4 sm:p-5 bg-gradient-to-t from-[#0C0600]/80 via-[#0C0600]/10 to-[#0C0600]/30 rounded-[22px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0C0600]/75 px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-white/15 backdrop-blur-md">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#F97316]" />
                        Fournisseurs vérifiés RC / ICE
                      </span>
                      <span className="rounded-full bg-white/90 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#0C0600]">
                        FR • DARIJA
                      </span>
                    </div>

                    <div className="rounded-2xl bg-[#0C0600]/82 p-4 text-white ring-1 ring-white/15 backdrop-blur-md">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#F2A162]">
                            Approvisionnement transparent
                          </div>
                          <div className="mt-1 font-heading text-sm font-bold leading-snug">
                            Devis structurés HT, transport, TVA &amp; TTC
                          </div>
                        </div>
                        <Link
                          to="/suppliers"
                          aria-label="Explorer l'annuaire"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F97316] text-white transition-transform hover:scale-105"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Real Category Corridor Marquee (React Bits LogoLoop) */}
      <section className="border-b border-black/[0.06] bg-tint/70 py-4">
        <div className="mx-auto max-w-[1220px] px-4 lg:px-6">
          {catsLoading ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-32 rounded-full" />
              ))}
            </div>
          ) : categoryLoopItems.length > 0 ? (
            <LogoLoop
              logos={categoryLoopItems}
              speed={40}
              direction="left"
              gap={14}
              pauseOnHover
              fadeOut
              fadeOutColor="#F8F9FA"
              fadeOutWidth={56}
              ariaLabel="Catégories de matériaux BTP"
            />
          ) : null}
        </div>
      </section>

      {/* Editorial Material Showcase Bento (Image + Live Categories) */}
      <section className="mx-auto max-w-[1220px] px-4 py-16 sm:py-20 lg:px-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-5 flex flex-col">
            <TiltedCard
              imageSrc="/images/mat-ciment.jpg"
              altText="Béton architectural et ciment de construction"
              containerWidth="100%"
              containerHeight="100%"
              imageWidth="100%"
              imageHeight="100%"
              radius={20}
              rotateAmplitude={6}
              glare={0.35}
              glareColor="#EB7215"
              showTooltip={false}
              displayOverlayContent
              className="min-h-[300px] flex-1"
              overlayContent={
                <div className="flex h-full flex-col justify-between p-5 bg-gradient-to-t from-[#0C0600]/80 via-transparent to-[#0C0600]/20 rounded-[20px]">
                  <span className="w-fit rounded-full bg-white/92 px-3 py-1 text-[11px] font-semibold text-[#0C0600] ring-1 ring-black/[0.08]">
                    Catalogue matériaux réel
                  </span>
                  <div className="text-white">
                    <h2 className="font-heading text-2xl font-extrabold tracking-[-0.02em]">
                      Gros œuvre, structure &amp; second œuvre
                    </h2>
                    <p className="mt-1.5 text-xs text-white/80">
                      Fiches techniques, quantités minimales et tarifs confirmés ou sur demande.
                    </p>
                    <Link
                      to="/materials"
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#F97316] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#EA6A0C]"
                    >
                      Parcourir les matériaux
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              }
            />
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            <ScrollReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h2 className="font-heading text-2xl font-bold tracking-[-0.02em] text-[#0C0600]">
                    Explorez par corps d&apos;état
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Accédez directement aux gammes actives publiées par nos partenaires.
                  </p>
                </div>
                <Link
                  to="/materials"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#EB7215] hover:underline whitespace-nowrap"
                >
                  Tout le catalogue
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid gap-4 sm:grid-cols-2 flex-1">
              {catsLoading
                ? Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-28 w-full rounded-2xl" />
                  ))
                : (categories ?? []).slice(0, 4).map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/materials?category=${cat.slug}`}
                      className="group block h-full"
                    >
                      <SpotlightCard
                        theme="light"
                        spotlightColor="#EB7215"
                        intensity={0.13}
                        borderGlow={0.75}
                        className="flex h-full flex-col justify-between rounded-2xl p-5 ring-1 ring-black/[0.08] transition-colors hover:ring-[#EB7215]/60"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF1E8] text-[#EB7215] ring-1 ring-[#F6BE93]">
                            <Layers className="h-4 w-4" />
                          </div>
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-muted">
                            {cat.product_count} réf.
                          </span>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-2">
                          <span className="font-heading text-[15px] font-bold text-[#0C0600] group-hover:text-[#EB7215] transition-colors">
                            {cat.name_fr}
                          </span>
                          <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-[#EB7215]" />
                        </div>
                      </SpotlightCard>
                    </Link>
                  ))}
            </div>
          </div>
        </div>
      </section>

      {/* Featured Verified Suppliers */}
      <section className="border-t border-black/[0.06] bg-tint/50">
        <div className="mx-auto max-w-[1220px] px-4 py-16 sm:py-20 lg:px-6">
          <ScrollReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <Badge variant="orange">Réseau vérifié</Badge>
                <h2 className="mt-2 font-heading text-2xl font-bold tracking-[-0.02em] text-[#0C0600] sm:text-3xl">
                  Fournisseurs actifs sur la plateforme
                </h2>
              </div>
              <Link
                to="/suppliers"
                className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#EB7215]"
              >
                Explorer tout l&apos;annuaire
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </ScrollReveal>

          <div className="mt-8">
            {supLoading ? (
              <CardGridSkeleton count={3} />
            ) : (
              <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 justify-items-center">
                {(featuredSuppliers?.items ?? []).map((sup) => (
                  <StaggerItem key={sup.id} className="flex w-full justify-center">
                    <SupplierCard supplier={sup} />
                  </StaggerItem>
                ))}
              </StaggerGrid>
            )}
          </div>
        </div>
      </section>

      {/* Two-Column Architectural Process Band with Topography Contour Backdrop */}
      <section className="relative overflow-hidden border-t border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-0 opacity-45">
          <Topography
            color="#EB7215"
            lineCount={22}
            lineWidth={1}
            speed={0.25}
            opacity={0.28}
            lightMode
            mouseInteraction
            hoverEffect="lift"
          />
        </div>

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 py-16 sm:py-20 lg:px-6">
          <div className="grid gap-10 lg:grid-cols-12 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <h2 className="font-heading text-2xl font-bold tracking-[-0.02em] text-[#0C0600] sm:text-3xl">
                De votre besoin chantier aux devis comparés
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                Un flux structuré en trois temps : extraction claire des quantités, vérification sur
                catalogues réels et comparaison ligne par ligne sans prix inventé.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <ClickSpark
                  sparkColor={["#F97316", "#F2A162", "#0C0600"]}
                  sparkCount={8}
                  sparkRadius={22}
                >
                  <Magnet padding={24} magnetStrength={5} maxOffset={3}>
                    <Link to="/how-it-works">
                      <Button variant="secondary" size="md">
                        Voir la méthode
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </Magnet>
                </ClickSpark>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              {[
                {
                  num: "01",
                  tag: "FR + Darija",
                  title: "Décrivez votre besoin chantier",
                  desc: "Indiquez matériaux, quantités, normes (CPJ 45, HA Ø12…) et votre ville de livraison en langage naturel.",
                },
                {
                  num: "02",
                  tag: "Catalogues réels",
                  title: "Sélectionnez vos fournisseurs vérifiés",
                  desc: "L'assistant interroge uniquement la base réelle, contrôle les zones livrées et affiche « Prix sur demande » si un tarif n'est pas confirmé.",
                },
                {
                  num: "03",
                  tag: "Calcul HT / TVA / TTC",
                  title: "Comparez et validez un devis déterministe",
                  desc: "Confirmez votre demande de devis (RFQ) puis comparez prix HT, transport, TVA, total TTC et délais dans un tableau clair.",
                },
              ].map((step) => (
                <SpotlightCard
                  key={step.num}
                  theme="light"
                  spotlightColor="#EB7215"
                  intensity={0.12}
                  borderGlow={0.75}
                  className="rounded-2xl p-6 ring-1 ring-black/[0.08]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-semibold text-[#EB7215]">
                          ÉTAPE {step.num}
                        </span>
                        <span className="rounded-full bg-[#FDF1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#A7510F] ring-1 ring-[#F6BE93]">
                          {step.tag}
                        </span>
                      </div>
                      <h3 className="font-heading text-lg font-bold text-[#0C0600]">
                        {step.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed text-muted">{step.desc}</p>
                    </div>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Dark Espresso B2B Conversion Band with React Bits Beams + Depot Photo */}
      <section
        data-dark-section="true"
        className="relative overflow-hidden dark-espresso-band text-white"
      >
        <div className="pointer-events-none absolute inset-0 opacity-45">
          <Beams
            color="#EB7215"
            backgroundColor="#0C0600"
            beamWidth={2.2}
            speed={0.55}
            glow={0.35}
            opacity={0.45}
            mouseInteraction
          />
        </div>
        <Noise opacity={0.04} fps={0} contrast={0.5} blendMode="overlay" zIndex={0} />

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 py-20 sm:py-24 lg:px-6 space-y-14">
          <div className="grid gap-10 lg:grid-cols-12 items-center">
            <ScrollReveal className="lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#F2A162] ring-1 ring-white/15 backdrop-blur-sm">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#F97316]" />
                Espace Fournisseurs BTP
              </span>
              <h2 className="mt-4 font-heading text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.1] tracking-[-0.02em]">
                Développez votre activité avec{" "}
                <ShinyText
                  text="BatiMatch AI"
                  color="#F97316"
                  shineColor="#FFFFFF"
                  speed={3.2}
                />
                .
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/70">
                Recevez des demandes de devis structurées par des acheteurs sérieux dans vos
                villes de livraison et répondez depuis un espace dédié.
              </p>

              {/* RubberSegment B2B Product Tabs */}
              <div className="mt-6">
                <RubberSegment
                  items={B2B_TABS.map((t) => ({ value: t.id, label: t.label }))}
                  value={activeB2bTab}
                  onChange={(val) => setActiveB2bTab(val)}
                  trackColor="rgba(255,255,255,0.08)"
                  thumbColor="#F97316"
                  textColor="rgba(255,255,255,0.78)"
                  activeTextColor="#FFFFFF"
                  size="sm"
                  radius={999}
                  inset={3}
                  equalSlots={false}
                  className="ring-1 ring-white/12 max-w-full overflow-x-auto"
                  aria-label="Fonctionnalités fournisseurs"
                />
              </div>

              <div className="mt-5 rounded-2xl bg-[#0C0600]/65 p-5 ring-1 ring-white/12 backdrop-blur-sm overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedTab.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: MOTION_EASE }}
                  >
                    <h3 className="font-heading text-base font-semibold text-white">
                      {selectedTab.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-white/70">
                      {selectedTab.description}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Magnet padding={24} magnetStrength={5} maxOffset={3}>
                  <Link to="/become-a-supplier">
                    <Button variant="primary" size="lg">
                      Devenir fournisseur
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </Magnet>
                <Link to="/login">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    className="inline-flex h-[41px] items-center rounded-lg bg-[#0C0600]/60 px-5 text-sm font-medium text-white/90 ring-1 ring-white/18 hover:bg-white/10 cursor-pointer backdrop-blur-sm"
                  >
                    Accès partenaire
                  </motion.button>
                </Link>
              </div>

              {/* Compact 4 KPI Row */}
              <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#0C0600]/60 p-3.5 ring-1 ring-white/10 backdrop-blur-sm">
                  <div className="font-heading text-xl font-extrabold tabular-nums text-[#F97316]">
                    <CountUp to={categories?.length || 8} duration={1.3} />
                  </div>
                  <div className="mt-1 text-[11px] text-white/70">Corps d&apos;état</div>
                </div>
                <div className="rounded-xl bg-[#0C0600]/60 p-3.5 ring-1 ring-white/10 backdrop-blur-sm">
                  <div className="font-heading text-xl font-extrabold tabular-nums text-[#F97316]">
                    <CountUp to={100} suffix="%" duration={1.3} />
                  </div>
                  <div className="mt-1 text-[11px] text-white/70">Devis déterministes</div>
                </div>
                <div className="rounded-xl bg-[#0C0600]/60 p-3.5 ring-1 ring-white/10 backdrop-blur-sm">
                  <div className="font-heading text-xl font-extrabold text-[#F97316]">FR + Darija</div>
                  <div className="mt-1 text-[11px] text-white/70">Compréhension IA</div>
                </div>
                <div className="rounded-xl bg-[#0C0600]/60 p-3.5 ring-1 ring-white/10 backdrop-blur-sm">
                  <div className="font-heading text-xl font-extrabold text-[#F97316]">RC / ICE</div>
                  <div className="mt-1 text-[11px] text-white/70">Vérification admin</div>
                </div>
              </div>
            </ScrollReveal>

            {/* Right Column: Moody Logistics Hub Visual (TiltedCard) */}
            <div className="lg:col-span-5">
              <TiltedCard
                imageSrc="/images/b2b-depot.jpg"
                altText="Entrepôt logistique BTP acier et ciment"
                containerWidth="100%"
                containerHeight={420}
                imageWidth="100%"
                imageHeight="100%"
                radius={22}
                rotateAmplitude={7}
                glare={0.45}
                glareColor="#F97316"
                showTooltip={false}
                displayOverlayContent
                overlayContent={
                  <div className="flex h-full flex-col justify-between p-5 bg-gradient-to-t from-[#0C0600]/85 via-transparent to-[#0C0600]/25 rounded-[22px]">
                    <span className="w-fit rounded-full bg-[#0C0600]/75 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F2A162] ring-1 ring-white/15 backdrop-blur-md">
                      Portail Fournisseur Pro
                    </span>
                    <div className="rounded-2xl bg-[#0C0600]/82 p-4 ring-1 ring-white/15 backdrop-blur-md">
                      <div className="text-xs font-semibold text-white">
                        Zones de livraison &amp; Devis chiffrés
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-white/70">
                        Gérez votre catalogue, déposez vos pièces RC/ICE et répondez aux RFQ de
                        votre région en quelques clics.
                      </p>
                    </div>
                  </div>
                }
              />
            </div>
          </div>

          {/* 2-Column Comparison Table (max-w-4xl) with GlareHover highlight */}
          <ScrollReveal delay={0.08}>
            <div className="mx-auto max-w-4xl rounded-2xl bg-[#0C0600]/65 p-6 ring-1 ring-white/12 backdrop-blur-sm">
              <div className="text-center mb-5">
                <h3 className="font-heading text-lg font-bold text-white">
                  BatiMatch AI vs. Prospection classique
                </h3>
              </div>
              <div className="grid gap-4 md:grid-cols-2 text-[13px]">
                <div className="rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10 space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-white/50">
                    Méthode traditionnelle
                  </div>
                  {[
                    "Appels répétés pour vérifier disponibilité et livraison",
                    "Demandes incomplètes sans quantités ni normes précises",
                    "Devis hétérogènes difficiles à comparer ligne par ligne",
                  ].map((item) => (
                    <div key={item} className="flex items-start gap-2 text-white/65">
                      <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/40" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
                <GlareHover
                  width="100%"
                  height="100%"
                  background="rgba(249, 115, 22, 0.12)"
                  borderColor="rgba(249, 115, 22, 0.40)"
                  borderRadius="12px"
                  glareColor="#F2A162"
                  glareOpacity={0.28}
                  transitionDuration={700}
                  className="block p-4"
                >
                  <div className="w-full space-y-2.5 text-left">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#F2A162]">
                      Avec BatiMatch AI
                    </div>
                    {[
                      "Matching instantané selon vos zones de livraison réelles",
                      "Fiches RFQ structurées (matériau, norme, quantité, ville)",
                      "Tableau comparatif transparent HT, transport, TVA et délais",
                    ].map((item) => (
                      <div key={item} className="flex items-start gap-2 text-white">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F97316]" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </GlareHover>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      <AuthModal
        open={authModalOpen}
        title="Inscription ou connexion requise"
        subtitle="Créez un compte gratuit ou connectez-vous pour lancer votre recherche avec l'assistant IA."
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={async () => {
          setAuthModalOpen(false);
          if (prompt.trim().length >= 2) {
            await launchConversation(prompt.trim());
          }
        }}
      />
    </PublicLayout>
  );
}
