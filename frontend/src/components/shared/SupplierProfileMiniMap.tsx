import { useEffect, useRef, useState } from "react";
import type { Map as MapboxMap } from "mapbox-gl";
import type { SupplierProfileMap } from "@/lib/api";
import { boundedGlbObjectUrl } from "@/lib/modelGlb";
import "mapbox-gl/dist/mapbox-gl.css";

const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN ?? "").trim();

export function SupplierProfileMiniMap({ location, name }: { location: SupplierProfileMap; name: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token.startsWith("pk.") || !containerRef.current) {
      setStatus("unavailable");
      return;
    }
    let cancelled = false;
    let map: MapboxMap | undefined;
    let observer: ResizeObserver | undefined;
    let modelObjectUrl: string | undefined;
    const controller = new AbortController();
    const modelReady = boundedGlbObjectUrl(location.model_url, controller.signal).then(
      (url) => {
        if (cancelled) { URL.revokeObjectURL(url); return false; }
        modelObjectUrl = url;
        return true;
      },
      () => false,
    );
    const timeout = window.setTimeout(() => {
      if (!cancelled) {
        controller.abort();
        setStatus("unavailable");
      }
    }, 20000);
    void import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (cancelled || !containerRef.current) return;
      if (!mapboxgl.supported()) { setStatus("unavailable"); return; }
      map = new mapboxgl.Map({
        container: containerRef.current, accessToken: token,
        style: "mapbox://styles/mapbox/streets-v12",
        center: [location.longitude, location.latitude], zoom: 18.2, pitch: 74,
        bearing: location.model_bearing_deg,
        cooperativeGestures: true, respectPrefersReducedMotion: true,
        attributionControl: true,
      });
      const currentMap = map;
      const onModelData = () => {
        if (cancelled || controller.signal.aborted || !currentMap.hasModel("profile-building")) return;
        window.clearTimeout(timeout);
        currentMap.off("styledata", onModelData);
        setStatus("ready");
      };
      currentMap.on("styledata", onModelData);
      currentMap.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
      currentMap.on("load", () => {
        if (cancelled) return;
        void modelReady.then((valid) => {
          if (!valid || cancelled || controller.signal.aborted || !modelObjectUrl) {
            setStatus("unavailable");
            return;
          }
          currentMap.addModel("profile-building", modelObjectUrl);
          // A model layer needs a point source for placement; no marker layer is drawn.
          currentMap.addSource("profile-building-location", {
            type: "geojson", data: { type: "FeatureCollection", features: [{
              type: "Feature", properties: {},
              geometry: { type: "Point", coordinates: [location.longitude, location.latitude] },
            }] },
          });
          currentMap.addLayer({
            id: "profile-building-layer", type: "model", source: "profile-building-location", minzoom: 16,
            layout: { "model-id": "profile-building" },
            paint: { "model-scale": [1, 1, 1], "model-rotation": [0, 0, location.model_bearing_deg], "model-type": "common-3d" },
          });
          onModelData();
        }).catch(() => { if (!cancelled) { window.clearTimeout(timeout); setStatus("unavailable"); } });
      });
      currentMap.on("error", (event) => {
        if (!cancelled && /model|glb|gltf/i.test(String(event.error))) {
          window.clearTimeout(timeout);
          setStatus("unavailable");
        }
      });
      observer = new ResizeObserver(() => currentMap.resize());
      observer.observe(containerRef.current);
    }).catch(() => { if (!cancelled) setStatus("unavailable"); });
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
      observer?.disconnect();
      map?.remove();
      if (modelObjectUrl) URL.revokeObjectURL(modelObjectUrl);
    };
  }, [location.latitude, location.longitude, location.model_url, location.model_bearing_deg, attempt]);

  return <section className="overflow-hidden rounded-[18px] bg-[#F8F9FA] ring-1 ring-[rgba(12,6,0,0.08)]" aria-label={`Emplacement 3D de ${name}`}>
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-[#64748B]">
      <span>Emplacement · {location.location_label}</span>
      <span>Modèle 3D approximatif</span>
    </div>
    <div className="relative h-[320px] sm:h-[380px]">
      <div ref={containerRef} className="h-full w-full" role="region" aria-label={`Carte 3D de ${name}, sans repère ponctuel`} />
      {status !== "ready" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#F8F9FA]/90 p-5 text-center text-sm text-[#64748B]" role="status">
        <span>{status === "loading" ? "Chargement de la vue 3D…" : "Vue 3D indisponible pour le moment."}</span>
        {status === "unavailable" && token.startsWith("pk.") && <button type="button" className="rounded-full bg-white px-4 py-2 text-[#A7510F] ring-1 ring-[#EB7215]/30" onClick={() => { setStatus("loading"); setAttempt((value) => value + 1); }}>Réessayer</button>}
      </div>}
    </div>
  </section>;
}
