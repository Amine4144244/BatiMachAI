import { Lock } from "lucide-react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";

interface RequireRoleProps {
  roles: Array<"buyer" | "supplier" | "admin">;
}

export function RequireRole({ roles }: RequireRoleProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-tint flex items-center justify-center text-sm text-muted">
        Vérification de la session...
      </div>
    );
  }

  if (!user || !roles.includes(user.role)) {
    const isSupplierArea = roles.includes("supplier") && !roles.includes("buyer");
    const isAdminArea = roles.includes("admin") && !roles.includes("supplier");
    const title = !user
      ? isAdminArea
        ? "Connexion administrateur requise"
        : isSupplierArea
          ? "Connexion fournisseur requise"
          : "Connexion requise"
      : isAdminArea
        ? "Accès réservé aux administrateurs"
        : isSupplierArea
          ? "Accès réservé aux fournisseurs"
          : "Accès réservé aux acheteurs";

    const description = !user
      ? "Connectez-vous pour accéder à cet espace."
      : "Votre compte actuel ne dispose pas des autorisations requises pour cette page.";

    return (
      <div className="min-h-screen bg-tint flex items-center justify-center px-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FDF1E8] text-[#EB7215]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="font-heading text-xl font-bold text-[#0C0600]">{title}</h1>
            <p className="text-[13px] text-muted">{description}</p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Link to={`/login?redirect=${encodeURIComponent(location.pathname)}`}>
                <Button variant="primary">Se connecter</Button>
              </Link>
              {isSupplierArea && (
                <Link to="/become-a-supplier">
                  <Button variant="outline">Devenir fournisseur</Button>
                </Link>
              )}
              <Link to="/">
                <Button variant="ghost">Accueil</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
