import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  Layers,
  MapPin,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  apiFetch,
  type CategoryPublic,
  type PaginatedSuppliersResponse,
  type PublicMetaResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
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

const QUICK_PROMPTS = [
  "500 sacs de ciment CPJ 45 à Casablanca",
  "Fer à béton HA Ø12 (3 tonnes) à Rabat",
  "Sable lavé 0/4 et gravier à Marrakech",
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

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const gridY = useTransform(heroProgress, [0, 1], [0, 72]);
  const gridOpacity = useTransform(heroProgress, [0, 0.9], [1, 0.15]);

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

      {/* Hero with subtle dashed orange grid */}
      <section ref={heroRef} className="relative overflow-hidden border-b border-black/[0.06] bg-white">
        <motion.div
          style={{ y: gridY, opacity: gridOpacity }}
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-dashed-grid-fade"
        />

        <div className="relative mx-auto max-w-[1163px] px-4 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:px-6 text-center">
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: MOTION_EASE }}
            className="mx-auto max-w-4xl font-heading text-[clamp(30px,5.2vw,60px)] font-extrabold leading-[1.12] tracking-[-0.03em] text-[#0C0600]"
          >
            Trouvez les bons fournisseurs pour votre chantier.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: MOTION_EASE }}
            className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted"
          >
            Décrivez vos besoins en français ou en darija. BatiMatch AI identifie les fournisseurs
            vérifiés, vérifie leurs zones de livraison et structure vos demandes de devis.
          </motion.p>

          {/* Multi-Mode AI + Filter Search Bar with 1px animated gradient border */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="mx-auto mt-9 max-w-3xl text-left"
          >
            <div className="search-gradient-border rounded-xl p-[1.5px] shadow-[0_8px_30px_rgba(235,114,21,0.08)]">
              <div className="rounded-[10.5px] bg-white p-3 sm:p-4">
                {searchMode === "ai" ? (
                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Je construis une maison à Rabat et je cherche 500 sacs de ciment CPJ 45 et du fer à béton avec livraison..."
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

          {/* Category pills + quick prompt chips */}
          <div className="mx-auto mt-5 flex max-w-4xl flex-wrap items-center justify-center gap-2">
            {catsLoading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-7 w-28 rounded-full" />
                ))
              : (categories ?? []).map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/materials?category=${cat.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-tint px-3 py-1.5 text-xs font-medium text-ink ring-1 ring-black/[0.08] transition-colors hover:bg-[#FDF1E8] hover:text-[#A7510F] hover:ring-[#F6BE93]"
                  >
                    <Layers className="h-3 w-3 text-[#EB7215]" />
                    {cat.name_fr}
                  </Link>
                ))}
          </div>

          {searchMode === "ai" && (
            <div className="mx-auto mt-3 flex flex-wrap items-center justify-center gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setPrompt(q)}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-muted hover:text-[#EB7215] cursor-pointer"
                >
                  Ex. « {q} »
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Featured Verified Suppliers */}
      <section className="mx-auto max-w-[1163px] px-4 py-16 sm:py-20 lg:px-6">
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
      </section>

      {/* How It Works & Buyer Value Props */}
      <section className="border-y border-black/[0.06] bg-tint">
        <div className="mx-auto max-w-[1163px] px-4 py-16 sm:py-20 lg:px-6">
          <ScrollReveal>
            <div className="max-w-xl">
              <h2 className="font-heading text-2xl font-bold tracking-[-0.02em] text-[#0C0600] sm:text-3xl">
                De votre besoin chantier aux devis comparés
              </h2>
              <p className="mt-2 text-sm text-muted">
                Un processus simple, sans intermédiaire opaque ni tarif inventé.
              </p>
            </div>
          </ScrollReveal>

          <StaggerGrid className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              {
                num: "01",
                title: "Décrivez votre besoin",
                desc: "Indiquez matériaux, quantités, normes (CPJ 45, HA Ø12…) et ville en français ou darija.",
              },
              {
                num: "02",
                title: "Sélectionnez vos fournisseurs",
                desc: "L'agent compare les catalogues réels et les zones de livraison sans inventer de prix.",
              },
              {
                num: "03",
                title: "Comparez et validez un devis",
                desc: "Envoyez un RFQ structuré aux fournisseurs choisis et comparez HT, livraison, TVA et délais.",
              },
            ].map((step) => (
              <StaggerItem key={step.num}>
                <motion.div
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.2, ease: MOTION_EASE }}
                  className="h-full rounded-2xl bg-white p-6 ring-1 ring-black/[0.08] transition-colors hover:ring-[#EB7215]/60"
                >
                  <span className="font-heading text-xs font-bold text-[#EB7215]">
                    ÉTAPE {step.num}
                  </span>
                  <h3 className="mt-2 font-heading text-[17px] font-semibold text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{step.desc}</p>
                </motion.div>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </div>
      </section>

      {/* Dark Espresso B2B Conversion Band */}
      <section data-dark-section="true" className="dark-espresso-band text-white">
        <div className="mx-auto max-w-[1163px] px-4 py-20 sm:py-24 lg:px-6 space-y-14">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] items-center">
            <ScrollReveal>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#F2A162] ring-1 ring-white/15">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#F97316]" />
                Espace Fournisseurs BTP
              </span>
              <h2 className="mt-4 font-heading text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.1] tracking-[-0.02em]">
                Développez votre activité avec BatiMatch AI.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/60">
                Recevez des demandes de devis structurées par des acheteurs sérieux dans vos
                villes de livraison et répondez depuis un espace dédié.
              </p>

              {/* Segmented Tabs */}
              <div className="mt-6 flex flex-wrap gap-2">
                {B2B_TABS.map((t) => {
                  const isActive = activeB2bTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveB2bTab(t.id)}
                      className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? "text-white"
                          : "bg-white/[0.05] text-white/75 ring-1 ring-white/10 hover:bg-white/10"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="b2b-active-tab"
                          transition={{ type: "spring", stiffness: 380, damping: 30 }}
                          className="absolute inset-0 rounded-full bg-[#F97316]"
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10 overflow-hidden">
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
                    <p className="mt-1.5 text-[13px] leading-relaxed text-white/60">
                      {selectedTab.description}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/become-a-supplier">
                  <Button variant="primary" size="lg">
                    Devenir fournisseur
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    className="inline-flex h-[41px] items-center rounded-lg px-5 text-sm font-medium text-white/85 ring-1 ring-white/15 hover:bg-white/10 cursor-pointer"
                  >
                    Accès partenaire
                  </motion.button>
                </Link>
              </div>
            </ScrollReveal>

            {/* 4 KPI Tiles */}
            <StaggerGrid className="grid grid-cols-2 gap-4">
              {[
                { val: "8", label: "Corps d'état couverts" },
                { val: "100%", label: "Calculs devis déterministes" },
                { val: "FR + Darija", label: "Compréhension IA native" },
                { val: "RC / ICE", label: "Vérification manuelle admin" },
              ].map((kpi) => (
                <StaggerItem key={kpi.label}>
                  <motion.div
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.18, ease: MOTION_EASE }}
                    className="h-full rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10 transition-colors hover:ring-white/25"
                  >
                    <div className="font-heading text-2xl font-extrabold tabular-nums text-[#F97316]">
                      {kpi.val}
                    </div>
                    <div className="mt-1.5 text-xs text-white/65">{kpi.label}</div>
                  </motion.div>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </div>

          {/* 2-Column Comparison Table (max-w-4xl) */}
          <ScrollReveal delay={0.08}>
            <div className="mx-auto max-w-4xl rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
              <div className="text-center mb-5">
                <h3 className="font-heading text-lg font-bold text-white">
                  BatiMatch AI vs. Prospection classique
                </h3>
              </div>
              <div className="grid gap-4 md:grid-cols-2 text-[13px]">
                <div className="rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/10 space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-white/45">
                    Méthode traditionnelle
                  </div>
                  {[
                    "Appels répétés pour vérifier disponibilité et livraison",
                    "Demandes incomplètes sans quantités ni normes précises",
                    "Devis hétérogènes difficiles à comparer ligne par ligne",
                  ].map((item) => (
                    <div key={item} className="flex items-start gap-2 text-white/60">
                      <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/35" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl bg-[#F97316]/10 p-4 ring-1 ring-[#F97316]/35 space-y-2.5">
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
