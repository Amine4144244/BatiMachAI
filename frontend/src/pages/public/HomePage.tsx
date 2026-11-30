import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Filter,
  Layers,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import CountUp from "@/components/CountUp";
import { AuthModal } from "@/components/auth/AuthModal";
import { EditorialStackShowcase } from "@/components/home/EditorialStackShowcase";
import { PublicLayout } from "@/components/layout/PublicLayout";
import {
  EditorialInlineLink,
  EditorialPillLink,
  RollText,
  StageVideo,
} from "@/components/shared/EditorialPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/Input";
import { ScrollProgressBar } from "@/components/ui/MotionPrimitives";
import {
  apiFetch,
  type CategoryPublic,
  type PaginatedSuppliersResponse,
  type PublicMetaResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PENDING_AI_PROMPT_KEY } from "@/lib/neonAuth";

const QUICK_PROMPTS = [
  "500 sacs de ciment CPJ 45 à Casablanca",
  "Fer à béton HA Ø12 (3 tonnes) à Rabat",
  "Sable lavé 0/4 et gravier à Marrakech",
];

const FAQ_ITEMS = [
  {
    q: "Comment fonctionne l'assistant IA BatiMatch en français et en darija ?",
    a: "Vous décrivez votre besoin en langage naturel (matériaux, quantités, normes et ville de chantier). L'assistant identifie les références correspondantes dans le catalogue réel de nos partenaires et contrôle leurs zones de livraison avant de préparer votre demande.",
  },
  {
    q: "Pourquoi certains matériaux affichent-ils « Prix sur demande » ?",
    a: "BatiMatch AI n'invente jamais de prix ni de disponibilité. Lorsqu'un fournisseur n'a pas encore confirmé un tarif unitaire fixe sur sa fiche, la mention « Prix sur demande » reste affichée jusqu'à réception d'un devis formel.",
  },
  {
    q: "L'assistant envoie-t-il des demandes de devis automatiquement aux fournisseurs ?",
    a: "Non. L'assistant prépare uniquement un brouillon RFQ structuré (matériaux, quantités, ville). Aucune demande n'est transmise aux fournisseurs sans votre confirmation explicite.",
  },
  {
    q: "Comment les fournisseurs sont-ils vérifiés sur la plateforme ?",
    a: "Chaque fournisseur inscrit peut déposer ses justificatifs légaux (RC, ICE) depuis son espace professionnel. Notre équipe contrôle ces pièces avant d'attribuer le badge Vérifié.",
  },
  {
    q: "Comment sont calculés les devis comparés (HT, transport, TVA, TTC) ?",
    a: "Les montants des devis sont calculés de manière déterministe côté serveur à partir des prix unitaires confirmés par chaque fournisseur, des frais de transport éventuels et de la TVA applicable, sans estimation générée par l'IA.",
  },
  {
    q: "Faut-il créer un compte pour parcourir l'annuaire et les matériaux ?",
    a: "La consultation de l'annuaire fournisseurs, des fiches produits et des zones de livraison est entièrement libre. Un compte gratuit est demandé uniquement pour démarrer une session avec l'assistant IA et suivre vos RFQ.",
  },
  {
    q: "Comment un fabricant, distributeur ou grossiste peut-il rejoindre BatiMatch AI ?",
    a: "Cliquez sur « Devenir fournisseur » pour créer votre espace pro, renseigner vos villes de livraison, publier votre catalogue et déposer vos pièces RC / ICE pour vérification.",
  },
];

const SPOTLIGHT_ACCENTS = [
  { bg: "#F97316", mark: "#F97316" },
  { bg: "#0C0600", mark: "#EB7215" },
  { bg: "#EB7215", mark: "#A7510F" },
];

export function HomePage() {
  const [searchMode, setSearchMode] = useState<"ai" | "filters">("ai");
  const [prompt, setPrompt] = useState("");
  const [filterQuery, setFilterQuery] = useState("");
  const [filterCity, setFilterCity] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: categories } = useQuery({
    queryKey: ["public", "categories"],
    queryFn: () => apiFetch<CategoryPublic[]>("/api/public/categories"),
  });

  const { data: meta } = useQuery({
    queryKey: ["public", "meta"],
    queryFn: () => apiFetch<PublicMetaResponse>("/api/public/meta"),
  });

  const { data: verifiedSuppliers, isLoading: supLoading } = useQuery({
    queryKey: ["public", "suppliers", "spotlight"],
    queryFn: () =>
      apiFetch<PaginatedSuppliersResponse>(
        "/api/public/suppliers?verified_only=true&page_size=6",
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

  const marqueeItems = categories && categories.length > 0 ? [...categories, ...categories] : [];
  const spotlightSuppliers = verifiedSuppliers?.items ?? [];

  const scrollSpotlight = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.85, 760), behavior: "smooth" });
  };

  return (
    <PublicLayout fullBleedHero>
      <ScrollProgressBar />

      {/* 1. Full-Bleed Ambient Video Hero (.ed-hero-ov) + Preserved AI/Filter Bar */}
      <section data-hero-video="true" className="ed-hero-ov flex items-center">
        <div className="pointer-events-none absolute inset-0">
          <StageVideo
            src="/videos/hero.mp4"
            poster="/images/hero-construction.jpg"
            className="opacity-90"
          />
          <div className="ed-hero-veil absolute inset-0" />
        </div>

        <div className="ed-wrap relative z-10 py-6 sm:py-10">
          <div className="mx-auto max-w-[760px] text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[12px] font-medium text-white/90 ring-1 ring-white/20 backdrop-blur-md">
              <span className="ed-st-pulse h-1.5 w-1.5 rounded-full bg-[#F97316]" />
              <span>Approvisionnement BTP • Maroc</span>
            </div>

            <h1 className="ed-h-xl mx-auto mt-4 max-w-[19ch] text-white [text-shadow:0_2px_30px_rgba(12,6,0,0.45)]">
              Sourcer vos matériaux, sans friction.
            </h1>

            <p className="ed-lede mx-auto mt-3.5 max-w-[48ch] text-white/85">
              Décrivez votre chantier en français ou en darija pour identifier les fournisseurs
              vérifiés et comparer vos devis.
            </p>

            {/* Preserved Home Page Multi-Mode AI + Filter Search Bar */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="mx-auto mt-6 max-w-[740px] text-left"
            >
              <div className="search-gradient-border rounded-[18px] p-[1.5px] shadow-[0_24px_60px_rgba(12,6,0,0.45)]">
                <div className="rounded-[16.5px] bg-white p-3.5 sm:p-4">
                  {searchMode === "ai" ? (
                    <textarea
                      rows={3}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Je construis une maison à Rabat et je cherche 500 sacs de ciment CPJ 45 et du fer à béton avec livraison..."
                      aria-label="Décrivez votre besoin en matériaux"
                      className="w-full resize-none border-0 bg-transparent text-base sm:text-[15px] text-[#0C0600] placeholder:text-[#64748B]/75 focus:outline-none"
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

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(12,6,0,0.08)] pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchMode("ai");
                          setSubmitError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          searchMode === "ai"
                            ? "bg-[#FDF1E8] text-[#A7510F] ring-1 ring-[#F6BE93]"
                            : "text-[#64748B] hover:bg-[#F8F9FA] hover:text-[#0C0600]"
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
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          searchMode === "filters"
                            ? "bg-[#FDF1E8] text-[#A7510F] ring-1 ring-[#F6BE93]"
                            : "text-[#64748B] hover:bg-[#F8F9FA] hover:text-[#0C0600]"
                        }`}
                      >
                        <Filter className="h-3.5 w-3.5 text-[#EB7215]" />
                        Filtres rapides
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="hidden sm:inline text-[11px] text-[#64748B]">
                        {searchMode === "ai"
                          ? "Compte gratuit requis pour l'assistant IA"
                          : "Recherche directe dans l'annuaire"}
                      </span>
                      <button
                        type="submit"
                        disabled={submitting || !canSubmit}
                        aria-label="Lancer la recherche"
                        className={`ed-roll-trigger inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium transition-colors cursor-pointer ${
                          canSubmit
                            ? "bg-[#F97316] text-white hover:bg-[#EA6A0C]"
                            : "bg-[#F8F9FA] text-[#64748B] cursor-not-allowed"
                        }`}
                      >
                        <RollText>{submitting ? "Création..." : "Rechercher"}</RollText>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </form>

            {searchMode === "ai" && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setPrompt(q)}
                    className="inline-flex items-center rounded-full bg-white/12 px-3 py-1.5 text-[11px] text-white/90 ring-1 ring-white/20 backdrop-blur-sm transition-colors hover:bg-white/20 cursor-pointer"
                  >
                    Ex. &laquo; {q} &raquo;
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Real Category Corridor Marquee */}
      <section className="border-b border-[rgba(12,6,0,0.08)] bg-white py-6">
        <div className="ed-wrap">
          {marqueeItems.length > 0 && (
            <div className="ed-mq-mask overflow-hidden">
              <div className="ed-mq-track items-center gap-14 sm:gap-20">
                {marqueeItems.map((cat, idx) => {
                  const isDuplicate = idx >= (categories?.length ?? 0);
                  return (
                    <Link
                      key={`${cat.id}-${idx}`}
                      to={`/materials?category=${cat.slug}`}
                      aria-hidden={isDuplicate || undefined}
                      tabIndex={isDuplicate ? -1 : undefined}
                      className="inline-flex shrink-0 items-center gap-2.5 text-[14px] font-medium text-[#64748B] transition-colors hover:text-[#EB7215]"
                    >
                      <Layers className="h-4 w-4 text-[#EB7215]/80" />
                      <span>{cat.name_fr}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[#64748B]/70">
                        ({cat.product_count})
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. Sticky Stacking Feature Cards (#what-stack) */}
      <EditorialStackShowcase />

      {/* 4. Operations Video Stage + 3-Column Feature Trio */}
      <section className="pt-28 sm:pt-36">
        <div className="ed-wrap">
          <div className="mx-auto max-w-[680px] text-center">
            <h2 className="ed-h-l text-[#0C0600]">
              Un seul flux pour acheteurs et fournisseurs.
            </h2>
            <p className="ed-lede mx-auto mt-4 max-w-[44ch] text-[#64748B]">
              Chaque acteur travaille sur les mêmes spécifications chantier, de la demande initiale
              au bon de commande.
            </p>
          </div>
        </div>

        <div className="ed-wide mt-12 sm:mt-14">
          <div className="ed-stage ed-stage-grow">
            <StageVideo src="/videos/operations.mp4" poster="/images/b2b-depot.jpg" />
          </div>
        </div>

        <div className="ed-wrap pt-12 sm:pt-16">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-12">
            <div>
              <h3 className="text-[21px] font-medium leading-[1.2] tracking-[-0.015em] text-[#0C0600]">
                Entreprises &amp; Maîtres d&apos;œuvre
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-[#64748B]">
                Décrivez vos besoins une seule fois et sollicitez plusieurs fournisseurs couvrant
                votre chantier.
              </p>
              <div className="mt-4">
                <EditorialInlineLink to="/materials" label="Parcourir les matériaux" />
              </div>
            </div>

            <div>
              <h3 className="text-[21px] font-medium leading-[1.2] tracking-[-0.015em] text-[#0C0600]">
                Fournisseurs &amp; Négociants
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-[#64748B]">
                Recevez des RFQ structurés avec tonnage et ville de livraison, et répondez en
                quelques clics.
              </p>
              <div className="mt-4">
                <EditorialInlineLink to="/become-a-supplier" label="Inscrire votre société" />
              </div>
            </div>

            <div>
              <h3 className="text-[21px] font-medium leading-[1.2] tracking-[-0.015em] text-[#0C0600]">
                Vérification RC / ICE
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-[#64748B]">
                Les justificatifs commerciaux sont vérifiés manuellement avant affichage du badge
                partenaire.
              </p>
              <div className="mt-4">
                <EditorialInlineLink to="/how-it-works" label="Découvrir nos engagements" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Dark Video Proof Band (/videos/proof.mp4) + Grounded Telemetry Grid */}
      <section className="pt-20 sm:pt-28">
        <div className="ed-wide">
          <div
            data-dark-section="true"
            className="ed-stage relative flex flex-col justify-between p-7 sm:p-14 text-white"
          >
            <div className="pointer-events-none absolute inset-0 hidden sm:block">
              <StageVideo src="/videos/proof.mp4" poster="/images/b2b-depot.jpg" />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(12,6,0,0.58) 0%, rgba(12,6,0,0.70) 55%, rgba(12,6,0,0.92) 100%)",
                }}
              />
            </div>

            <div className="relative z-10 flex flex-wrap items-start justify-between gap-6">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#F2A162]">
                  SOCLE DÉTERMINISTE
                </p>
                <h2 className="ed-h-l mt-3 max-w-[14ch] text-white">
                  Des données réelles à chaque étape.
                </h2>
              </div>

              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 font-mono text-[12px] text-white/90 ring-1 ring-white/15 backdrop-blur-md">
                <span className="ed-st-pulse h-2 w-2 rounded-full bg-[#F97316]" />
                <span>ZÉRO TARIF FABRIQUÉ</span>
              </div>
            </div>

            <div className="relative z-10 mt-12 grid grid-cols-2 gap-8 border-t border-white/18 pt-8 lg:grid-cols-4">
              <div>
                <div className="ed-display text-[clamp(36px,4.4vw,60px)] leading-none tracking-[-0.04em] tabular-nums text-white">
                  <CountUp to={categories?.length || 8} duration={1.1} />
                </div>
                <div className="mt-2 text-[14px] text-white/70">Corps d&apos;état structurés</div>
              </div>

              <div>
                <div className="ed-display text-[clamp(36px,4.4vw,60px)] leading-none tracking-[-0.04em] tabular-nums text-white">
                  {verifiedSuppliers ? <CountUp to={verifiedSuppliers.total} duration={1.1} /> : "—"}
                </div>
                <div className="mt-2 text-[14px] text-white/70">Fournisseurs vérifiés RC/ICE</div>
              </div>

              <div>
                <div className="ed-display text-[clamp(36px,4.4vw,60px)] leading-none tracking-[-0.04em] tabular-nums text-[#F97316]">
                  100 %
                </div>
                <div className="mt-2 text-[14px] text-white/70">Devis HT / TVA / TTC calculés</div>
              </div>

              <div>
                <div className="ed-display text-[clamp(36px,4.4vw,60px)] leading-none tracking-[-0.04em] text-white">
                  FR + Darija
                </div>
                <div className="mt-2 text-[14px] text-white/70">Compréhension chantier</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Spotlight Verified Suppliers Carousel (Replaces generic "Fournisseurs actifs sur la plateforme" grid) */}
      <section className="pt-28 sm:pt-36">
        <div className="ed-wrap">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div>
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#EB7215]">
                Réseau vérifié
              </p>
              <h2 className="ed-h-l mt-2.5 max-w-[16ch] text-[#0C0600]">
                Partenaires vérifiés sur le terrain.
              </h2>
            </div>

            {spotlightSuppliers.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollSpotlight(-1)}
                  aria-label="Partenaire précédent"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F8F9FA] text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.12)] transition-colors hover:bg-[#0C0600] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollSpotlight(1)}
                  aria-label="Partenaire suivant"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F8F9FA] text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.12)] transition-colors hover:bg-[#0C0600] hover:text-white cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={trackRef}
            className="ed-no-scrollbar mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2"
          >
            {supLoading ? (
              <div className="min-h-[380px] w-full rounded-[24px] bg-[#F8F9FA] p-8 animate-pulse ring-1 ring-[rgba(12,6,0,0.08)]" />
            ) : spotlightSuppliers.length === 0 ? (
              <div className="w-full rounded-[24px] bg-[#F8F9FA] p-10 text-center ring-1 ring-[rgba(12,6,0,0.08)]">
                <p className="text-[15px] text-[#64748B]">
                  Consultez l&apos;annuaire complet pour découvrir les partenaires disponibles par
                  ville.
                </p>
                <div className="mt-5">
                  <EditorialPillLink to="/suppliers" variant="ink" label="Ouvrir l'annuaire" />
                </div>
              </div>
            ) : (
              spotlightSuppliers.map((sup, idx) => {
                const palette = SPOTLIGHT_ACCENTS[idx % SPOTLIGHT_ACCENTS.length];
                const statValue =
                  sup.delivery_cities.length > 0
                    ? sup.delivery_cities.length
                    : Math.max(sup.product_previews.length, 1);
                const statLabel =
                  sup.delivery_cities.length > 0
                    ? "villes desservies directement depuis le dépôt"
                    : "références publiées sur le catalogue vérifié";

                return (
                  <article
                    key={sup.id}
                    className="w-[92%] sm:w-[86%] lg:w-[78%] shrink-0 snap-start rounded-[24px] bg-[#F8F9FA] p-3.5 shadow-[0_0_0_1px_rgba(12,6,0,0.08)]"
                  >
                    <div className="grid min-h-[420px] gap-3.5 lg:grid-cols-[1.55fr_1fr]">
                      {/* Left editorial body */}
                      <div className="flex flex-col justify-between rounded-[16px] bg-white p-6 sm:p-9">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span
                              aria-hidden="true"
                              className="ed-display text-[72px] sm:text-[96px] font-medium leading-[0.6] select-none"
                              style={{ color: palette.mark }}
                            >
                              &ldquo;
                            </span>
                            <div className="flex items-center gap-2">
                              <Badge variant="verified">
                                <ShieldCheck className="h-3 w-3" />
                                Vérifié RC/ICE
                              </Badge>
                              <span className="rounded-full bg-[#F8F9FA] px-2.5 py-0.5 text-[11px] capitalize text-[#64748B] ring-1 ring-[rgba(12,6,0,0.08)]">
                                {sup.supplier_type} • {sup.city}
                              </span>
                            </div>
                          </div>

                          <blockquote className="mt-5 text-[clamp(21px,2.2vw,30px)] font-normal leading-[1.26] tracking-[-0.02em] text-[#0C0600]">
                            {sup.description ||
                              `${sup.name} accompagne les chantiers sur ${sup.city} et ses zones desservies pour vos besoins ${sup.categories.slice(0, 2).join(", ").toLowerCase()}.`}
                          </blockquote>
                        </div>

                        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[rgba(12,6,0,0.08)] pt-5">
                          <div className="flex items-center gap-3">
                            {sup.logo_url ? (
                              <img
                                src={sup.logo_url}
                                alt={sup.name}
                                className="h-10 w-10 rounded-[10px] object-cover ring-1 ring-[rgba(12,6,0,0.08)]"
                              />
                            ) : (
                              <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#0C0600] text-white">
                                <Building2 className="h-4 w-4 text-[#F97316]" />
                              </span>
                            )}
                            <div>
                              <div className="text-[15px] font-medium text-[#0C0600]">{sup.name}</div>
                              <div className="text-[12px] text-[#64748B]">
                                {sup.region} • {sup.categories.slice(0, 2).join(" • ")}
                              </div>
                            </div>
                          </div>

                          <EditorialInlineLink
                            to={`/suppliers/${sup.slug}`}
                            label="Voir la fiche"
                          />
                        </div>
                      </div>

                      {/* Right solid stat tile */}
                      <div
                        className="order-first lg:order-none flex flex-col justify-between rounded-[14px] p-6 sm:p-8 text-white"
                        style={{ backgroundColor: palette.bg }}
                      >
                        <div className="flex flex-wrap gap-1.5">
                          {sup.delivery_cities.slice(0, 4).map((c) => (
                            <span
                              key={c}
                              className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs"
                            >
                              {c}
                            </span>
                          ))}
                        </div>

                        <div className="mt-8">
                          <div className="ed-display text-[clamp(64px,7.5vw,120px)] leading-[0.9] tracking-[-0.05em] tabular-nums text-white">
                            {statValue}
                          </div>
                          <p className="mt-3 max-w-[26ch] text-[14px] leading-snug text-white/85">
                            {statLabel}
                          </p>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <div className="mt-8">
            <EditorialPillLink
              to="/suppliers"
              variant="outline"
              label="Explorer tous les fournisseurs"
              trailingIcon={<ArrowRight className="h-4 w-4" />}
            />
          </div>
        </div>
      </section>

      {/* 7. Asymmetric 5/7 FAQ Accordion */}
      <section className="py-28 sm:py-36">
        <div className="ed-wrap">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#EB7215]">
                FAQ
              </p>
              <h2 className="ed-h-l mt-2.5 text-[#0C0600]">Questions fréquentes.</h2>
              <p className="mt-4 max-w-[36ch] text-[15px] leading-relaxed text-[#64748B]">
                Les règles exactes de transparence, de tarification et de vérification sur BatiMatch
                AI.
              </p>
            </div>

            <div>
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} className="ed-faq-item">
                  <summary className="flex items-center justify-between gap-6 py-6 text-[18px] sm:text-[19px] font-normal leading-[1.3] tracking-[-0.01em] text-[#0C0600]">
                    <span>{item.q}</span>
                    <span className="ed-faq-plus text-[#0C0600]" aria-hidden="true" />
                  </summary>
                  <p className="max-w-[56ch] pb-6 text-[15px] leading-relaxed text-[#64748B]">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 8. Dark Espresso Closing Band seamlessly above Footer */}
      <section
        data-dark-section="true"
        className="bg-[#0C0600] pt-24 pb-20 sm:pt-32 sm:pb-24 text-white"
      >
        <div className="ed-wrap text-center">
          <h2 className="ed-h-l mx-auto max-w-[16ch] text-white">
            Passez du besoin au devis comparé.
          </h2>
          <p className="ed-lede mx-auto mt-5 max-w-[44ch] text-white/70">
            Consultez les fournisseurs vérifiés ou préparez votre prochaine demande de devis dès
            maintenant.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            <EditorialPillLink
              to="/suppliers"
              variant="light"
              label="Explorer l'annuaire"
              trailingIcon={<ArrowRight className="h-4 w-4" />}
            />
            <EditorialPillLink
              to="/become-a-supplier"
              variant="outline-dark"
              label="Devenir fournisseur"
            />
          </div>
        </div>
      </section>

      <AuthModal
        open={authModalOpen}
        title="Inscription ou connexion requise"
        subtitle="Créez un compte gratuit ou connectez-vous pour lancer votre recherche avec l'assistant IA."
        onBeforeOAuth={() => {
          if (prompt.trim().length >= 2) {
            sessionStorage.setItem(PENDING_AI_PROMPT_KEY, prompt.trim());
          }
        }}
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
