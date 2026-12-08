import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { SupplierMap } from "@/components/shared/SupplierMap";

export function BuyerSupplierMapPage() {
  return (
    <PublicLayout>
      <section className="ed-wrap py-10 sm:py-14">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#EB7215]">Espace Achats</p>
            <h1 className="ed-h-l mt-2.5 text-[#0C0600]">La carte des fournisseurs.</h1>
            <p className="mt-3 max-w-xl text-[15px] text-[#64748B]">Explorez le Maroc et consultez les fournisseurs vérifiés.</p>
          </div>
          <Link to="/suppliers" className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm ring-1 ring-black/15 hover:bg-[#F8F9FA]">Annuaire complet <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
        <div className="min-w-0 rounded-[24px] bg-[#F8F9FA] p-3"><SupplierMap /></div>
      </section>
    </PublicLayout>
  );
}
