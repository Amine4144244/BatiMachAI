import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";

interface SupplierRow {
  id: string;
  name: string;
  slug: string;
  city: string;
  supplier_type: string;
  verification_status: string;
  is_active: boolean;
  products_count: number;
}

export function AdminSuppliersPage() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const path = q.trim()
    ? `/api/admin/suppliers?q=${encodeURIComponent(q.trim())}`
    : "/api/admin/suppliers";

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "suppliers", q],
    queryFn: () => apiFetch<SupplierRow[]>(path),
  });

  const toggleMutation = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) =>
      apiFetch(`/api/admin/suppliers/${v.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: v.is_active }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin", "suppliers"] }),
  });

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
            Fournisseurs
          </h1>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher par nom ou ville..."
            className="sm:w-72"
          />
        </div>

        {isLoading && <Skeleton className="h-56 w-full" />}
        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}

        {data.length > 0 && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/[0.06] bg-tint text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Entreprise</th>
                    <th className="px-4 py-3 font-semibold">Ville</th>
                    <th className="px-4 py-3 font-semibold">Produits</th>
                    <th className="px-4 py-3 font-semibold">Vérification</th>
                    <th className="px-4 py-3 font-semibold">État</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {data.map((s) => (
                    <tr key={s.id} className="bg-white hover:bg-tint/50 transition-colors">
                      <td className="px-4 py-3 font-semibold text-[#0C0600]">
                        <Link to={`/suppliers/${s.slug}`} className="hover:text-[#EB7215]">
                          {s.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-muted">{s.city}</td>
                      <td className="px-4 py-3 tabular-nums">{s.products_count}</td>
                      <td className="px-4 py-3">
                        <Badge variant={s.verification_status === "verified" ? "verified" : "pending"}>
                          {s.verification_status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={s.is_active ? "verified" : "error"}>
                          {s.is_active ? "Actif" : "Suspendu"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toggleMutation.mutate({ id: s.id, is_active: !s.is_active })
                          }
                        >
                          {s.is_active ? "Suspendre" : "Réactiver"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
