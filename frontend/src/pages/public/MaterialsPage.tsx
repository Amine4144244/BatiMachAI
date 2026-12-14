import { useQuery } from "@tanstack/react-query";
import { MOROCCAN_CITIES } from "@/types/moroccan-cities";
import { Layers, Search } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import CountUp from "@/components/CountUp";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { MaterialCard } from "@/components/shared/MaterialCard";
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

      <section className="border-b border-[rgba(12,6,0,0.08)] bg-white">
        <div className="ed-wrap py-12 sm:py-16 space-y-7">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#EB7215]">
                Catalogue matériaux
              </p>
              <h1 className="ed-h-l mt-2.5 text-[#0C0600]">Matériaux de construction.</h1>
              <p className="mt-3 max-w-[50ch] text-[15px] text-[#64748B]">
                Consultez les fiches techniques, quantités minimales et tarifs confirmés (ou sur
                demande).
              </p>
            </div>
            {data && (
              <div className="w-fit rounded-full bg-[#F8F9FA] px-4 py-2 font-mono text-[12px] text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.08)] tabular-nums">
                <CountUp to={data.total} duration={0.6} /> référence{data.total > 1 ? "s" : ""}
              </div>
            )}
          </div>

          {/* Flat Lined Search & Location Filter Dock */}
          <div className="rounded-[20px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
            <div className="grid gap-3 rounded-[14px] bg-white p-3 ring-1 ring-[rgba(12,6,0,0.06)] sm:grid-cols-2 lg:grid-cols-[1fr_220px_auto] items-center">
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
                {MOROCCAN_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                {(meta?.cities ?? []).map((c) => (
                  <option key={c + "_api"} value={c}>{c}</option>
                ))}
              </Select>

              <label className="flex items-center gap-2 rounded-lg border border-[rgba(12,6,0,0.12)] bg-[#F8F9FA] px-3.5 py-2 text-[13px] text-[#0C0600] cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => {
                    setVerifiedOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-[rgba(12,6,0,0.25)] accent-[#F97316]"
                />
                Vérifiés uniquement
              </label>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectCategory("")}
              className={`rounded-full px-4 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                category === ""
                  ? "bg-[#0C0600] text-white"
                  : "bg-[#F8F9FA] text-[#64748B] ring-1 ring-[rgba(12,6,0,0.08)] hover:text-[#0C0600]"
              }`}
            >
              Toutes les catégories
            </button>
            {(categories ?? []).map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => selectCategory(cat.slug)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                  category === cat.slug
                    ? "bg-[#F97316] text-white"
                    : "bg-[#F8F9FA] text-[#64748B] ring-1 ring-[rgba(12,6,0,0.08)] hover:text-[#0C0600]"
                }`}
              >
                <Layers className="h-3 w-3" />
                {cat.name_fr}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="ed-wrap py-10 sm:py-14">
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
              <div className="mt-10 flex items-center justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Précédent
                </Button>
                <span className="px-3 font-mono text-xs tabular-nums text-[#64748B]">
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
