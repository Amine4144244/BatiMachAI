import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import type { GeoJSONSource, Map as MapboxMap } from "mapbox-gl";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/api";
import "mapbox-gl/dist/mapbox-gl.css";

type MapStatus = "loading" | "ready" | "unavailable";
type ModelStatus = "idle" | "loading" | "ready" | "unavailable";
interface SupplierPoint {
  id: string; name: string; slug: string; city: string; categories: string[];
  latitude: number; longitude: number; location_precision: "exact" | "approximate";
  location_label: string; model_url: string | null; model_bearing_deg: number | null;
  building_image_url: string | null;
}
interface SupplierCluster { id: string; latitude: number; longitude: number; count: number }
interface MapResponse { mode: "points" | "clusters"; total: number; items: SupplierPoint[]; clusters: SupplierCluster[] }

const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN ?? "").trim();
const POINTS = "supplier-map-points";
const CLUSTERS = "supplier-map-clusters";
const MODEL_SOURCE = "supplier-selected-model-source";
const MODEL_LAYER = "supplier-selected-model-layer";
const MODEL_ID = "supplier-selected-model";
const CLOSE_ZOOM = 16;
const MAX_MODEL_BYTES = 5 * 1024 * 1024;

function features(points: Array<{ id: string; longitude: number; latitude: number; count?: number }>) {
  return { type: "FeatureCollection" as const, features: points.map((point) => ({
    type: "Feature" as const,
    properties: { id: point.id, count: point.count ?? 0 },
    geometry: { type: "Point" as const, coordinates: [point.longitude, point.latitude] },
  })) };
}

function boundsForApi(map: MapboxMap) {
  const bounds = map.getBounds();
  if (!bounds) return null;
  const west = bounds.getWest(), east = bounds.getEast();
  const south = Math.max(-90, bounds.getSouth()), north = Math.min(90, bounds.getNorth());
  if (east - west >= 360) return { west: -180, east: 180, south, north };
  const wrap = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;
  return { west: wrap(west), east: wrap(east), south, north };
}

function removeModel(map: MapboxMap) {
  if (map.getLayer(MODEL_LAYER)) map.removeLayer(MODEL_LAYER);
  if (map.getSource(MODEL_SOURCE)) map.removeSource(MODEL_SOURCE);
  if (map.hasModel(MODEL_ID)) map.removeModel(MODEL_ID);
}

async function boundedGlb(url: string, signal: AbortSignal): Promise<void> {
  const target = new URL(url, window.location.origin);
  if (target.protocol !== "https:" && target.origin !== window.location.origin) throw new Error("Invalid model URL");
  const response = await fetch(target, { signal, credentials: "omit" });
  if (!response.ok || !response.body) throw new Error("Model unavailable");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_MODEL_BYTES) throw new Error("Model too large");
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const view = new DataView(bytes.buffer);
  if (size < 12 || view.getUint32(0, true) !== 0x46546c67 ||
      view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== size) throw new Error("Invalid GLB");
}

export function SupplierMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const modelRequestRef = useRef<AbortController | null>(null);
  const dataRef = useRef<MapResponse | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<MapStatus>("loading");
  const [data, setData] = useState<MapResponse | null>(null);
  const [dataError, setDataError] = useState(false);
  const [selected, setSelected] = useState<SupplierPoint | null>(null);
  const [zoom, setZoom] = useState(4.8);
  const [modelStatus, setModelStatus] = useState<ModelStatus>("idle");
  const [modelAttempt, setModelAttempt] = useState(0);
  dataRef.current = data;

  const fetchViewport = useCallback((map: MapboxMap) => {
    const bounds = boundsForApi(map);
    if (!bounds || bounds.south >= bounds.north || bounds.west === bounds.east) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(bounds).map(([key, value]) => [key, String(value)])), limit: "100" });
    void apiFetch<MapResponse>(`/api/suppliers/map?${params}`, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setData(result);
      setDataError(false);
      (map.getSource(POINTS) as GeoJSONSource | undefined)?.setData(features(result.items));
      (map.getSource(CLUSTERS) as GeoJSONSource | undefined)?.setData(features(result.clusters));
      setSelected((current) => {
        const next = result.items.find((point) => point.id === current?.id);
        return next && current && next.model_url === current.model_url && next.building_image_url === current.building_image_url ? current : next ?? null;
      });
    }).catch(() => {
      if (controller.signal.aborted) return;
      setDataError(true);
      setData(null);
      setSelected(null);
      (map.getSource(POINTS) as GeoJSONSource | undefined)?.setData(features([]));
      (map.getSource(CLUSTERS) as GeoJSONSource | undefined)?.setData(features([]));
    });
  }, []);

  useEffect(() => {
    if (!token.startsWith("pk.")) return;
    let cancelled = false;
    let map: MapboxMap | undefined;
    let observer: ResizeObserver | undefined;
    let debounce: number | undefined;
    let loaded = false;
    const timeout = window.setTimeout(() => { if (!cancelled) setStatus("unavailable"); }, 20000);
    void import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (cancelled || !containerRef.current) return;
      if (!mapboxgl.supported()) { setStatus("unavailable"); return; }
      map = new mapboxgl.Map({
        container: containerRef.current, accessToken: token, style: "mapbox://styles/mapbox/streets-v12",
        center: [-7.5, 31.5], zoom: 4.8, cooperativeGestures: true,
        respectPrefersReducedMotion: true, attributionControl: true,
      });
      const currentMap = map;
      mapRef.current = currentMap;
      currentMap.addControl(new mapboxgl.NavigationControl(), "top-right");
      currentMap.on("load", () => {
        window.clearTimeout(timeout);
        if (cancelled) return;
        loaded = true;
        currentMap.addSource(POINTS, { type: "geojson", data: features([]) });
        currentMap.addSource(CLUSTERS, { type: "geojson", data: features([]) });
        currentMap.addLayer({ id: "supplier-cluster-circles", type: "circle", source: CLUSTERS,
          paint: { "circle-radius": 21, "circle-color": "#0C0600", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
        currentMap.addLayer({ id: "supplier-cluster-counts", type: "symbol", source: CLUSTERS,
          layout: { "text-field": ["get", "count"], "text-size": 12 }, paint: { "text-color": "#fff" } });
        currentMap.addLayer({ id: "supplier-point-circles", type: "circle", source: POINTS,
          paint: { "circle-radius": 9, "circle-color": "#EB7215", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
        currentMap.on("click", "supplier-point-circles", (event) => {
          const feature = currentMap.queryRenderedFeatures(event.point, { layers: ["supplier-point-circles"] })[0] as { properties?: { id?: string } } | undefined;
          const id = feature?.properties?.id;
          const point = dataRef.current?.items.find((item) => item.id === id);
          if (point) setSelected(point);
        });
        currentMap.on("click", "supplier-cluster-circles", (event) => {
          const feature = event.features?.[0] as { geometry?: { type: string; coordinates: number[] } } | undefined;
          const geometry = feature?.geometry;
          if (geometry?.type === "Point") currentMap.easeTo({ center: geometry.coordinates as [number, number], zoom: Math.min(currentMap.getZoom() + 2, 18) });
        });
        for (const layer of ["supplier-point-circles", "supplier-cluster-circles"]) {
          currentMap.on("mouseenter", layer, () => { currentMap.getCanvas().style.cursor = "pointer"; });
          currentMap.on("mouseleave", layer, () => { currentMap.getCanvas().style.cursor = ""; });
        }
        setStatus("ready");
        fetchViewport(currentMap);
      });
      currentMap.on("moveend", () => {
        if (cancelled) return;
        setZoom(currentMap.getZoom());
        window.clearTimeout(debounce);
        debounce = window.setTimeout(() => fetchViewport(currentMap), 180);
      });
      currentMap.on("error", (event) => {
        if (cancelled) return;
        if (!loaded) setStatus("unavailable");
        else if (currentMap.hasModel(MODEL_ID) && /model|glb|gltf/i.test(String(event.error))) setModelStatus("unavailable");
      });
      currentMap.getCanvas().addEventListener("webglcontextlost", () => { if (!cancelled) setStatus("unavailable"); });
      observer = new ResizeObserver(() => currentMap.resize());
      observer.observe(containerRef.current);
    }).catch(() => { if (!cancelled) setStatus("unavailable"); });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      window.clearTimeout(debounce);
      requestRef.current?.abort();
      modelRequestRef.current?.abort();
      observer?.disconnect();
      map?.remove();
      mapRef.current = null;
    };
  }, [attempt, fetchViewport]);

  useEffect(() => {
    const map = mapRef.current;
    modelRequestRef.current?.abort();
    modelRequestRef.current = null;
    if (map) removeModel(map);
    if (!map || status !== "ready" || !selected?.model_url || zoom < CLOSE_ZOOM) {
      setModelStatus("idle");
      return;
    }
    const controller = new AbortController();
    modelRequestRef.current = controller;
    setModelStatus("loading");
    let timedOut = false;
    const timer = window.setTimeout(() => { timedOut = true; controller.abort(); setModelStatus("unavailable"); }, 12000);
    void boundedGlb(selected.model_url, controller.signal).then(() => {
      window.clearTimeout(timer);
      if (controller.signal.aborted) return;
      map.addModel(MODEL_ID, new URL(selected.model_url!, window.location.origin).href);
      map.addSource(MODEL_SOURCE, { type: "geojson", data: features([selected]) });
      map.addLayer({ id: MODEL_LAYER, type: "model", source: MODEL_SOURCE, minzoom: CLOSE_ZOOM,
        layout: { "model-id": MODEL_ID },
        paint: { "model-scale": [1, 1, 1], "model-rotation": [0, 0, selected.model_bearing_deg ?? 0], "model-type": "common-3d" } });
      modelRequestRef.current = null;
      setModelStatus("ready");
    }).catch(() => {
      window.clearTimeout(timer);
      if (!controller.signal.aborted || timedOut) setModelStatus("unavailable");
    });
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [selected, zoom >= CLOSE_ZOOM, status, modelAttempt]);

  const configured = token.startsWith("pk.");
  return <div className="relative min-h-[440px] h-[60vh] lg:h-[680px] overflow-hidden rounded-[18px] bg-[#F8F9FA] ring-1 ring-black/10">
    <div ref={containerRef} className={`absolute inset-0 ${status !== "ready" ? "invisible" : ""}`} role="region" aria-label="Carte du Maroc" />
    {(!configured || status !== "ready") && <div className="absolute inset-0 flex items-center justify-center bg-[#F8F9FA] p-8">
      <div className="max-w-sm text-center space-y-4" role="status" aria-live="polite">
        <MapPin className="mx-auto h-8 w-8 text-[#EB7215]" aria-hidden="true" />
        <p className="text-lg font-medium text-[#0C0600]">{!configured ? "La carte sera bientôt disponible." : status === "loading" ? "Chargement de la carte…" : "La carte est indisponible."}</p>
        <p className="text-sm text-[#64748B]">{!configured ? "Consultez les fournisseurs vérifiés dans la liste ci-contre." : status === "loading" ? "Vous pouvez déjà consulter la liste des fournisseurs." : "Vérifiez votre connexion ou utilisez la liste des fournisseurs."}</p>
        {configured && status === "unavailable" && <Button variant="outline" onClick={() => { setStatus("loading"); setAttempt((value) => value + 1); }}>Réessayer la carte</Button>}
      </div>
    </div>}
    {configured && status === "ready" && <>
      <div className="absolute left-3 top-3 right-14 max-w-sm rounded-xl bg-white/95 p-3 text-xs text-[#64748B] shadow-sm" role="status" aria-live="polite">
        {dataError ? <span>Positions indisponibles. <button className="underline" onClick={() => mapRef.current && fetchViewport(mapRef.current)}>Réessayer</button></span>
          : !data ? "Chargement des positions confirmées…"
          : data.total === 0 ? "Aucun fournisseur avec une position publiée dans cette zone."
          : data.mode === "clusters" ? `${data.total} fournisseurs dans cette zone. Touchez un groupe pour zoomer.`
          : `${data.total} fournisseur${data.total > 1 ? "s" : ""} avec position publiée dans cette zone.`}
      </div>
      {data?.mode === "points" && data.items.length > 0 && <div className="absolute left-3 top-[76px] max-h-32 max-w-sm overflow-y-auto rounded-xl bg-white/95 p-2 text-xs shadow-sm" aria-label="Fournisseurs visibles sur la carte">
        {data.items.map((point) => <button key={point.id} className="block w-full rounded-lg px-2 py-1.5 text-left text-[#0C0600] hover:bg-[#F8F9FA] focus-visible:outline-2 focus-visible:outline-[#EB7215]" onClick={() => setSelected(point)}>{point.name} · {point.city}</button>)}
      </div>}
      {selected && <div className="absolute bottom-3 left-3 right-3 max-w-sm rounded-xl bg-white p-4 shadow-lg ring-1 ring-black/10" aria-live="polite">
        <button className="absolute right-3 top-2 text-lg" aria-label="Fermer le fournisseur sélectionné" onClick={() => setSelected(null)}>×</button>
        {selected.building_image_url && <img src={selected.building_image_url} alt={`Image de présentation de ${selected.name}`} className="mb-3 h-36 w-full rounded-lg object-cover" loading="lazy" />}
        <p className="font-medium text-[#0C0600] pr-6">{selected.name}</p>
        <p className="mt-1 text-xs text-[#64748B]">{selected.city} · {selected.location_label} · Position {selected.location_precision === "approximate" ? "approximative" : "confirmée"}</p>
        <p className="mt-2 text-xs text-[#64748B]">{selected.categories.join(" · ") || "Fournisseur vérifié"}</p>
        {selected.model_url && <p className="mt-2 text-xs text-[#A7510F]">Représentation approximative · {zoom < CLOSE_ZOOM ? "Zoomez pour voir le modèle 3D." : modelStatus === "loading" ? "Chargement du modèle 3D…" : modelStatus === "unavailable" ? "Modèle 3D indisponible. Le repère reste visible." : modelStatus === "ready" ? "Modèle 3D affiché sur la carte." : "Modèle 3D disponible."}
          {modelStatus === "unavailable" && <button className="ml-2 underline" onClick={() => setModelAttempt((value) => value + 1)}>Réessayer</button>}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {selected.model_url && zoom < CLOSE_ZOOM && <Button size="sm" variant="outline" onClick={() => mapRef.current?.easeTo({ center: [selected.longitude, selected.latitude], zoom: CLOSE_ZOOM + 1, pitch: 55 })}>Voir en 3D</Button>}
          <Link className="inline-flex items-center rounded-full px-4 py-2 text-xs text-[#A7510F] ring-1 ring-[#EB7215]/30" to={`/suppliers/${selected.slug}`}>Voir le profil</Link>
        </div>
      </div>}
    </>}
  </div>;
}
