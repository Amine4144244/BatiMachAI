import { ArrowRight, Layers, MapPin, Package, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { MaterialItemPublic } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";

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
    <article className="group flex w-full max-w-[420px] flex-col justify-between overflow-hidden rounded-[22px] bg-[#F8F9FA] p-2.5 shadow-[0_0_0_1px_rgba(12,6,0,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(12,6,0,0.10),0_0_0_1px_rgba(235,114,21,0.35)]">
      <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-[16px] bg-white shadow-[0_0_0_1px_rgba(12,6,0,0.06)]">
        {item.image_url && (
          <div className="relative h-36 w-full overflow-hidden bg-[#F8F9FA] border-b border-[rgba(12,6,0,0.06)]">
            <img
              src={item.image_url}
              alt={`Illustration de la catégorie ${item.category_name}`}
              loading="lazy"
              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute right-3 top-3">
              <Badge variant={avail.variant}>{avail.label}</Badge>
            </div>
          </div>
        )}

        <div className="p-5 space-y-3">
          {!item.image_url && (
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FDF1E8] text-[#EB7215] ring-1 ring-[#F6BE93]">
                <Layers className="h-4 w-4" />
              </div>
              <Badge variant={avail.variant}>{avail.label}</Badge>
            </div>
          )}

          <div>
            <Link
              to={`/suppliers/${item.supplier_slug}`}
              className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B] hover:text-[#0C0600]"
            >
              <span className="truncate">{item.supplier_name}</span>
              {item.supplier_verified && (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" />
              )}
            </Link>
            <h3 className="mt-1 text-[17px] font-medium leading-snug tracking-[-0.02em] text-[#0C0600] transition-colors group-hover:text-[#EB7215]">
              {item.name}
            </h3>
            {item.image_url && (
              <p className="mt-1 text-[11px] text-[#64748B]">
                {item.category_name} · Visuel illustratif
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] ring-1 ring-[rgba(12,6,0,0.08)]">
              <MapPin className="h-3 w-3 text-[#EB7215]" />
              {item.supplier_city}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] ring-1 ring-[rgba(12,6,0,0.08)] tabular-nums">
              <Package className="h-3 w-3 text-[#EB7215]" />
              Min. {item.min_order_qty} {item.unit}
            </span>
            {firstSpec && (
              <span className="inline-flex items-center rounded-full bg-[#FDF1E8] px-2.5 py-1 text-[11px] font-medium text-[#A7510F] ring-1 ring-[#F6BE93]">
                {String(firstSpec[1])}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-3 pt-2.5 pb-1 text-xs">
        <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-[12px] font-medium tabular-nums text-[#0C0600]">
          {item.unit_price ? (
            <>
              <span>
                {item.unit_price} {item.currency} / {item.unit}
              </span>
              {item.price_negotiable && (
                <span className="rounded-full bg-[#FDF1E8] px-2 py-0.5 font-sans text-[10px] font-semibold text-[#A7510F] ring-1 ring-[#F6BE93]">
                  Négociable
                </span>
              )}
            </>
          ) : (
            "Prix sur demande"
          )}
        </span>
        <Link
          to={`/suppliers/${item.supplier_slug}`}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#EB7215] hover:text-[#A7510F]"
        >
          Fournisseur
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}
