import { ArrowRight, MapPin, MessageSquare, Package, ShieldCheck, Truck } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { startSupplierQuoteConversation, type SupplierSummaryPublic } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/Badge";

export function SupplierCard({ supplier }: { supplier: SupplierSummaryPublic }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [requesting, setRequesting] = useState(false);

  const handleRequestQuote = async () => {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/suppliers/${supplier.slug}`)}`);
      return;
    }
    if (!user.email_verified) {
      navigate("/app/chat");
      return;
    }
    setRequesting(true);
    try {
      const conversationId = await startSupplierQuoteConversation(supplier.name, supplier.city);
      navigate(`/app/chat/${conversationId}`);
    } catch {
      navigate(`/suppliers/${supplier.slug}`);
    } finally {
      setRequesting(false);
    }
  };

  const initials = supplier.name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <article className="group flex w-full max-w-[420px] flex-col justify-between overflow-hidden rounded-[22px] bg-[#F8F9FA] p-2.5 shadow-[0_0_0_1px_rgba(12,6,0,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(12,6,0,0.10),0_0_0_1px_rgba(235,114,21,0.35)]">
      <div className="flex flex-1 flex-col justify-between rounded-[16px] bg-white p-5 shadow-[0_0_0_1px_rgba(12,6,0,0.06)]">
        <div>
          {/* Top identity row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[#F8F9FA] p-1 ring-1 ring-[rgba(12,6,0,0.08)]">
                {supplier.logo_url ? (
                  <img
                    src={supplier.logo_url}
                    alt={supplier.name}
                    className="h-full w-full rounded-[9px] object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-[9px] bg-[#0C0600] text-sm font-medium text-white">
                    {initials}
                  </div>
                )}
              </div>
              <div>
                <span className="inline-flex items-center gap-1 text-[12px] capitalize text-[#64748B]">
                  {supplier.supplier_type}
                  <span>•</span>
                  <MapPin className="h-3 w-3 text-[#EB7215]" />
                  {supplier.city}
                </span>
                <Link
                  to={`/suppliers/${supplier.slug}`}
                  className="block text-[18px] font-medium leading-snug tracking-[-0.02em] text-[#0C0600] transition-colors group-hover:text-[#EB7215]"
                >
                  {supplier.name}
                </Link>
              </div>
            </div>

            {supplier.is_verified ? (
              <Badge variant="verified">
                <ShieldCheck className="h-3 w-3" />
                Vérifié
              </Badge>
            ) : (
              <Badge variant="pending">En attente</Badge>
            )}
          </div>

          {supplier.description && (
            <p className="mt-3.5 line-clamp-2 text-[13px] leading-relaxed text-[#64748B]">
              {supplier.description}
            </p>
          )}

          {/* Category & delivery zone chips */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {supplier.categories.slice(0, 2).map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] ring-1 ring-[rgba(12,6,0,0.08)]"
              >
                <Package className="h-3 w-3 text-[#EB7215]" />
                {cat}
              </span>
            ))}
            {supplier.delivery_cities.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF1E8] px-2.5 py-1 text-[11px] font-medium text-[#A7510F] ring-1 ring-[#F6BE93]">
                <Truck className="h-3 w-3 text-[#EB7215]" />
                {supplier.delivery_cities.length} zone(s)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom strip on linen-tint shell */}
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1 text-xs">
        <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
          {supplier.product_previews.length > 0
            ? `${supplier.product_previews.length}+ références`
            : "Catalogue vérifié"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={requesting}
            onClick={() => void handleRequestQuote()}
            className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.12)] transition-colors hover:bg-[#FDF1E8] hover:text-[#A7510F] hover:ring-[#F6BE93] disabled:opacity-50 cursor-pointer"
          >
            <MessageSquare className="h-3 w-3 text-[#EB7215]" />
            Devis
          </button>
          <Link
            to={`/suppliers/${supplier.slug}`}
            className="inline-flex items-center gap-1 rounded-full bg-[#0C0600] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#F97316]"
          >
            Profil
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </article>
  );
}
