import { ArrowRight, MapPin, MessageSquare, Package, ShieldCheck, Truck } from "lucide-react";
import { motion } from "motion/react";
import { Link, useNavigate } from "react-router-dom";
import SpotlightCard from "@/components/SpotlightCard";
import { apiFetch, type SupplierSummaryPublic } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/Badge";
import { MOTION_EASE } from "@/components/ui/MotionPrimitives";

export function SupplierCard({ supplier }: { supplier: SupplierSummaryPublic }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleRequestQuote = async () => {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/suppliers/${supplier.slug}`)}`);
      return;
    }
    try {
      const res = await apiFetch<{ conversation_id: string }>("/api/public/conversations", {
        method: "POST",
        body: JSON.stringify({
          initial_message: `Je souhaite demander un devis à ${supplier.name} (${supplier.city}).`,
        }),
      });
      navigate(`/app/chat/${res.conversation_id}`);
    } catch {
      navigate(`/suppliers/${supplier.slug}`);
    }
  };

  const initials = supplier.name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.22, ease: MOTION_EASE }}
      className="flex w-full max-w-[420px]"
    >
      <SpotlightCard
        theme="light"
        spotlightColor="#EB7215"
        intensity={0.14}
        borderGlow={0.8}
        proximity={80}
        className="group flex w-full flex-col justify-between rounded-2xl p-0 ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:ring-[#EB7215]/60"
      >
        <div>
          {/* 92px architectural cover banner with frosted city pill */}
          <div className="relative h-[92px] bg-gradient-to-br from-[#0F172A] via-[#1B2432] to-[#0C0600] px-4 pt-3">
            <div className="pointer-events-none absolute inset-0 bg-dashed-grid-fade opacity-65" />
            <div className="relative flex items-center justify-between gap-2">
              <span className="rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-medium capitalize text-white/90 ring-1 ring-white/20 backdrop-blur-sm">
                {supplier.supplier_type}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-medium text-white ring-1 ring-white/20 backdrop-blur-sm">
                <MapPin className="h-3 w-3 text-[#F97316]" />
                {supplier.city}
              </span>
            </div>
          </div>

          {/* Overlapping 52x52 white logo tile */}
          <div className="relative px-4 pb-4">
            <div className="-mt-7 mb-3 flex items-end justify-between gap-2">
              <div className="flex h-[52px] w-[52px] items-center justify-center rounded-xl bg-white p-1.5 ring-1 ring-black/[0.08] shadow-xs">
                {supplier.logo_url ? (
                  <img
                    src={supplier.logo_url}
                    alt={supplier.name}
                    className="h-full w-full rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-lg bg-[#0C0600] font-heading text-sm font-bold text-white">
                    {initials}
                  </div>
                )}
              </div>
              {supplier.is_verified ? (
                <Badge variant="verified">
                  <ShieldCheck className="h-3 w-3" />
                  Vérifié
                </Badge>
              ) : (
                <Badge variant="pending">En vérification</Badge>
              )}
            </div>

            <Link
              to={`/suppliers/${supplier.slug}`}
              className="block font-heading text-[17px] font-semibold leading-snug tracking-[-0.02em] text-ink transition-colors group-hover:text-[#EB7215]"
            >
              {supplier.name}
            </Link>

            {supplier.description && (
              <p className="mt-2 line-clamp-2 border-l-2 border-[#EB7215] pl-2.5 text-[13px] leading-relaxed text-muted">
                {supplier.description}
              </p>
            )}

            {/* Scannable category & delivery chips (max 3) */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {supplier.categories.slice(0, 2).map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 rounded-lg bg-tint px-2.5 py-1 text-[11px] font-medium text-ink/80 ring-1 ring-black/[0.06]"
                >
                  <Package className="h-3 w-3 text-[#EB7215]" />
                  {cat}
                </span>
              ))}
              {supplier.delivery_cities.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FDF1E8] px-2.5 py-1 text-[11px] font-medium text-[#A7510F] ring-1 ring-[#F6BE93]">
                  <Truck className="h-3 w-3 text-[#EB7215]" />
                  {supplier.delivery_cities.length} zone(s)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Split footer */}
        <div className="flex items-center justify-between gap-2 border-t border-black/[0.06] px-4 py-3 text-xs">
          <span className="font-semibold tabular-nums text-[#EB7215]">
            {supplier.product_previews.length > 0
              ? `${supplier.product_previews.length}+ produits`
              : "Catalogue pro"}
          </span>
          <div className="flex items-center gap-3">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => void handleRequestQuote()}
              className="inline-flex items-center gap-1 rounded-lg bg-tint px-2.5 py-1.5 text-[11px] font-semibold text-ink ring-1 ring-black/[0.08] transition-colors hover:bg-[#FDF1E8] hover:text-[#A7510F] hover:ring-[#F6BE93] cursor-pointer"
            >
              <MessageSquare className="h-3 w-3 text-[#EB7215]" />
              Devis
            </motion.button>
            <Link
              to={`/suppliers/${supplier.slug}`}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink hover:text-[#EB7215]"
            >
              Profil
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </SpotlightCard>
    </motion.div>
  );
}
