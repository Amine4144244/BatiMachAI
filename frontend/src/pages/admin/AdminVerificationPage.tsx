import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, FileText, HelpCircle, X } from "lucide-react";
import { useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch, getStoredAccessToken } from "@/lib/api";

interface VerificationSupplier {
  supplier_id: string;
  name: string;
  slug: string;
  city: string;
  region: string;
  supplier_type: string;
  email: string | null;
  phone: string | null;
  verification_status: string;
  verification_notes: string | null;
  documents: {
    id: string;
    doc_type: string;
    status: string;
    original_filename: string;
    download_url: string;
  }[];
}
interface PendingLocation {
  supplier_id: string; name: string; slug: string; city: string; region: string;
  latitude: number; longitude: number; precision: "exact" | "approximate"; label: string;
}

export function AdminVerificationPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [notesBySupplier, setNotesBySupplier] = useState<Record<string, string>>({});

  const path = statusFilter
    ? `/api/admin/verification-queue?status=${encodeURIComponent(statusFilter)}`
    : "/api/admin/verification-queue";

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "verification", statusFilter],
    queryFn: () => apiFetch<VerificationSupplier[]>(path),
  });
  const locations = useQuery({ queryKey: ["admin", "supplier-locations"],
    queryFn: () => apiFetch<PendingLocation[]>("/api/admin/supplier-locations") });

  const verifyMutation = useMutation({
    mutationFn: (vars: {
      supplierId: string;
      action: "approve" | "reject" | "needs_info";
      note?: string;
    }) =>
      apiFetch(`/api/admin/suppliers/${vars.supplierId}/verify`, {
        method: "POST",
        body: JSON.stringify({ action: vars.action, note: vars.note || null }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "verification"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
  });
  const locationReview = useMutation({
    mutationFn: (vars: { supplierId: string; action: "approve" | "reject"; note?: string }) =>
      apiFetch(`/api/admin/suppliers/${vars.supplierId}/location-review`, {
        method: "POST", body: JSON.stringify({ action: vars.action, note: vars.note || null }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin", "supplier-locations"] }),
  });

  const openAuthenticatedDocument = async (url: string, filename: string) => {
    const token = getStoredAccessToken();
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.target = "_blank";
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="space-y-3" aria-labelledby="location-review-title">
          <div>
            <h2 id="location-review-title" className="font-heading text-xl font-bold text-[#0C0600]">Localisations à valider</h2>
            <p className="mt-1 text-xs text-muted">Cette décision est séparée de la vérification de l’entreprise. Les coordonnées restent privées jusqu’à approbation.</p>
          </div>
          {locations.isLoading && <Skeleton className="h-20 w-full" />}
          {locations.isError && <ErrorState message="Impossible de charger les localisations." onRetry={() => void locations.refetch()} />}
          {!locations.isLoading && !locations.isError && locations.data?.length === 0 && <p className="rounded-xl bg-tint p-4 text-sm text-muted">Aucune localisation en attente.</p>}
          {locations.data?.map((location) => <Card key={location.supplier_id}>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <p className="font-semibold">{location.name} · {location.city}, {location.region}</p>
                <p className="mt-1 text-xs text-muted">{location.label} · Pin {location.precision === "approximate" ? "approximatif" : "précis"} · {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</p>
                <a className="mt-1 inline-block text-xs text-[#A7510F] underline" href={`/suppliers/${location.slug}`} target="_blank" rel="noreferrer">Ouvrir le profil public</a>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="primary" disabled={locationReview.isPending} onClick={() => locationReview.mutate({ supplierId: location.supplier_id, action: "approve" })}><Check className="h-3.5 w-3.5" />Approuver le pin</Button>
                <Button size="sm" variant="outline" disabled={locationReview.isPending} onClick={() => {
                  const note = window.prompt("Motif du refus (obligatoire)");
                  if (note?.trim()) locationReview.mutate({ supplierId: location.supplier_id, action: "reject", note });
                }}><X className="h-3.5 w-3.5" />Refuser</Button>
              </div>
            </CardContent>
          </Card>)}
          {locationReview.isError && <p role="alert" className="text-sm text-error">{locationReview.error instanceof Error ? locationReview.error.message : "Échec de la décision."}</p>}
        </section>
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
            File de vérification fournisseurs
          </h1>
          <p className="mt-1 text-xs text-muted">
            Examinez les justificatifs (RC, ICE, patente) et validez les comptes professionnels.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "", label: "À traiter" },
            { id: "verified", label: "Approuvés" },
            { id: "rejected", label: "Refusés" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                statusFilter === f.id
                  ? "bg-[#0C0600] text-white"
                  : "bg-white text-muted ring-1 ring-black/[0.08] hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {isLoading && <Skeleton className="h-56 w-full" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}
        {!isLoading && data.length === 0 && (
          <EmptyState
            title="Aucun dossier dans cette vue"
            description="Tous les dossiers fournisseurs de cette catégorie ont été traités."
          />
        )}

        <div className="space-y-4">
          {data.map((item) => (
            <Card key={item.supplier_id}>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading text-base font-bold text-[#0C0600]">
                      {item.name}
                    </h2>
                    <Badge
                      variant={
                        item.verification_status === "verified"
                          ? "verified"
                          : item.verification_status === "rejected"
                            ? "error"
                            : "pending"
                      }
                    >
                      {item.verification_status}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    {item.city}, {item.region} • {item.supplier_type} • {item.email} •{" "}
                    {item.phone}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 text-xs">
                <div>
                  <div className="font-semibold text-ink mb-2">
                    Justificatifs soumis ({item.documents.length})
                  </div>
                  {item.documents.length === 0 ? (
                    <p className="text-muted">Aucun document joint pour le moment.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {item.documents.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() =>
                            void openAuthenticatedDocument(doc.download_url, doc.original_filename)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-tint px-3 py-1.5 font-medium text-ink ring-1 ring-black/[0.08] hover:ring-[#EB7215] cursor-pointer transition-colors"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#EB7215]" />
                          <span className="font-mono uppercase">{doc.doc_type}</span> :{" "}
                          {doc.original_filename}
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-black/[0.06]">
                  <Input
                    value={notesBySupplier[item.supplier_id] ?? item.verification_notes ?? ""}
                    onChange={(e) =>
                      setNotesBySupplier((prev) => ({
                        ...prev,
                        [item.supplier_id]: e.target.value,
                      }))
                    }
                    placeholder="Commentaire de décision (optionnel)..."
                    className="h-9 text-xs flex-1"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate({
                          supplierId: item.supplier_id,
                          action: "approve",
                          note: notesBySupplier[item.supplier_id],
                        })
                      }
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approuver
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate({
                          supplierId: item.supplier_id,
                          action: "needs_info",
                          note: notesBySupplier[item.supplier_id],
                        })
                      }
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      Précisions
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate({
                          supplierId: item.supplier_id,
                          action: "reject",
                          note: notesBySupplier[item.supplier_id],
                        })
                      }
                    >
                      <X className="h-3.5 w-3.5" />
                      Refuser
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
