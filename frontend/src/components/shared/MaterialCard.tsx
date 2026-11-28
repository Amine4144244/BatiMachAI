import { ArrowRight, Layers, MapPin, Package, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import { Link } from "react-router-dom";
import SpotlightCard from "@/components/SpotlightCard";
import type { MaterialItemPublic } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { MOTION_EASE } from "@/components/ui/MotionPrimitives";

const AVAILABILITY_LABELS: Record<
  MaterialItemPublic["availability_status"],
  { label: string; variant: "verified" | "pending" | "error" | "neutral" }
> = {
  in_stock: { label: "En stock", variant: "verified" },
  on_order: { label: "Sur commande", variant: "pending" },
  out_of_stock: { label: "Rupture", variant: "error" },
  unconfirmed: { label: "À confirmer", variant: "neutral" },
};

export function MaterialCard({ item }: { item: MaterialItemPublic }) {
  const avail = AVAILABILITY_LABELS[item.availability_status];
  const firstSpec = Object.entries(item.specifications || {})[0];

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.22, ease: MOTION_EASE }}
      className="flex w-full max-w-[420px]"
    >
      <SpotlightCard
        theme="light"
        spotlightColor="#EB7215"
        intensity={0.12}
        borderGlow={0.75}
        proximity={80}
        className="group relative flex w-full flex-col justify-between rounded-2xl p-0 ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:ring-[#EB7215]/60"
      >
        {item.image_url ? (
          <div className="relative h-36 w-full overflow-hidden bg-tint border-b border-black/[0.06]">
            <img
              src={item.image_url}
              alt={item.name}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute right-3 top-3">
              <Badge variant={avail.variant}>{avail.label}</Badge>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-dashed-grid-fade" />
        )}

        <div className="relative p-4 space-y-3">
          {/* Header row: 48x48 category tile + availability badge when no product photo */}
          {!item.image_url && (
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white p-1.5 ring-1 ring-black/[0.06] shadow-2xs">
                <div className="flex h-full w-full items-center justify-center rounded-lg bg-[#FDF1E8] text-[#EB7215]">
                  <Layers className="h-4 w-4" />
                </div>
              </div>
              <Badge variant={avail.variant}>{avail.label}</Badge>
            </div>
          )}

          {/* Supplier + Title */}
          <div>
            <Link
              to={`/suppliers/${item.supplier_slug}`}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"
            >
              <span className="truncate">{item.supplier_name}</span>
              {item.supplier_verified && (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" />
              )}
            </Link>
            <h3 className="mt-1 font-heading text-[16px] font-semibold leading-snug tracking-[-0.02em] text-ink transition-colors group-hover:text-[#EB7215]">
              {item.name}
            </h3>
          </div>

          {/* Strictly 3 scannable metadata chips */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <span className="inline-flex items-center gap-1 rounded-lg bg-tint px-2.5 py-1 text-[11px] font-medium text-ink/80 ring-1 ring-black/[0.06]">
              <MapPin className="h-3 w-3 text-[#EB7215]" />
              {item.supplier_city}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-tint px-2.5 py-1 text-[11px] font-medium text-ink/80 ring-1 ring-black/[0.06] tabular-nums">
              <Package className="h-3 w-3 text-[#EB7215]" />
              Min. {item.min_order_qty} {item.unit}
            </span>
            {firstSpec && (
              <span className="inline-flex items-center rounded-lg bg-[#FDF1E8] px-2.5 py-1 text-[11px] font-medium text-[#A7510F] ring-1 ring-[#F6BE93]">
                {String(firstSpec[1])}
              </span>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="relative flex items-center justify-between gap-3 border-t border-black/[0.06] px-4 py-3 text-xs">
          <span className="font-semibold tabular-nums text-[#0C0600]">
            {item.price_confirmed && item.unit_price
              ? `${item.unit_price} ${item.currency} / ${item.unit}`
              : "Prix sur demande"}
          </span>
          <Link
            to={`/suppliers/${item.supplier_slug}`}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink hover:text-[#EB7215]"
          >
            Fournisseur
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </SpotlightCard>
    </motion.div>
  );
}
