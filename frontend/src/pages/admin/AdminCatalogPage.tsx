import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";

interface ProductRow {
  id: string;
  name: string;
  supplier_name: string;
  category_name: string;
  unit: string;
  price_confirmed: boolean;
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
}

export function AdminCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"products" | "categories">("products");
  const [slug, setSlug] = useState("");
  const [nameFr, setNameFr] = useState("");
  const [synonymsText, setSynonymsText] = useState("");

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

  const handleAddCat = (e: FormEvent) => {
    e.preventDefault();
    createCatMutation.mutate();
  };

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-bold text-navy">Produits &amp; Catégories</h1>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={tab === "products" ? "secondary" : "outline"}
              onClick={() => setTab("products")}
            >
              Produits ({products.length})
            </Button>
            <Button
              size="sm"
              variant={tab === "categories" ? "secondary" : "outline"}
              onClick={() => setTab("categories")}
            >
              Catégories ({categories.length})
            </Button>
          </div>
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
                    <thead className="border-b border-concrete bg-offwhite text-navy/75">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Produit</th>
                        <th className="px-4 py-3 font-semibold">Fournisseur</th>
                        <th className="px-4 py-3 font-semibold">Catégorie</th>
                        <th className="px-4 py-3 font-semibold">Tarif</th>
                        <th className="px-4 py-3 font-semibold">Statut</th>
                        <th className="px-4 py-3 font-semibold text-right">Modération</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-concrete">
                      {products.map((p) => (
                        <tr key={p.id} className="bg-white">
                          <td className="px-4 py-3 font-semibold text-navy">{p.name}</td>
                          <td className="px-4 py-3 text-navy/75">{p.supplier_name}</td>
                          <td className="px-4 py-3 text-navy/75">{p.category_name}</td>
                          <td className="px-4 py-3 tabular-nums">
                            {p.price_confirmed && p.unit_price
                              ? `${p.unit_price} MAD/${p.unit}`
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
              <div className="divide-y divide-concrete text-xs">
                {categories.map((c) => (
                  <div key={c.id} className="p-4 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-navy">
                        {c.name_fr}{" "}
                        <span className="font-normal text-navy/55">({c.slug})</span>
                      </div>
                      <div className="mt-1 text-navy/65">
                        Synonymes : {c.synonyms.join(", ") || "—"}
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
                <h2 className="font-heading text-sm font-bold text-navy">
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
