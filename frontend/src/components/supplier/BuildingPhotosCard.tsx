import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";

const views = [
  ["front", "Façade principale", "Cadrez toute la façade et l’entrée."],
  ["left", "Côté gauche", "Photographiez le côté gauche depuis un accès sûr."],
  ["right", "Côté droit", "Gardez une partie de la façade visible."],
  ["rear", "Arrière du bâtiment", "Uniquement si cet espace est accessible sans risque."],
  ["angle_left", "Angle avant gauche", "Incluez la façade et le côté gauche."],
  ["angle_right", "Angle avant droit", "Incluez la façade et le côté droit."],
] as const;
type View = typeof views[number][0];
interface Photo { id: string; media_file_id: string; view: View; position: number; download_url: string }
interface Collection { photos: Photo[]; consent_at: string | null; ready_for_generation: boolean }
interface BuildingModel { id: string; status: string; attempts: number; error_code: string | null; review_note: string | null; preview_url: string | null; public_url: string | null }
const path = "/api/supplier/building-photos";

function PrivatePhoto({ photo, label }: { photo: Photo; label: string }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    const controller = new AbortController();
    void apiFetch<Blob>(photo.download_url, { responseType: "blob", signal: controller.signal }).then((blob) => {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [photo.download_url]);
  return url ? <img src={url} alt={label} className="h-36 w-full rounded-lg object-cover" /> : <p className="flex h-36 items-center justify-center bg-tint rounded-lg text-xs text-muted" role="status">{failed ? "Aperçu indisponible" : "Chargement de la photo…"}</p>;
}

export function BuildingPhotosCard() {
  const { user } = useAuth();
  const queryKey = ["supplier", "building-photos", user?.id];
  const client = useQueryClient();
  const query = useQuery({ queryKey, queryFn: () => apiFetch<Collection>(path), enabled: user?.role === "supplier" });
  const modelsKey = ["supplier", "building-models", user?.id];
  const models = useQuery({ queryKey: modelsKey, queryFn: () => apiFetch<BuildingModel[]>("/api/supplier/building-models"), enabled: user?.role === "supplier", refetchInterval: (q) => q.state.data?.some((model) => ["queued", "processing"].includes(model.status)) ? 5000 : false });
  const [size, setSize] = useState({ width_m: 18, depth_m: 24, height_m: 6.5, accent: "orange", front_style: "storefront", sign_text: "", front_bearing_deg: 0 });
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState("");
  const [localError, setLocalError] = useState("");
  const mutation = useMutation({
    mutationFn: async (action: { type: "upload"; view: View; file: File } | { type: "delete"; view: View } | { type: "consent" } | { type: "withdraw" }) => {
      if (action.type === "upload") {
        const form = new FormData(); form.append("file", action.file);
        return apiFetch<Collection>(`${path}/${action.view}`, { method: "PUT", body: form });
      }
      if (action.type === "delete") return apiFetch<Collection>(`${path}/${action.view}`, { method: "DELETE" });
      if (action.type === "withdraw") return apiFetch<Collection>(path, { method: "DELETE" });
      return apiFetch<Collection>(`${path}/consent`, { method: "PUT", body: JSON.stringify({ consent: true }) });
    },
    onMutate: () => { setNotice(""); setLocalError(""); },
    onSuccess: (data, action) => {
      client.setQueryData(queryKey, data); setConsent(false);
      void client.invalidateQueries({ queryKey: modelsKey });
      setNotice(action.type === "withdraw" ? "Photos supprimées et consentement retiré." : action.type === "consent" ? "Votre autorisation est enregistrée. Vous pouvez demander un modèle approximatif ci-dessous." : "Progression enregistrée. Vous pouvez reprendre plus tard.");
    },
  });
  const generate = useMutation({
    mutationFn: () => apiFetch<BuildingModel>("/api/supplier/building-models", { method: "POST", body: JSON.stringify(size) }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: modelsKey }); setNotice("Demande enregistrée. Le modèle sera examiné avant publication."); },
  });
  const upload = (view: View, file?: File) => {
    if (!file || mutation.isPending) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setLocalError("Choisissez une image JPG, PNG ou WebP."); return; }
    mutation.mutate({ type: "upload", view, file });
  };
  return <Card>
    <CardHeader><h2 className="font-heading text-base font-bold">Photos de votre bâtiment</h2></CardHeader>
    <CardContent>
      <p className="text-sm text-muted mb-4">Ajoutez cinq ou six vues différentes pour préparer une représentation 3D approximative. Cette étape est facultative pour votre inscription. Vos photos restent privées, accessibles au propriétaire du compte et aux administrateurs.</p>
      <p className="text-xs text-muted mb-4">JPG, PNG ou WebP, jusqu’à 24 mégapixels et la limite de taille d’envoi configurée. Évitez les visages et plaques lisibles. Les métadonnées GPS sont supprimées. Ne prenez aucune photo depuis une zone dangereuse ou interdite.</p>
      {query.isLoading && <p role="status">Chargement des photos…</p>}
      {query.isError && <div><p role="alert">Impossible de charger les photos.</p><Button variant="outline" onClick={() => void query.refetch()}>Réessayer</Button></div>}
      {query.data && <div className="space-y-4">
        <p className="text-sm font-medium" role="status">{query.data.photos.length} / 6 photos enregistrées{query.data.ready_for_generation ? " · Autorisation enregistrée" : ""}</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {views.map(([view, title, hint]) => {
            const photo = query.data.photos.find((item) => item.view === view);
            return <div key={view} className="rounded-xl border border-black/10 p-3 space-y-2">
              <h3 className="text-sm font-medium">{title}</h3>
              {photo ? <PrivatePhoto key={photo.media_file_id} photo={photo} label={title} /> : <div className="h-36 flex items-center justify-center rounded-lg bg-tint text-xs text-muted">Vue à ajouter</div>}
              <p className="text-xs text-muted min-h-8">{hint}</p>
              <label className="block text-xs">{photo ? "Remplacer la photo" : "Ajouter une photo"}<input className="mt-1 block w-full text-xs" type="file" accept="image/jpeg,image/png,image/webp" disabled={mutation.isPending} onChange={(event) => { upload(view, event.target.files?.[0]); event.target.value = ""; }} /></label>
              {photo && <Button size="sm" type="button" variant="ghost" disabled={mutation.isPending} onClick={() => mutation.mutate({ type: "delete", view })}>Supprimer cette vue</Button>}
            </div>;
          })}
        </div>
        {!query.data.consent_at && <div className="space-y-3">
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} disabled={mutation.isPending || query.data.photos.length < 5} onChange={(event) => setConsent(event.target.checked)} className="mt-1" /><span>Je dispose des droits sur ces photos et j’autorise leur traitement pour créer une représentation 3D approximative de mon bâtiment, puis sa publication après validation. Les photos sources resteront privées. Je peux retirer cette autorisation et supprimer les photos à tout moment.</span></label>
          <Button type="button" disabled={!consent || query.data.photos.length < 5 || mutation.isPending} onClick={() => mutation.mutate({ type: "consent" })}>Enregistrer mon autorisation</Button>
          {query.data.photos.length < 5 && <p className="text-xs text-muted">Au moins cinq photos distinctes sont nécessaires pour confirmer cette autorisation.</p>}
        </div>}
        {query.data.photos.length > 0 && <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({ type: "withdraw" })}>Supprimer toutes les photos et retirer l’autorisation</Button>}
        {query.data.ready_for_generation && <div className="rounded-xl border border-black/10 p-4 space-y-3">
          <h3 className="font-heading text-sm font-bold">Modèle 3D approximatif</h3>
          <p className="text-xs text-muted">Indiquez des dimensions estimées, la façade et sa direction sur la carte. Vos photos servent de référence pour la validation humaine ; les dimensions ne sont pas déduites automatiquement des images.</p>
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {([ ["width_m", "Largeur (m)"], ["depth_m", "Profondeur (m)"], ["height_m", "Hauteur (m)"] ] as const).map(([field, label]) => <label key={field} className="text-xs">{label}<input type="number" min={field === "height_m" ? 3 : 5} max={field === "height_m" ? 30 : field === "width_m" ? 100 : 150} step="0.5" value={size[field]} onChange={(event) => setSize((s) => ({ ...s, [field]: Number(event.target.value) }))} className="mt-1 w-full rounded-lg border border-black/15 p-2" /></label>)}
            <label className="text-xs">Couleur d’accent<select value={size.accent} onChange={(event) => setSize((s) => ({ ...s, accent: event.target.value }))} className="mt-1 w-full rounded-lg border border-black/15 p-2"><option value="orange">Orange</option><option value="blue">Bleu</option><option value="green">Vert</option><option value="red">Rouge</option><option value="neutral">Neutre</option></select></label>
            <label className="text-xs">Façade<select value={size.front_style} onChange={(event) => setSize((s) => ({ ...s, front_style: event.target.value }))} className="mt-1 w-full rounded-lg border border-black/15 p-2"><option value="storefront">Vitrine simple</option><option value="warehouse">Entrepôt avec portes</option><option value="warehouse_showroom">Entrepôt à toit triangulaire, vitrine et enseigne</option></select></label>
            {size.front_style === "warehouse_showroom" && <label className="text-xs sm:col-span-2">Texte de l’enseigne<input type="text" maxLength={60} value={size.sign_text} onChange={(event) => setSize((s) => ({ ...s, sign_text: event.target.value }))} placeholder="Nom affiché sur la façade" className="mt-1 w-full rounded-lg border border-black/15 p-2" /></label>}
            <label className="text-xs">Direction de la façade (°)<input type="number" min="0" max="359" step="1" value={size.front_bearing_deg} onChange={(event) => setSize((s) => ({ ...s, front_bearing_deg: Number(event.target.value) }))} className="mt-1 w-full rounded-lg border border-black/15 p-2" /><span className="mt-1 block text-muted">0° nord, 90° est</span></label>
          </div>
          <Button type="button" disabled={generate.isPending || models.data?.some((model) => ["queued", "processing", "needs_review"].includes(model.status))} onClick={() => generate.mutate()}>Demander le modèle</Button>
          {generate.isError && <p role="alert" className="text-sm text-error">{generate.error instanceof Error ? generate.error.message : "Demande impossible."}</p>}
        </div>}
        {models.data?.[0] && <div className="text-xs text-muted space-y-1" role="status"><p>Dernier modèle : {({ queued: "en attente", processing: "en cours", needs_review: "en vérification", approved: "approuvé", rejected: "refusé", failed: "échec", superseded: "remplacé", withdrawn: "retiré" } as Record<string, string>)[models.data[0].status] ?? models.data[0].status}</p>{models.data[0].review_note && <p>Note : {models.data[0].review_note}</p>}{models.data[0].status === "failed" && <p>Une nouvelle demande peut être envoyée.</p>}</div>}
      </div>}
      {mutation.isPending && <p className="mt-3 text-sm text-muted" role="status">Enregistrement en cours…</p>}
      {(localError || mutation.isError) && <p className="mt-3 text-sm text-error" role="alert">{localError || (mutation.error instanceof Error ? mutation.error.message : "Échec de l’enregistrement.")}</p>}
      {notice && <p className="mt-3 text-sm text-muted" role="status">{notice}</p>}
    </CardContent>
  </Card>;
}
