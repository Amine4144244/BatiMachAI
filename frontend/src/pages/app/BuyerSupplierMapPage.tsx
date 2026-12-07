import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MapPin } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { SupplierMap } from "@/components/shared/SupplierMap";
import { Button } from "@/components/ui/Button";
import { apiFetch, type PaginatedSuppliersResponse } from "@/lib/api";

export function BuyerSupplierMapPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["buyer", "supplier-map-directory", page],
    queryFn: () => apiFetch<PaginatedSuppliersResponse>(`/api/public/suppliers?verified_only=true&page_size=6&page=${page}`),
  });
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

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
        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="order-2 lg:order-1 rounded-[24px] bg-[#F8F9FA] p-4" aria-label="Liste des fournisseurs vérifiés">
            <h2 className="px-2 pt-2 text-base font-medium">Fournisseurs vérifiés{data ? ` (${data.total})` : ""}</h2>
            <p className="px-2 mt-2 mb-4 text-xs leading-relaxed text-[#64748B]">Cette liste couvre tout le Maroc. La carte affiche uniquement les positions confirmées et approuvées par les fournisseurs.</p>
            <div aria-live="polite" className="space-y-3">
              {isLoading && <p className="p-4 text-sm text-[#64748B]" role="status">Chargement des fournisseurs…</p>}
              {isError && <div className="p-4 space-y-3"><p role="alert" className="text-sm">Impossible de charger les fournisseurs.</p><Button variant="outline" onClick={() => void refetch()}>Réessayer la liste</Button></div>}
              {!isError && data?.items.length === 0 && <p className="p-4 text-sm text-[#64748B]">Aucun fournisseur vérifié pour le moment.</p>}
              {!isError && data?.items.map((supplier) => (
                <Link key={supplier.id} to={`/suppliers/${supplier.slug}`} className="block rounded-[18px] bg-white p-4 ring-1 ring-black/5 hover:ring-[#EB7215] focus-visible:outline-2 focus-visible:outline-[#EB7215]">
                  <h3 className="font-medium text-[#0C0600]">{supplier.name}</h3>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-[#64748B]"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{supplier.city} · {supplier.region}</p>
                  <p className="mt-2 text-xs text-[#64748B]">{supplier.categories.join(" · ") || supplier.supplier_type}</p>
                  <span className="mt-3 inline-flex items-center gap-2 text-xs text-[#A7510F]">Voir le profil <ArrowRight className="h-3 w-3" aria-hidden="true" /></span>
                </Link>
              ))}
            </div>
            {data && !isError && totalPages > 1 && <nav aria-label="Pagination des fournisseurs" className="mt-4 flex items-center justify-between gap-2"><Button size="sm" variant="outline" disabled={page === 1 || isLoading} onClick={() => setPage((value) => value - 1)}>Précédent</Button><span className="text-xs">{page} / {totalPages}</span><Button size="sm" variant="outline" disabled={page >= totalPages || isLoading} onClick={() => setPage((value) => value + 1)}>Suivant</Button></nav>}
          </aside>
          <div className="order-1 lg:order-2 min-w-0 rounded-[24px] bg-[#F8F9FA] p-3"><SupplierMap /></div>
        </div>
      </section>
    </PublicLayout>
  );
}
