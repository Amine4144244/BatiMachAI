import { useQuery } from "@tanstack/react-query";
import { Layers, Search } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import BlurText from "@/components/BlurText";
import BorderGlow from "@/components/BorderGlow";
import CountUp from "@/components/CountUp";
import Waves from "@/components/Waves";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { MaterialCard } from "@/components/shared/MaterialCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { ScrollProgressBar, StaggerGrid, StaggerItem } from "@/components/ui/MotionPrimitives";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/StateBlocks";
import {
  apiFetch,
  type CategoryPublic,
  type PaginatedMaterialsResponse,
  type PublicMetaResponse,
} from "@/lib/api";

export function MaterialsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [city, setCity] = useState(searchParams.get("city") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [page, setPage] = useState(1);

  const { data: categories } = useQuery({
    queryKey: ["public", "categories"],
    queryFn: () => apiFetch<CategoryPublic[]>("/api/public/categories"),
  });

  const { data: meta } = useQuery({
    queryKey: ["public", "meta"],
    queryFn: () => apiFetch<PublicMetaResponse>("/api/public/meta"),
  });

  const apiParams = new URLSearchParams();
  if (q.trim()) apiParams.set("q", q.trim());
  if (category) apiParams.set("category", category);
  if (city) apiParams.set("city", city);
  if (verifiedOnly) apiParams.set("verified_only", "true");
  apiParams.set("page", String(page));
  apiParams.set("page_size", "12");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["public", "materials", apiParams.toString()],
    queryFn: () => apiFetch<PaginatedMaterialsResponse>(`/api/public/materials?${apiParams}`),
  });

  const selectCategory = (slug: string) => {
    setCategory(slug);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (slug) next.set("category", slug);
    else next.delete("category");
    setSearchParams(next);
  };

  const resetAll = () => {
    setQ("");
    setCity("");
    selectCategory("");
    setVerifiedOnly(false);
    setPage(1);
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <PublicLayout>
      <ScrollProgressBar />

      <section className="relative overflow-hidden border-b border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-0 opacity-60">
          <Waves
            lineColor="rgba(12, 6, 0, 0.08)"
            accentColor="#EB7215"
            lineStyle="solid"
            spacing={26}
            amplitude={12}
            speed={0.35}
            opacity={0.45}
            lightMode
            mouseInteraction
            clickRipple={false}
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-dashed-grid-fade opacity-70" />

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 py-12 lg:px-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <Badge variant="orange">Catalogue matériaux</Badge>
              <h1 className="mt-2 font-heading text-[clamp(1.75rem,3.2vw,2.65rem)] font-extrabold leading-[1.08] tracking-[-0.025em] text-[#0C0600]">
                <BlurText
                  as="span"
                  text="Matériaux de construction"
                  animateBy="words"
                  effect="focus"
                  delay={35}
                  blur={4}
                  trigger="load"
                />
              </h1>
              <p className="mt-1.5 text-sm text-muted">
                Consultez les fiches techniques, quantités minimales et tarifs confirmés (ou sur
                demande).
              </p>
            </div>
            {data && (
              <div className="rounded-xl bg-white/95 px-4 py-2 text-xs font-semibold text-[#0C0600] ring-1 ring-black/[0.08] backdrop-blur-sm tabular-nums">
                <CountUp to={data.total} duration={0.7} /> référence{data.total > 1 ? "s" : ""}
              </div>
            )}
          </div>

          {/* Search & Location Filter Dock wrapped in BorderGlow */}
          <BorderGlow
            backgroundColor="#FFFFFF"
            borderRadius={16}
            glowColor="26 92 52"
            colors={["#F2A162", "#EB7215", "#F97316"]}
            glowRadius={20}
            glowIntensity={0.45}
            fillOpacity={0.14}
          >
            <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_220px_auto] items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#EB7215]" />
                <Input
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Ex. CPJ 45, fer à béton 12mm, sable lavé..."
                  className="pl-9"
                />
              </div>

              <Select
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Toutes les villes</option>
                {(meta?.cities ?? []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>

              <label className="flex items-center gap-2 rounded-lg border border-[#DCDCDC] bg-tint/50 px-3.5 py-2 text-[13px] text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => {
                    setVerifiedOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-[#DCDCDC] accent-[#F97316]"
                />
                Vérifiés uniquement
              </label>
            </div>
          </BorderGlow>

          {/* Category Pills */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectCategory("")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                category === ""
                  ? "bg-[#0C0600] text-white"
                  : "bg-white/95 text-muted ring-1 ring-black/[0.08] hover:text-ink"
              }`}
            >
              Toutes les catégories
            </button>
            {(categories ?? []).map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => selectCategory(cat.slug)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  category === cat.slug
                    ? "bg-[#F97316] text-white"
                    : "bg-white/95 text-muted ring-1 ring-black/[0.08] hover:text-ink"
                }`}
              >
                <Layers className="h-3 w-3" />
                {cat.name_fr}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1220px] px-4 py-8 lg:px-6">
        {isLoading && <CardGridSkeleton count={6} />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}
        {data && data.items.length === 0 && (
          <EmptyState
            title="Aucun matériau disponible"
            description="Aucun produit ne correspond à ces critères pour le moment."
            action={
              <Button variant="outline" onClick={resetAll}>
                Tout afficher
              </Button>
            }
          />
        )}
        {data && data.items.length > 0 && (
          <>
            <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 justify-items-center">
              {data.items.map((item) => (
                <StaggerItem key={item.id} className="flex w-full justify-center">
                  <MaterialCard item={item} />
                </StaggerItem>
              ))}
            </StaggerGrid>
            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Précédent
                </Button>
                <span className="px-3 text-xs font-medium tabular-nums text-muted">
                  Page {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Suivant
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
}
