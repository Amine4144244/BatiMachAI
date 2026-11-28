import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  city: string | null;
  role: string;
  is_active: boolean;
}

export function AdminUsersPage() {
  const { user: me } = useAuth();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const path = q.trim()
    ? `/api/admin/users?q=${encodeURIComponent(q.trim())}`
    : "/api/admin/users";

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "users", q],
    queryFn: () => apiFetch<UserRow[]>(path),
  });

  const toggleMutation = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) =>
      apiFetch(`/api/admin/users/${v.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: v.is_active }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin", "users"] }),
  });

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
            Utilisateurs
          </h1>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher par e-mail ou nom..."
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
                    <th className="px-4 py-3 font-semibold">Nom</th>
                    <th className="px-4 py-3 font-semibold">E-mail</th>
                    <th className="px-4 py-3 font-semibold">Rôle</th>
                    <th className="px-4 py-3 font-semibold">État</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {data.map((u) => (
                    <tr key={u.id} className="bg-white hover:bg-tint/50 transition-colors">
                      <td className="px-4 py-3 font-semibold text-[#0C0600]">{u.full_name}</td>
                      <td className="px-4 py-3 text-muted">{u.email}</td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral">{u.role}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={u.is_active ? "verified" : "error"}>
                          {u.is_active ? "Actif" : "Désactivé"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.id !== me?.id && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              toggleMutation.mutate({ id: u.id, is_active: !u.is_active })
                            }
                          >
                            {u.is_active ? "Désactiver" : "Activer"}
                          </Button>
                        )}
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
