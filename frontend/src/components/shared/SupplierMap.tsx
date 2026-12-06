import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/Button";
import "mapbox-gl/dist/mapbox-gl.css";

type MapStatus = "loading" | "ready" | "unavailable";
const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN ?? "").trim();

export function SupplierMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<MapStatus>("loading");

  useEffect(() => {
    if (!token.startsWith("pk.")) return;
    let cancelled = false;
    let map: import("mapbox-gl").Map | undefined;
    let observer: ResizeObserver | undefined;
    const timeout = window.setTimeout(() => {
      if (!cancelled) setStatus("unavailable");
    }, 20000);

    void import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (cancelled || !containerRef.current) return;
      if (!mapboxgl.supported()) {
        setStatus("unavailable");
        return;
      }
      map = new mapboxgl.Map({
        container: containerRef.current,
        accessToken: token,
        style: "mapbox://styles/mapbox/streets-v12",
        center: [-7.5, 31.5],
        zoom: 4.8,
        cooperativeGestures: true,
        respectPrefersReducedMotion: true,
        attributionControl: true,
      });
      map.addControl(new mapboxgl.NavigationControl(), "top-right");
      map.on("load", () => {
        window.clearTimeout(timeout);
        if (!cancelled) setStatus("ready");
      });
      map.on("error", () => {
        if (!cancelled) setStatus("unavailable");
      });
      map.getCanvas().addEventListener("webglcontextlost", () => {
        if (!cancelled) setStatus("unavailable");
      });
      observer = new ResizeObserver(() => map?.resize());
      observer.observe(containerRef.current);
    }).catch(() => {
      if (!cancelled) setStatus("unavailable");
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      observer?.disconnect();
      map?.remove();
    };
  }, [attempt]);

  const configured = token.startsWith("pk.");
  return (
    <div className="relative min-h-[440px] h-[60vh] lg:h-[680px] overflow-hidden rounded-[18px] bg-[#F8F9FA] ring-1 ring-black/10">
      <div ref={containerRef} className={`absolute inset-0 ${status !== "ready" ? "invisible" : ""}`} role="region" aria-label="Carte du Maroc" />
      {(!configured || status !== "ready") && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#F8F9FA] p-8">
          <div className="max-w-sm text-center space-y-4" role="status" aria-live="polite">
            <MapPin className="mx-auto h-8 w-8 text-[#EB7215]" aria-hidden="true" />
            <p className="text-lg font-medium text-[#0C0600]">
              {!configured ? "La carte sera bientôt disponible." : status === "loading" ? "Chargement de la carte…" : "La carte est indisponible."}
            </p>
            <p className="text-sm text-[#64748B]">
              {!configured ? "Consultez les fournisseurs vérifiés dans la liste ci-contre." : status === "loading" ? "Vous pouvez déjà consulter la liste des fournisseurs." : "Vérifiez votre connexion ou utilisez la liste des fournisseurs."}
            </p>
            {configured && status === "unavailable" && (
              <Button variant="outline" onClick={() => { setStatus("loading"); setAttempt((value) => value + 1); }}>Réessayer la carte</Button>
            )}
          </div>
        </div>
      )}
      {configured && status === "ready" && (
        <div className="absolute left-3 top-3 right-14 max-w-sm rounded-xl bg-white/95 p-3 text-xs text-[#64748B] shadow-sm">
          Les emplacements des fournisseurs apparaîtront après confirmation de leur localisation.
        </div>
      )}
    </div>
  );
}
