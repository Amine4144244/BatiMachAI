import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import RubberSegment from "@/components/RubberSegment";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";

interface ProductRow {
  id: string;
  name: string;
  supplier_name: string;
  category_name: string;
  unit: string;
  price_confirmed: boolean;
  price_negotiable?: boolean;
  unit_price: string | null;
  is_active: boolean;
}

interface CategoryRow {
  id: string;
  slug: string;
  name_fr: string;
  synonyms: string[];
  sort_order: number;
  is_active: boolean;
  image_file_id: string | null;
  image_url: string;
}

export function AdminCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"products" | "categories">("products");
  const [slug, setSlug] = useState("");
  const [nameFr, setNameFr] = useState("");
  const [synonymsText, setSynonymsText] = useState("");
  const [imageCategoryId, setImageCategoryId] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const { data: products = [], isLoading: pLoad, isError: pErr, refetch: refetchP } = useQuery({
    queryKey: ["admin", "products"],
    queryFn: () => apiFetch<ProductRow[]>("/api/admin/products"),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => apiFetch<CategoryRow[]>("/api/admin/categories"),
  });

  const toggleProductMutation = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) =>
      apiFetch(`/api/admin/products/${v.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: v.is_active }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin", "products"] }),
  });

  const createCatMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({
          slug,
          name_fr: nameFr,
          synonyms: synonymsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          sort_order: categories.length + 1,
          is_active: true,
        }),
      }),
    onSuccess: () => {
      setSlug("");
      setNameFr("");
      setSynonymsText("");
      void queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
    },
  });

  const handleCategoryImage = async (category: CategoryRow, file: File | null) => {
    if (imageCategoryId) return;
    setImageCategoryId(category.id);
    setImageError(null);
    try {
      let imageId: string | null = null;
      if (file) {
        const body = new FormData();
        body.append("purpose", "category_image");
        body.append("file", file);
        const uploaded = await apiFetch<{ id: string }>("/api/files/upload", { method: "POST", body });
        imageId = uploaded.id;
      }
      await apiFetch(`/api/admin/categories/${category.id}/image`, {
        method: "PUT", body: JSON.stringify({ image_file_id: imageId }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "categories"] }),
        queryClient.invalidateQueries({ queryKey: ["public"] }),
        queryClient.invalidateQueries({ queryKey: ["supplier", "products"] }),
      ]);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Impossible de modifier l'image.");
    } finally {
      setImageCategoryId(null);
    }
  };

  const handleAddCat = (e: FormEvent) => {
    e.preventDefault();
    createCatMutation.mutate();
  };

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
            Produits &amp; Catégories
          </h1>
          <RubberSegment
            items={[
              { value: "products", label: `Produits (${products.length})` },
              { value: "categories", label: `Catégories (${categories.length})` },
            ]}
            value={tab}
            onChange={(val) => setTab(val as "products" | "categories")}
            trackColor="#E2E8F0"
            thumbColor="#0C0600"
            textColor="#475569"
            activeTextColor="#FFFFFF"
            size="sm"
            radius={999}
            inset={3}
            equalSlots={false}
            aria-label="Onglets catalogue"
          />
        </div>

        {tab === "products" && (
          <>
            {pLoad && <Skeleton className="h-56 w-full" />}
            {pErr && (
              <ErrorState
                message="Impossible de charger les produits."
                onRetry={() => void refetchP()}
              />
            )}
            {products.length > 0 && (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-black/[0.06] bg-tint text-muted">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Produit</th>
                        <th className="px-4 py-3 font-semibold">Fournisseur</th>
                        <th className="px-4 py-3 font-semibold">Catégorie</th>
                        <th className="px-4 py-3 font-semibold">Tarif</th>
                        <th className="px-4 py-3 font-semibold">Statut</th>
                        <th className="px-4 py-3 font-semibold text-right">Modération</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {products.map((p) => (
                        <tr key={p.id} className="bg-white hover:bg-tint/50 transition-colors">
                          <td className="px-4 py-3 font-semibold text-[#0C0600]">{p.name}</td>
                          <td className="px-4 py-3 text-muted">{p.supplier_name}</td>
                          <td className="px-4 py-3 text-muted">{p.category_name}</td>
                          <td className="px-4 py-3 tabular-nums">
                            {p.unit_price
                              ? `${p.unit_price} MAD/${p.unit}${p.price_negotiable ? " · Négociable" : ""}`
                              : "Prix sur demande"}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={p.is_active ? "verified" : "error"}>
                              {p.is_active ? "Visible" : "Masqué"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                toggleProductMutation.mutate({
                                  id: p.id,
                                  is_active: !p.is_active,
                                })
                              }
                            >
                              {p.is_active ? "Masquer" : "Publier"}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}

        {tab === "categories" && (
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] items-start">
            <Card className="overflow-hidden">
              <div className="p-4 text-xs text-muted border-b border-black/[0.06]">
                Chaque image est utilisée automatiquement pour tous les produits de sa catégorie.
                {imageError && <p role="alert" className="mt-2 text-error">{imageError}</p>}
              </div>
              <div className="divide-y divide-black/[0.06] text-xs">
                {categories.map((c) => (
                  <div key={c.id} className="p-4 flex flex-wrap items-start gap-4">
                    <img src={c.image_url} alt={`Illustration de ${c.name_fr}`} className="h-24 w-28 rounded-xl bg-tint object-contain ring-1 ring-black/[0.06]" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[#0C0600]">
                        {c.name_fr}{" "}
                        <span className="font-mono font-normal text-muted">({c.slug})</span>
                      </div>
                      <div className="mt-1 text-muted">
                        Synonymes : {c.synonyms.join(", ") || "—"}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <label className="relative inline-flex cursor-pointer items-center rounded-lg border border-black/15 px-3 py-2 font-medium hover:bg-tint">
                          {imageCategoryId === c.id ? "Mise à jour…" : "Changer l'image"}
                          <input type="file" accept=".jpg,.jpeg,.png,.webp" aria-label={`Changer l'image de ${c.name_fr}`}
                            disabled={imageCategoryId !== null} className="absolute inset-0 w-full cursor-pointer opacity-0"
                            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void handleCategoryImage(c, file); }} />
                        </label>
                        {c.image_file_id && <Button size="sm" variant="ghost" disabled={imageCategoryId !== null} onClick={() => void handleCategoryImage(c, null)}>Image par défaut</Button>}
                      </div>
                    </div>
                    <Badge variant={c.is_active ? "verified" : "neutral"}>
                      {c.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader>
                <h2 className="font-heading text-sm font-bold text-[#0C0600]">
                  Nouvelle catégorie
                </h2>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddCat} className="space-y-3 text-xs">
                  <Input
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="Slug (ex: menuiserie-alu)"
                  />
                  <Input
                    required
                    value={nameFr}
                    onChange={(e) => setNameFr(e.target.value)}
                    placeholder="Nom FR (ex: Menuiserie aluminium)"
                  />
                  <Input
                    value={synonymsText}
                    onChange={(e) => setSynonymsText(e.target.value)}
                    placeholder="Synonymes FR/Darija séparés par virgules"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    className="w-full"
                    disabled={createCatMutation.isPending}
                  >
                    Créer la catégorie
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
