import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createElement, useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { apiFetch } from "@/lib/api";

interface BuildingModel {
  id: string; supplier_id: string; supplier_name: string; status: string;
  spec: { width_m: number; depth_m: number; height_m: number; accent: string; front_style: string };
  attempts: number; error_code: string | null; preview_url: string | null;
  photo_urls: string[]; created_at: string;
}

function PrivateAsset({ url, kind }: { url: string; kind: "image" | "model" }) {
  const [objectUrl, setObjectUrl] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    let localUrl = "";
    let cancelled = false;
    const controller = new AbortController();
    void apiFetch<Blob>(url, { responseType: "blob", signal: controller.signal }).then((blob) => {
      if (cancelled) return;
      localUrl = URL.createObjectURL(blob);
      setObjectUrl(localUrl);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; controller.abort(); if (localUrl) URL.revokeObjectURL(localUrl); };
  }, [url]);
  if (error) return <p className="text-xs text-error" role="alert">Aperçu indisponible.</p>;
  if (!objectUrl) return <p className="text-xs text-muted" role="status">Chargement de l’aperçu…</p>;
  if (kind === "image") return <img src={objectUrl} alt="Photo source privée" className="h-24 w-full rounded-lg object-cover" />;
  return <div>
    {createElement("model-viewer", { src: objectUrl, "camera-controls": "", "shadow-intensity": "1", alt: "Modèle 3D approximatif du fournisseur", style: { display: "block", width: "100%", height: 320, background: "#f1f3f5", borderRadius: 12 } })}
    <a href={objectUrl} download="building-model.glb" className="mt-2 inline-block text-xs text-[#EB7215] underline">Télécharger le GLB pour inspection</a>
  </div>;
}

export function AdminBuildingModelsPage() {
  const client = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const query = useQuery({ queryKey: ["admin", "building-models"], queryFn: () => apiFetch<BuildingModel[]>("/api/admin/building-models"), refetchInterval: (q) => q.state.data?.some((model) => ["queued", "processing"].includes(model.status)) ? 5000 : false });
  useEffect(() => { void import("@google/model-viewer"); }, []);
  const review = useMutation({
    mutationFn: (input: { id: string; action: "approve" | "reject" }) => apiFetch(`/api/admin/building-models/${input.id}/review`, { method: "POST", body: JSON.stringify({ action: input.action, note: notes[input.id] || null }) }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["admin", "building-models"] }); },
  });
  return <AdminLayout><div className="space-y-5">
    <div><h1 className="font-heading text-2xl font-bold">Modèles 3D à vérifier</h1><p className="mt-1 text-sm text-muted">Comparez le modèle approximatif aux photos privées. Vérifiez la forme, les ouvertures et les dimensions estimées avant publication.</p></div>
    {query.isLoading && <p role="status">Chargement des modèles…</p>}
    {query.isError && <div><p role="alert">Impossible de charger les modèles.</p><Button variant="outline" onClick={() => void query.refetch()}>Réessayer</Button></div>}
    {query.data?.length === 0 && <p className="text-sm text-muted">Aucun modèle en attente.</p>}
    {query.data?.map((model) => <Card key={model.id}><CardHeader><h2 className="font-heading font-bold">{model.supplier_name}</h2><p className="text-xs text-muted">{model.status} · {model.spec.width_m} × {model.spec.depth_m} × {model.spec.height_m} m estimés · {model.spec.front_style === "warehouse" ? "entrepôt" : "vitrine"} · accent {model.spec.accent}</p></CardHeader><CardContent className="space-y-4">
      {model.status === "needs_review" && model.preview_url && <PrivateAsset url={model.preview_url} kind="model" />}
      {model.status === "needs_review" && <div><h3 className="text-sm font-medium mb-2">Photos sources privées</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{model.photo_urls.map((url) => <PrivateAsset key={url} url={url} kind="image" />)}</div></div>}
      {model.status === "needs_review" && <div className="space-y-2"><label className="block text-xs">Note de vérification<textarea value={notes[model.id] ?? ""} onChange={(event) => setNotes((prev) => ({ ...prev, [model.id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-black/15 p-2" rows={2} maxLength={1000} placeholder="Motif obligatoire en cas de refus" /></label><label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={!!checked[model.id]} onChange={(event) => setChecked((prev) => ({ ...prev, [model.id]: event.target.checked }))} /><span>J’ai inspecté le GLB et les photos. Le modèle est une représentation approximative acceptable et ne révèle pas de détails privés.</span></label><div className="flex gap-2"><Button disabled={review.isPending || !checked[model.id]} onClick={() => review.mutate({ id: model.id, action: "approve" })}>Approuver le modèle</Button><Button variant="outline" disabled={review.isPending || !notes[model.id]?.trim()} onClick={() => review.mutate({ id: model.id, action: "reject" })}>Refuser</Button></div></div>}
      {model.status === "failed" && <p className="text-sm text-error">Génération échouée ({model.error_code || "erreur inconnue"}). Le fournisseur peut relancer une demande.</p>}
    </CardContent></Card>)}
    {review.isError && <p role="alert" className="text-sm text-error">{review.error instanceof Error ? review.error.message : "Décision impossible."}</p>}
  </div></AdminLayout>;
}
