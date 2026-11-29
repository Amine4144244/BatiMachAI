import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Package, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch, type CategoryPublic } from "@/lib/api";

interface SupplierProduct {
  id: string;
  category_slug: string;
  category_name: string;
  name: string;
  description: string | null;
  specifications: Record<string, string | number | boolean>;
  unit: string;
  min_order_qty: string;
  price_confirmed: boolean;
  unit_price: string | null;
  currency: string;
  availability_status: "in_stock" | "on_order" | "out_of_stock" | "unconfirmed";
  image_file_id: string | null;
  image_url: string | null;
  updated_at: string;
}

export function SupplierProductsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [categorySlug, setCategorySlug] = useState("ciment-beton");
  const [unit, setUnit] = useState("sac 50 kg");
  const [minOrderQty, setMinOrderQty] = useState("1");
  const [priceConfirmed, setPriceConfirmed] = useState(false);
  const [unitPrice, setUnitPrice] = useState("");
  const [availabilityStatus, setAvailabilityStatus] =
    useState<SupplierProduct["availability_status"]>("in_stock");
  const [description, setDescription] = useState("");
  const [specKeyVal, setSpecKeyVal] = useState("");
  const [imageFileId, setImageFileId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const { data: products = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "products"],
    queryFn: () => apiFetch<SupplierProduct[]>("/api/supplier/products"),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["public", "categories"],
    queryFn: () => apiFetch<CategoryPublic[]>("/api/public/categories"),
  });

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCategorySlug("ciment-beton");
    setUnit("sac 50 kg");
    setMinOrderQty("1");
    setPriceConfirmed(false);
    setUnitPrice("");
    setAvailabilityStatus("in_stock");
    setDescription("");
    setSpecKeyVal("");
    setImageFileId(null);
    setImageUrl(null);
    setImageError(null);
  };

  const openEdit = (p: SupplierProduct) => {
    setEditingId(p.id);
    setName(p.name);
    setCategorySlug(p.category_slug);
    setUnit(p.unit);
    setMinOrderQty(String(p.min_order_qty));
    setPriceConfirmed(p.price_confirmed);
    setUnitPrice(p.unit_price ? String(p.unit_price) : "");
    setAvailabilityStatus(p.availability_status);
    setDescription(p.description ?? "");
    setSpecKeyVal(
      Object.entries(p.specifications || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(", "),
    );
    setImageFileId(p.image_file_id);
    setImageUrl(p.image_url);
    setImageError(null);
    setFormOpen(true);
  };

  const handleUploadProductImage = async (file: File) => {
    setImageError(null);
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("purpose", "product_image");
      formData.append("file", file);
      const uploaded = await apiFetch<{ id: string; url: string }>("/api/files/upload", {
        method: "POST",
        body: formData,
      });
      setImageFileId(uploaded.id);
      setImageUrl(uploaded.url);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Échec du téléversement de l'image.");
    } finally {
      setUploadingImage(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const specifications: Record<string, string> = {};
      for (const pair of specKeyVal.split(",")) {
        const [k, ...rest] = pair.split(":");
        if (k && rest.length > 0) {
          specifications[k.trim()] = rest.join(":").trim();
        }
      }
      const payload = {
        category_slug: categorySlug,
        name,
        description: description || null,
        specifications,
        unit,
        min_order_qty: Number(minOrderQty) || 1,
        price_confirmed: priceConfirmed,
        unit_price: priceConfirmed && unitPrice ? Number(unitPrice) : null,
        availability_status: availabilityStatus,
        image_file_id: imageFileId,
        is_active: true,
      };
      if (editingId) {
        return apiFetch(`/api/supplier/products/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }
      return apiFetch("/api/supplier/products", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supplier", "products"] });
      await queryClient.invalidateQueries({ queryKey: ["supplier", "overview"] });
      setFormOpen(false);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/supplier/products/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supplier", "products"] });
    },
  });

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <SupplierLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
              Catalogue produits
            </h1>
            <p className="mt-1 text-sm text-muted">
              Gérez vos matériaux, spécifications, quantités minimales et tarifs.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              resetForm();
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Ajouter un produit
          </Button>
        </div>

        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrer par nom de produit..."
          className="max-w-sm"
        />

        {isLoading && <Skeleton className="h-64 w-full" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}

        {deleteMutation.isError && (
          <p role="alert" className="text-xs font-medium text-error">
            {deleteMutation.error instanceof Error
              ? deleteMutation.error.message
              : "Impossible de supprimer le produit."}
          </p>
        )}

        {!isLoading && filtered.length === 0 && (
          <EmptyState
            title="Aucun produit dans votre catalogue"
            description="Ajoutez vos matériaux pour apparaître dans les résultats de recherche de BatiMatch AI."
          />
        )}

        {filtered.length > 0 && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/[0.06] bg-tint text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Produit</th>
                    <th className="px-4 py-3 font-semibold">Catégorie</th>
                    <th className="px-4 py-3 font-semibold">Unité</th>
                    <th className="px-4 py-3 font-semibold">Tarif</th>
                    <th className="px-4 py-3 font-semibold">Disponibilité</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {filtered.map((p) => (
                    <tr key={p.id} className="bg-white hover:bg-tint/50 transition-colors">
                      <td className="px-4 py-3 font-semibold text-[#0C0600]">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-tint ring-1 ring-black/[0.06]">
                            {p.image_url ? (
                              <img
                                src={p.image_url}
                                alt={p.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Package className="h-4 w-4 text-[#EB7215]" />
                            )}
                          </div>
                          <span>{p.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted">{p.category_name}</td>
                      <td className="px-4 py-3 text-muted">
                        {p.unit} (min. {p.min_order_qty})
                      </td>
                      <td className="px-4 py-3 font-medium tabular-nums text-[#0C0600]">
                        {p.price_confirmed && p.unit_price
                          ? `${p.unit_price} ${p.currency}`
                          : "Prix sur demande"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.availability_status === "in_stock" ? "verified" : "neutral"}>
                          {p.availability_status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(p)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void deleteMutation.mutate(p.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-error" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0C0600]/45 backdrop-blur-xs"
            onClick={() => setFormOpen(false)}
          />
          <Card className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-heading text-lg font-bold text-[#0C0600]">
                  {editingId ? "Modifier le produit" : "Nouveau produit"}
                </h2>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  aria-label="Fermer"
                  className="rounded-lg p-1 text-muted hover:bg-tint hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Nom du produit *
                  </label>
                  <Input required value={name} onChange={(e) => setName(e.target.value)} />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Catégorie *
                    </label>
                    <Select
                      value={categorySlug}
                      onChange={(e) => setCategorySlug(e.target.value)}
                    >
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name_fr}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Disponibilité
                    </label>
                    <Select
                      value={availabilityStatus}
                      onChange={(e) =>
                        setAvailabilityStatus(
                          e.target.value as SupplierProduct["availability_status"],
                        )
                      }
                    >
                      <option value="in_stock">En stock</option>
                      <option value="on_order">Sur commande</option>
                      <option value="out_of_stock">Rupture</option>
                      <option value="unconfirmed">À confirmer</option>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Unité *</label>
                    <Input required value={unit} onChange={(e) => setUnit(e.target.value)} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Quantité min. *
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      required
                      value={minOrderQty}
                      onChange={(e) => setMinOrderQty(e.target.value)}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-tint p-3 space-y-2.5 ring-1 ring-black/[0.06]">
                  <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={priceConfirmed}
                      onChange={(e) => setPriceConfirmed(e.target.checked)}
                      className="h-4 w-4 accent-[#F97316]"
                    />
                    Afficher un tarif unitaire confirmé (sinon « Prix sur demande »)
                  </label>
                  {priceConfirmed && (
                    <Input
                      type="number"
                      step="0.01"
                      required
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value)}
                      placeholder="Prix unitaire en MAD"
                      className="bg-white tabular-nums"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Spécifications (ex: classe: CPJ 45, norme: NM 10.1.004)
                  </label>
                  <Input
                    value={specKeyVal}
                    onChange={(e) => setSpecKeyVal(e.target.value)}
                    placeholder="classe: CPJ 45, conditionnement: Sac 50 kg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Description</label>
                  <Textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                {/* Product Image Upload */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-ink">
                    Image du produit (optionnel)
                  </label>
                  {imageUrl ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-tint p-2.5 ring-1 ring-black/[0.06]">
                      <div className="flex items-center gap-3">
                        <img
                          src={imageUrl}
                          alt={name || "Aperçu produit"}
                          className="h-14 w-14 rounded-lg object-cover ring-1 ring-black/[0.08]"
                        />
                        <span className="text-xs text-muted">Image prête</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCDCDC] bg-white px-2.5 text-xs font-medium text-ink hover:border-[#EB7215]/60 cursor-pointer">
                          <span>{uploadingImage ? "Envoi..." : "Changer"}</span>
                          <input
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp"
                            disabled={uploadingImage}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadProductImage(f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setImageFileId(null);
                            setImageUrl(null);
                            setImageError(null);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted hover:text-error cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-black/20 bg-tint px-4 py-4 text-xs font-medium text-ink hover:border-[#EB7215] cursor-pointer transition-colors">
                      <ImagePlus className="h-4 w-4 text-[#EB7215]" />
                      <span>
                        {uploadingImage
                          ? "Téléversement en cours..."
                          : "Ajouter une photo produit (JPG, PNG, WebP — max 10 Mo)"}
                      </span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        disabled={uploadingImage}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadProductImage(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}
                  {imageError && <p className="text-xs font-medium text-error">{imageError}</p>}
                </div>

                {saveMutation.isError && (
                  <p role="alert" className="text-xs font-medium text-error">
                    {saveMutation.error instanceof Error
                      ? saveMutation.error.message
                      : "Impossible d'enregistrer le produit."}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={saveMutation.isPending || uploadingImage}
                >
                  {saveMutation.isPending ? "Enregistrement..." : "Enregistrer"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </SupplierLayout>
  );
}
