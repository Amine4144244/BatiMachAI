import { useQuery } from "@tanstack/react-query";
import { Filter, Search, X } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import BlurText from "@/components/BlurText";
import CountUp from "@/components/CountUp";
import Waves from "@/components/Waves";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { SupplierCard } from "@/components/shared/SupplierCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { ScrollProgressBar, StaggerGrid, StaggerItem } from "@/components/ui/MotionPrimitives";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/StateBlocks";
import {
  apiFetch,
  type CategoryPublic,
  type PaginatedSuppliersResponse,
  type PublicMetaResponse,
} from "@/lib/api";

export function SuppliersPage() {
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [city, setCity] = useState(searchParams.get("city") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "");
  const [supplierType, setSupplierType] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { data: meta } = useQuery({
    queryKey: ["public", "meta"],
    queryFn: () => apiFetch<PublicMetaResponse>("/api/public/meta"),
  });

  const { data: categories } = useQuery({
    queryKey: ["public", "categories"],
    queryFn: () => apiFetch<CategoryPublic[]>("/api/public/categories"),
  });

  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (city) params.set("city", city);
  if (category) params.set("category", category);
  if (supplierType) params.set("supplier_type", supplierType);
  if (verifiedOnly) params.set("verified_only", "true");
  if (deliveryAvailable) params.set("delivery_available", "true");
  params.set("page", String(page));
  params.set("page_size", "9");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["public", "suppliers", params.toString()],
    queryFn: () => apiFetch<PaginatedSuppliersResponse>(`/api/public/suppliers?${params}`),
  });

  const resetFilters = () => {
    setQ("");
    setCity("");
    setCategory("");
    setSupplierType("");
    setVerifiedOnly(false);
    setDeliveryAvailable(false);
    setPage(1);
  };

  const activeFiltersCount = [
    q.trim(),
    city,
    category,
    supplierType,
    verifiedOnly,
    deliveryAvailable,
  ].filter(Boolean).length;

  const filterForm = (
    <div className="space-y-4">
      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-muted mb-1.5">
          Ville ou zone desservie
        </label>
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
      </div>

      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-muted mb-1.5">
          Catégorie de matériaux
        </label>
        <Select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Toutes les catégories</option>
          {(categories ?? []).map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {cat.name_fr}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-muted mb-1.5">
          Type d&apos;acteur
        </label>
        <Select
          value={supplierType}
          onChange={(e) => {
            setSupplierType(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tous les types</option>
          {(meta?.supplier_types ?? []).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
      </div>

      <label className="flex items-center gap-2.5 text-[13px] text-ink cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={verifiedOnly}
          onChange={(e) => {
            setVerifiedOnly(e.target.checked);
            setPage(1);
          }}
          className="h-4 w-4 rounded border-[#DCDCDC] accent-[#F97316]"
        />
        Fournisseurs vérifiés uniquement
      </label>

      <label className="flex items-center gap-2.5 text-[13px] text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={deliveryAvailable}
          onChange={(e) => {
            setDeliveryAvailable(e.target.checked);
            setPage(1);
          }}
          className="h-4 w-4 rounded border-[#DCDCDC] accent-[#F97316]"
        />
        Livraison disponible
      </label>

      <Button variant="outline" size="sm" className="w-full" onClick={resetFilters}>
        Réinitialiser les filtres
      </Button>
    </div>
  );

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <PublicLayout>
      <ScrollProgressBar />

      <section className="relative overflow-hidden border-b border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-0 opacity-65">
          <Waves
            lineColor="rgba(12, 6, 0, 0.08)"
            accentColor="#EB7215"
            lineStyle="dashed"
            spacing={24}
            amplitude={14}
            speed={0.4}
            opacity={0.55}
            lightMode
            mouseInteraction
            clickRipple={false}
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-dashed-grid-fade opacity-70" />

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 py-12 lg:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <Badge variant="orange">Annuaire BTP</Badge>
              <h1 className="mt-2 font-heading text-[clamp(1.75rem,3.2vw,2.65rem)] font-extrabold leading-[1.08] tracking-[-0.025em] text-[#0C0600]">
                <BlurText
                  as="span"
                  text="Fournisseurs de matériaux au Maroc"
                  animateBy="words"
                  effect="focus"
                  delay={35}
                  blur={4}
                  trigger="load"
                />
              </h1>
              <p className="mt-1.5 text-sm text-muted">
                Découvrez les négociants, fabricants et distributeurs par ville et spécialité.
              </p>
            </div>
            <div className="flex items-center gap-2 w-full md:w-96">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#EB7215]" />
                <Input
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Rechercher un fournisseur ou produit..."
                  className="pl-9 bg-white/95 backdrop-blur-sm"
                />
              </div>
              <Button
                variant="outline"
                size="md"
                className="lg:hidden"
                onClick={() => setMobileFiltersOpen(true)}
              >
                <Filter className="h-4 w-4 text-[#EB7215]" />
                Filtres{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ""}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1220px] px-4 py-8 lg:px-6">
        <div className="grid gap-8 lg:grid-cols-[270px_1fr]">
          <aside className="hidden lg:block sticky top-24 rounded-2xl bg-white p-5 ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.03)] h-fit">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-sm font-bold text-[#0C0600]">Filtres</h2>
              {activeFiltersCount > 0 && (
                <span className="rounded-full bg-[#FDF1E8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#A7510F] ring-1 ring-[#F6BE93]">
                  {activeFiltersCount} actif{activeFiltersCount > 1 ? "s" : ""}
                </span>
              )}
            </div>
            {filterForm}
          </aside>

          <div>
            {isLoading && <CardGridSkeleton count={6} />}
            {isError && (
              <ErrorState
                message={error instanceof Error ? error.message : "Erreur de chargement."}
                onRetry={() => void refetch()}
              />
            )}
            {data && data.items.length === 0 && (
              <EmptyState
                title="Aucun fournisseur trouvé"
                description="Essayez d'élargir votre recherche ou de retirer certains filtres géographiques."
                action={
                  <Button variant="outline" onClick={resetFilters}>
                    Réinitialiser les filtres
                  </Button>
                }
              />
            )}
            {data && data.items.length > 0 && (
              <>
                <div className="mb-4 flex items-center justify-between text-xs font-medium text-muted">
                  <span className="tabular-nums">
                    <CountUp to={data.total} duration={0.7} /> fournisseur
                    {data.total > 1 ? "s" : ""} trouvé{data.total > 1 ? "s" : ""}
                  </span>
                </div>
                <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6 justify-items-center">
                  {data.items.map((sup) => (
                    <StaggerItem key={sup.id} className="flex w-full justify-center">
                      <SupplierCard supplier={sup} />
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
        </div>
      </div>

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0C0600]/45 backdrop-blur-xs"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative ml-auto w-80 max-w-full bg-white p-5 h-full overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-base font-bold text-[#0C0600]">Filtres</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Fermer"
                className="rounded-lg p-1 text-muted hover:bg-tint hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {filterForm}
          </div>
        </div>
      )}
    </PublicLayout>
  );
}
