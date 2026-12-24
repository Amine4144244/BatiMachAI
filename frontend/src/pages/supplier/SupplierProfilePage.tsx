import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, ImagePlus, Plus, RotateCcw, Save, Trash2, Upload, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { MOROCCAN_CITIES } from "@/types/moroccan-cities";
import {
  DELIVERY_CONDITION_OPTIONS,
  EMPTY_COMMERCIAL_TERMS,
  RETURN_CONDITION_OPTIONS,
  RETURN_POLICY_OPTIONS,
  RETURN_WINDOW_OPTIONS,
  type CommercialTerms,
  type ReturnPolicyType,
} from "@/types/commercial";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { SupplierLocationCard } from "@/components/supplier/SupplierLocationCard";
import { BuildingPhotosCard } from "@/components/supplier/BuildingPhotosCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";

interface ZoneItem {
  city: string;
  region: string;
  delivery_available: boolean;
  estimated_delay_days: number | null;
  min_order_note: string | null;
}

interface ProfileData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  supplier_type: string;
  city: string;
  region: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_file_id: string | null;
  logo_url: string | null;
  building_image_file_id: string | null;
  building_image_url: string | null;
  verification_status: string;
  verification_notes: string | null;
  payment_terms: string | null;
  business_hours: string | null;
  commercial_terms?: CommercialTerms | null;
  delivery_zones: ZoneItem[];
  documents: {
    id: string;
    doc_type: string;
    status: string;
    original_filename: string;
    download_url: string;
  }[];
}

export function SupplierProfilePage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "profile"],
    queryFn: () => apiFetch<ProfileData>("/api/supplier/profile"),
  });

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [supplierType, setSupplierType] = useState("grossiste");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [businessHours, setBusinessHours] = useState("");
  const [commercialTerms, setCommercialTerms] = useState<CommercialTerms>(EMPTY_COMMERCIAL_TERMS);
  const [zones, setZones] = useState<ZoneItem[]>([]);
  const [logoFileId, setLogoFileId] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [buildingImageFileId, setBuildingImageFileId] = useState<string | null>(null);
  const [buildingImageUrl, setBuildingImageUrl] = useState<string | null>(null);
  const [uploadingBuildingImage, setUploadingBuildingImage] = useState(false);
  const [buildingImageError, setBuildingImageError] = useState<string | null>(null);
  const [docType, setDocType] = useState("rc");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setName(data.name);
    setDescription(data.description ?? "");
    setSupplierType(data.supplier_type);
    setCity(data.city);
    setRegion(data.region);
    setAddress(data.address ?? "");
    setPhone(data.phone ?? "");
    setEmail(data.email ?? "");
    setWebsite(data.website ?? "");
    setPaymentTerms(data.payment_terms ?? "");
    setBusinessHours(data.business_hours ?? "");
    setCommercialTerms({
      ...EMPTY_COMMERCIAL_TERMS,
      ...(data.commercial_terms ?? {}),
      return_conditions: data.commercial_terms?.return_conditions ?? [],
      delivery_conditions: data.commercial_terms?.delivery_conditions ?? [],
    });
    setZones(data.delivery_zones);
    setLogoFileId(data.logo_file_id);
    setLogoUrl(data.logo_url);
    setBuildingImageFileId(data.building_image_file_id);
    setBuildingImageUrl(data.building_image_url);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<ProfileData>("/api/supplier/profile", {
        method: "PUT",
        body: JSON.stringify({
          name,
          description: description || null,
          supplier_type: supplierType,
          city,
          region,
          address: address || null,
          phone: phone || null,
          email: email || null,
          website: website || null,
          payment_terms: paymentTerms || null,
          business_hours: businessHours || null,
          commercial_terms: commercialTerms,
          logo_file_id: logoFileId,
          building_image_file_id: buildingImageFileId,
          delivery_zones: zones.filter((z) => z.city.trim()),
        }),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["supplier", "profile"], updated);
      setLogoFileId(updated.logo_file_id);
      setLogoUrl(updated.logo_url);
      setBuildingImageFileId(updated.building_image_file_id);
      setBuildingImageUrl(updated.building_image_url);
      setSavedNotice("Profil, logo et zones de livraison enregistrés.");
    },
  });

  const handleUploadLogo = async (file: File) => {
    setLogoError(null);
    setSavedNotice(null);
    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("purpose", "supplier_logo");
      formData.append("file", file);
      const uploaded = await apiFetch<{ id: string; url: string }>("/api/files/upload", {
        method: "POST",
        body: formData,
      });
      setLogoFileId(uploaded.id);
      setLogoUrl(uploaded.url);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : "Échec du téléversement du logo.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUploadBuildingImage = async (file: File) => {
    setBuildingImageError(null);
    setUploadingBuildingImage(true);
    try {
      const formData = new FormData();
      formData.append("purpose", "supplier_building_cover");
      formData.append("file", file);
      const uploaded = await apiFetch<{ id: string; url: string }>("/api/files/upload", {
        method: "POST", body: formData,
      });
      setBuildingImageFileId(uploaded.id);
      setBuildingImageUrl(uploaded.url);
    } catch (err) {
      setBuildingImageError(err instanceof Error ? err.message : "Échec du téléversement de l’image.");
    } finally {
      setUploadingBuildingImage(false);
    }
  };

  const handleUploadDoc = async (file: File) => {
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("purpose", "supplier_doc");
      formData.append("file", file);
      const uploaded = await apiFetch<{ id: string }>("/api/files/upload", {
        method: "POST",
        body: formData,
      });
      await apiFetch("/api/supplier/documents", {
        method: "POST",
        body: JSON.stringify({ media_file_id: uploaded.id, doc_type: docType }),
      });
      await queryClient.invalidateQueries({ queryKey: ["supplier", "profile"] });
      setSavedNotice("Document justificatif envoyé pour vérification.");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Échec de l'envoi du document.");
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    saveMutation.mutate();
  };

  return (
    <SupplierLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
            Profil entreprise
          </h1>
          <p className="mt-1 text-sm text-muted">
            Mettez à jour vos coordonnées, zones de livraison et justificatifs officiels.
          </p>
        </div>

        {data && <SupplierLocationCard />}
        {data && <BuildingPhotosCard />}
        {isLoading && <Skeleton className="h-72 w-full" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}

        {data && (
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] items-start">
            <Card>
              <CardHeader>
                <h2 className="font-heading text-base font-bold text-[#0C0600]">
                  Informations générales &amp; Zones de livraison
                </h2>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Company Logo Upload */}
                  <div className="rounded-xl bg-tint p-3.5 ring-1 ring-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-black/[0.08]">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt={name || "Logo entreprise"}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[#0C0600] font-heading text-sm font-bold text-white">
                            {(name || "BM")
                              .split(" ")
                              .slice(0, 2)
                              .map((w) => w[0])
                              .join("")
                              .toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#0C0600]">
                          Logo de l&apos;entreprise
                        </div>
                        <p className="text-[11px] text-muted">
                          JPG, PNG ou WebP (max 10 Mo). Affiché sur votre fiche publique.
                        </p>
                        {logoError && (
                          <p className="text-[11px] font-medium text-error">{logoError}</p>
                        )}
                        {logoFileId !== data.logo_file_id && !logoError && (
                          <p className="text-[11px] font-medium text-[#EB7215]">
                            Modification en attente : cliquez sur « Enregistrer le profil ».
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCDCDC] bg-white px-3 text-xs font-medium text-ink hover:border-[#EB7215]/60 hover:bg-tint cursor-pointer transition-colors">
                        <ImagePlus className="h-3.5 w-3.5 text-[#EB7215]" />
                        <span>{uploadingLogo ? "Envoi..." : logoUrl ? "Changer" : "Téléverser"}</span>
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp"
                          disabled={uploadingLogo}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadLogo(f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {logoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setLogoFileId(null);
                            setLogoUrl(null);
                            setLogoError(null);
                          }}
                          aria-label="Retirer le logo"
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-muted hover:bg-white hover:text-error cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Retirer
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl bg-tint p-3.5 ring-1 ring-black/[0.06] space-y-3">
                    <div className="text-xs font-semibold text-[#0C0600]">Image publique de présentation</div>
                    <p className="text-[11px] text-muted">Affichée sur la carte et la fiche fournisseur. Les photos utilisées pour le modèle 3D restent privées.</p>
                    {buildingImageUrl && <img src={buildingImageUrl} alt="Aperçu du bâtiment" className="h-40 w-full rounded-lg object-cover" />}
                    <div className="flex items-center gap-3">
                      <label className="cursor-pointer rounded-lg border border-[#DCDCDC] bg-white px-3 py-2 text-xs">
                        {uploadingBuildingImage ? "Envoi..." : buildingImageUrl ? "Changer l’image" : "Ajouter une image"}
                        <input type="file" accept=".png,.jpg,.jpeg,.webp" disabled={uploadingBuildingImage} className="hidden"
                          onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleUploadBuildingImage(file); event.target.value = ""; }} />
                      </label>
                      {buildingImageUrl && <button type="button" className="text-xs text-error underline" onClick={() => { setBuildingImageFileId(null); setBuildingImageUrl(null); }}>Retirer</button>}
                    </div>
                    {buildingImageError && <p role="alert" className="text-xs text-error">{buildingImageError}</p>}
                    {buildingImageFileId !== data.building_image_file_id && <p className="text-xs text-[#EB7215]">Cliquez sur « Enregistrer le profil » pour publier ce changement.</p>}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Raison sociale *
                      </label>
                      <Input required value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">Type *</label>
                      <Select
                        value={supplierType}
                        onChange={(e) => setSupplierType(e.target.value)}
                      >
                        <option value="grossiste">Grossiste</option>
                        <option value="distributeur">Distributeur</option>
                        <option value="fabricant">Fabricant</option>
                        <option value="carriere">Carrière</option>
                        <option value="importateur">Importateur</option>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Description</label>
                    <Textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">Ville *</label>
                      <Select
                        defaultValue={city}
                        onChange={(e) => setCity(e.target.value)}
                      >
                        <option value="" disabled>
                          Sélectionner une ville
                        </option>
                        {MOROCCAN_CITIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">Région *</label>
                      <Input required value={region} onChange={(e) => setRegion(e.target.value)} />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">Téléphone</label>
                      <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">E-mail</label>
                      <Input value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Adresse</label>
                    <Input value={address} onChange={(e) => setAddress(e.target.value)} />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Conditions de paiement
                      </label>
                      <Input
                        value={paymentTerms}
                        onChange={(e) => setPaymentTerms(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Horaires d&apos;ouverture
                      </label>
                      <Input
                        value={businessHours}
                        onChange={(e) => setBusinessHours(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Commercial, Return & Delivery Terms */}
                  <div className="border-t border-black/[0.06] pt-4 space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink">
                        <RotateCcw className="h-3.5 w-3.5 text-[#EB7215]" aria-hidden="true" />
                        <span>Conditions commerciales, retours &amp; livraison</span>
                      </div>
                      <p className="text-xs text-muted">
                        Affichées sur votre profil public, jointes automatiquement à vos devis et
                        utilisées par l&apos;assistant IA pour éviter tout malentendu avant commande.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          Politique de retour
                        </label>
                        <Select
                          value={commercialTerms.return_policy ?? ""}
                          onChange={(e) =>
                            setCommercialTerms((prev) => ({
                              ...prev,
                              return_policy: (e.target.value || null) as ReturnPolicyType | null,
                            }))
                          }
                        >
                          <option value="">Non précisée</option>
                          {RETURN_POLICY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          Délai de retour / réclamation
                        </label>
                        <Select
                          value={
                            commercialTerms.return_window_days === null
                              ? ""
                              : String(commercialTerms.return_window_days)
                          }
                          onChange={(e) =>
                            setCommercialTerms((prev) => ({
                              ...prev,
                              return_window_days:
                                e.target.value === "" ? null : Number(e.target.value),
                            }))
                          }
                        >
                          {RETURN_WINDOW_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-ink mb-2">
                        Conditions de retour (chourout)
                      </span>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {RETURN_CONDITION_OPTIONS.map((opt) => {
                          const checked = commercialTerms.return_conditions.includes(opt.key);
                          return (
                            <label
                              key={opt.key}
                              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                                checked
                                  ? "border-[#EB7215]/60 bg-[#FDF1E8]/60 text-ink font-medium"
                                  : "border-black/[0.08] bg-tint/60 text-ink/80 hover:border-black/20"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setCommercialTerms((prev) => ({
                                    ...prev,
                                    return_conditions: checked
                                      ? prev.return_conditions.filter((k) => k !== opt.key)
                                      : [...prev.return_conditions, opt.key],
                                  }))
                                }
                                className="mt-0.5 accent-[#EB7215]"
                              />
                              <span>{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Restrictions spécifiques sur les retours
                      </label>
                      <Textarea
                        rows={2}
                        value={commercialTerms.return_restrictions ?? ""}
                        onChange={(e) =>
                          setCommercialTerms((prev) => ({
                            ...prev,
                            return_restrictions: e.target.value || null,
                          }))
                        }
                        placeholder="Ex. : Hors produits en vrac (sable, gravier), sacs de ciment ouverts ou fer coupé sur mesure."
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-ink mb-2">
                        Conditions de livraison &amp; déchargement
                      </span>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {DELIVERY_CONDITION_OPTIONS.map((opt) => {
                          const checked = commercialTerms.delivery_conditions.includes(opt.key);
                          return (
                            <label
                              key={opt.key}
                              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                                checked
                                  ? "border-[#EB7215]/60 bg-[#FDF1E8]/60 text-ink font-medium"
                                  : "border-black/[0.08] bg-tint/60 text-ink/80 hover:border-black/20"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setCommercialTerms((prev) => ({
                                    ...prev,
                                    delivery_conditions: checked
                                      ? prev.delivery_conditions.filter((k) => k !== opt.key)
                                      : [...prev.delivery_conditions, opt.key],
                                  }))
                                }
                                className="mt-0.5 accent-[#EB7215]"
                              />
                              <span>{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Précisions sur la livraison
                      </label>
                      <Textarea
                        rows={2}
                        value={commercialTerms.delivery_notes ?? ""}
                        onChange={(e) =>
                          setCommercialTerms((prev) => ({
                            ...prev,
                            delivery_notes: e.target.value || null,
                          }))
                        }
                        placeholder="Ex. : Accès camion 15T requis, prévenir 24h avant pour rendez-vous chantier."
                      />
                    </div>
                  </div>

                  {/* Delivery Zones */}
                  <div className="border-t border-black/[0.06] pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-muted">
                        Zones de livraison ({zones.length})
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setZones((prev) => [
                            ...prev,
                            {
                              city: "",
                              region: region || "Casablanca-Settat",
                              delivery_available: true,
                              estimated_delay_days: 1,
                              min_order_note: null,
                            },
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Ajouter une zone
                      </Button>
                    </div>

                    {zones.map((z, idx) => (
                      <div
                        key={idx}
                        className="grid gap-2 sm:grid-cols-[1fr_1fr_90px_auto] items-center rounded-xl bg-tint p-2.5 ring-1 ring-black/[0.06]"
                      >
                        <Input
                          value={z.city}
                          onChange={(e) =>
                            setZones((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, city: e.target.value } : row,
                              ),
                            )
                          }
                          placeholder="Ville"
                          className="h-8 text-xs bg-white"
                        />
                        <Input
                          value={z.region}
                          onChange={(e) =>
                            setZones((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, region: e.target.value } : row,
                              ),
                            )
                          }
                          placeholder="Région"
                          className="h-8 text-xs bg-white"
                        />
                        <Input
                          type="number"
                          value={z.estimated_delay_days ?? ""}
                          onChange={(e) =>
                            setZones((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      estimated_delay_days: e.target.value
                                        ? Number(e.target.value)
                                        : null,
                                    }
                                  : row,
                              ),
                            )
                          }
                          placeholder="Délai (j)"
                          className="h-8 text-xs bg-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setZones((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Supprimer la zone"
                          className="p-1.5 text-muted hover:text-error cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {savedNotice && (
                    <p className="text-xs font-medium text-success">{savedNotice}</p>
                  )}
                  {saveMutation.isError && (
                    <p role="alert" className="text-xs font-medium text-error">
                      {saveMutation.error instanceof Error
                        ? saveMutation.error.message
                        : "Impossible d'enregistrer le profil."}
                    </p>
                  )}

                  <Button type="submit" variant="primary" disabled={saveMutation.isPending}>
                    <Save className="h-4 w-4" />
                    {saveMutation.isPending ? "Enregistrement..." : "Enregistrer le profil"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Verification Documents */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <h2 className="font-heading text-base font-bold text-[#0C0600]">
                    Documents de vérification
                  </h2>
                  <Badge variant={data.verification_status === "verified" ? "verified" : "pending"}>
                    {data.verification_status}
                  </Badge>
                </div>
                {data.verification_notes && (
                  <p className="text-xs text-warning mt-1">{data.verification_notes}</p>
                )}
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="space-y-2">
                  <label className="block font-medium text-ink">Type de document</label>
                  <Select value={docType} onChange={(e) => setDocType(e.target.value)}>
                    <option value="rc">Registre de Commerce (RC)</option>
                    <option value="ice">Identifiant Commun de l&apos;Entreprise (ICE)</option>
                    <option value="patente">Patente</option>
                    <option value="autre">Autre justificatif</option>
                  </Select>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-black/20 bg-tint px-4 py-4 font-medium text-ink hover:border-[#EB7215] cursor-pointer transition-colors">
                    <Upload className="h-4 w-4 text-[#EB7215]" />
                    <span>Déposer un PDF ou image (max 10 Mo)</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadDoc(f);
                      }}
                    />
                  </label>
                  {uploadError && <p className="text-error font-medium">{uploadError}</p>}
                </div>

                <div className="divide-y divide-black/[0.06] border-t border-black/[0.06] pt-2">
                  {data.documents.length === 0 ? (
                    <p className="py-2 text-muted">Aucun document déposé.</p>
                  ) : (
                    data.documents.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between py-2.5">
                        <div className="flex items-center gap-2 truncate">
                          <FileText className="h-4 w-4 shrink-0 text-[#EB7215]" />
                          <div className="truncate">
                            <div className="font-medium text-ink truncate">
                              {doc.original_filename}
                            </div>
                            <div className="font-mono uppercase text-[10px] text-muted">
                              {doc.doc_type}
                            </div>
                          </div>
                        </div>
                        <Badge variant={doc.status === "approved" ? "verified" : "neutral"}>
                          {doc.status}
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </SupplierLayout>
  );
}
