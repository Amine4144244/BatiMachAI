import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Map as MapboxMap, Marker } from "mapbox-gl";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { apiFetch } from "@/lib/api";
import "mapbox-gl/dist/mapbox-gl.css";

interface LocationData {
  latitude: number | null;
  longitude: number | null;
  location_precision: "exact" | "approximate" | null;
  location_label: string | null;
  location_consent_at: string | null;
  location_review_status: string;
}
const labels: Record<string, string> = { unsubmitted: "Non renseignée", pending: "En attente de validation", approved: "Approuvée", rejected: "À corriger", withdrawn: "Consentement retiré" };

function LocationPicker({ latitude, longitude, onPick }: { latitude: number | null; longitude: number | null; onPick: (lat: number, lng: number) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const initialPoint = useRef({ latitude, longitude });
  initialPoint.current = { latitude, longitude };
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN ?? "").trim();
  useEffect(() => {
    if (!token.startsWith("pk.")) return;
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    const timeout = window.setTimeout(() => { if (!cancelled) setFailed(true); }, 20000);
    void import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (cancelled || !container.current) return;
      if (!mapboxgl.supported()) { setFailed(true); return; }
      const point = initialPoint.current;
      const hasPoint = point.latitude !== null && point.longitude !== null;
      const map = new mapboxgl.Map({ container: container.current, accessToken: token, style: "mapbox://styles/mapbox/streets-v12", center: hasPoint ? [point.longitude!, point.latitude!] : [-7.5, 31.5], zoom: hasPoint ? 15 : 4.8, cooperativeGestures: true, respectPrefersReducedMotion: true });
      mapRef.current = map;
      map.addControl(new mapboxgl.NavigationControl());
      map.on("load", () => { window.clearTimeout(timeout); if (!cancelled) setReady(true); });
      map.on("error", () => { if (!cancelled) setFailed(true); });
      map.getCanvas().addEventListener("webglcontextlost", () => { if (!cancelled) setFailed(true); });
      map.on("click", ({ lngLat }) => onPickRef.current(lngLat.lat, lngLat.wrap().lng));
      const marker = new mapboxgl.Marker({ draggable: true, color: "#EB7215" });
      marker.on("dragend", () => { const point = marker.getLngLat().wrap(); onPickRef.current(point.lat, point.lng); });
      markerRef.current = marker;
      observer = new ResizeObserver(() => map.resize());
      observer.observe(container.current);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; window.clearTimeout(timeout); observer?.disconnect(); markerRef.current?.remove(); mapRef.current?.remove(); markerRef.current = null; mapRef.current = null; };
  }, [token]);
  useEffect(() => {
    if (!ready || !mapRef.current || !markerRef.current) return;
    if (latitude === null || longitude === null) { markerRef.current.remove(); return; }
    markerRef.current.setLngLat([longitude, latitude]).addTo(mapRef.current);
    mapRef.current.jumpTo({ center: [longitude, latitude] });
  }, [latitude, longitude, ready]);
  return <div>
    <p className="text-xs text-muted mb-2">Cliquez sur votre bâtiment, puis déplacez le repère pour confirmer sa position. Vous pouvez aussi saisir les coordonnées ci-dessous.</p>
    <div className="relative h-80 rounded-xl overflow-hidden bg-tint">
      <div ref={container} className={`absolute inset-0 ${!ready || failed ? "invisible" : ""}`} role="region" aria-label="Choisir la localisation de l’entreprise" />
      {(!token.startsWith("pk.") || failed || !ready) && <p role="status" className="absolute inset-0 flex items-center justify-center text-center p-6 text-sm text-muted">{!token.startsWith("pk.") || failed ? "Carte indisponible. Saisissez les coordonnées de votre emplacement ci-dessous." : "Chargement de la carte…"}</p>}
    </div>
  </div>;
}

export function SupplierLocationCard() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["supplier", "location"], queryFn: () => apiFetch<LocationData>("/api/supplier/location") });
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [label, setLabel] = useState("");
  const [precision, setPrecision] = useState("exact");
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState("");
  const [localError, setLocalError] = useState("");
  useEffect(() => {
    if (!query.data) return;
    setLat(query.data.latitude?.toString() ?? ""); setLng(query.data.longitude?.toString() ?? "");
    setLabel(query.data.location_label ?? ""); setPrecision(query.data.location_precision ?? "exact"); setConsent(false);
  }, [query.data]);
  const mutation = useMutation({
    mutationFn: (withdraw: boolean) => apiFetch<LocationData>("/api/supplier/location", withdraw ? { method: "DELETE" } : { method: "PUT", body: JSON.stringify({ latitude: Number(lat), longitude: Number(lng), location_label: label.trim(), location_precision: precision, consent }) }),
    onSuccess: (data, withdraw) => { queryClient.setQueryData(["supplier", "location"], data); setConsent(false); setNotice(withdraw ? "Consentement retiré et coordonnées supprimées." : "Localisation confirmée, en attente de validation avant publication."); },
  });
  const edit = () => { setConsent(false); setNotice(""); setLocalError(""); mutation.reset(); };
  const validLat = lat.trim() !== "" && Number.isFinite(Number(lat)) && Math.abs(Number(lat)) <= 90 ? Number(lat) : null;
  const validLng = lng.trim() !== "" && Number.isFinite(Number(lng)) && Math.abs(Number(lng)) <= 180 ? Number(lng) : null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mutation.isPending) return;
    setNotice("");
    if (validLat === null || validLng === null || !consent || label.trim().length < 2) { setLocalError("Confirmez des coordonnées valides, un libellé et votre consentement."); return; }
    mutation.mutate(false);
  };
  const inputClass = "block w-full mt-1 rounded-lg border border-black/15 bg-white px-3 py-2 text-sm";
  return <Card>
    <CardHeader><h2 className="font-heading text-base font-bold">Localisation sur la carte</h2></CardHeader>
    <CardContent>
      {query.isLoading && <p role="status">Chargement de la localisation…</p>}
      {query.isError && <div><p role="alert">Impossible de charger la localisation.</p><Button variant="outline" onClick={() => void query.refetch()}>Réessayer</Button></div>}
      {query.data && <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">Statut : {labels[query.data.location_review_status] ?? query.data.location_review_status}</p>
        <fieldset disabled={mutation.isPending} className="space-y-4 disabled:opacity-60">
          <LocationPicker latitude={validLat} longitude={validLng} onPick={(latitude, longitude) => { if (mutation.isPending) return; edit(); setLat(latitude.toFixed(7)); setLng(longitude.toFixed(7)); }} />
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Latitude<input className={inputClass} type="number" step="any" min="-90" max="90" required value={lat} onChange={(event) => { edit(); setLat(event.target.value); }} /></label>
            <label className="text-sm">Longitude<input className={inputClass} type="number" step="any" min="-180" max="180" required value={lng} onChange={(event) => { edit(); setLng(event.target.value); }} /></label>
          </div>
          <label className="block text-sm">Libellé du lieu<input className={inputClass} required minLength={2} maxLength={150} placeholder="Dépôt principal" value={label} onChange={(event) => { edit(); setLabel(event.target.value); }} /></label>
          <label className="block text-sm">Précision<select className={inputClass} value={precision} onChange={(event) => { edit(); setPrecision(event.target.value); }}><option value="exact">Position exacte du bâtiment</option><option value="approximate">Emplacement approximatif</option></select></label>
          <label className="flex gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={(event) => setConsent(event.target.checked)} required /><span>Je confirme le repère choisi et j’autorise BatiMatch à afficher cette position aux acheteurs après validation. Je peux retirer mon consentement à tout moment.</span></label>
          <Button type="submit" disabled={!consent}>{mutation.isPending ? "Enregistrement…" : "Confirmer la localisation"}</Button>
        </fieldset>
        {query.data.location_consent_at && <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => { setNotice(""); setLocalError(""); mutation.mutate(true); }}>Retirer mon consentement et supprimer le repère</Button>}
        {(localError || mutation.isError) && <p role="alert" className="text-sm text-error">{localError || (mutation.error instanceof Error ? mutation.error.message : "Échec de l’enregistrement.")}</p>}
        {notice && <p role="status" className="text-sm text-muted">{notice}</p>}
      </form>}
    </CardContent>
  </Card>;
}
