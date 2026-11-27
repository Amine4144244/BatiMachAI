import {
  Activity,
  Building2,
  ClipboardList,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";

const ADMIN_NAV = [
  { to: "/admin/dashboard", label: "Vue d'ensemble", icon: LayoutDashboard },
  { to: "/admin/verification", label: "Vérifications", icon: ShieldCheck },
  { to: "/admin/suppliers", label: "Fournisseurs", icon: Building2 },
  { to: "/admin/users", label: "Utilisateurs", icon: Users },
  { to: "/admin/catalog", label: "Produits & Catégories", icon: FolderTree },
  { to: "/admin/rfqs", label: "RFQs", icon: ClipboardList },
  { to: "/admin/audit-logs", label: "Journaux d'audit", icon: Activity },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  if (!isLoading && (!user || user.role !== "admin")) {
    return (
      <div className="min-h-screen bg-offwhite flex items-center justify-center px-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-offwhite text-navy">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="font-heading text-xl font-bold text-navy">
              Accès réservé aux administrateurs
            </h1>
            <p className="text-sm text-navy/75">
              Connectez-vous avec un compte administrateur BatiMatch AI pour accéder à cette
              interface.
            </p>
            <div className="flex justify-center gap-2.5 pt-2">
              <Link to="/login?redirect=/admin/dashboard">
                <Button variant="primary">Connexion Admin</Button>
              </Link>
              <Link to="/">
                <Button variant="outline">Retour accueil</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sidebar = (
    <div className="flex h-full flex-col dark-espresso-band text-white w-[235px]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 h-14 shrink-0">
        <Link to="/admin/dashboard" className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#F97316]" />
          <span className="font-heading text-sm font-bold">
            BatiMatch <span className="text-[#F97316]">Admin</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 p-2.5 space-y-1">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                  isActive
                    ? "bg-[#F97316] text-white"
                    : "text-white/75 hover:bg-white/10 hover:text-white",
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3 space-y-2 text-xs">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-white/75 hover:bg-white/10 hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Site public
        </Link>
        {user && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-white/85">
            <span className="truncate font-medium">{user.email}</span>
            <button
              type="button"
              onClick={() => void logout().then(() => navigate("/"))}
              className="p-1 text-white/70 hover:text-white"
              title="Se déconnecter"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-offwhite text-navy">
      <aside className="hidden lg:block shrink-0">{sidebar}</aside>
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-12 items-center justify-between border-b border-concrete bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-navy"
          >
            <Menu className="h-4 w-4" />
            Menu Admin
          </button>
          <span className="font-heading text-xs font-bold text-navy">BatiMatch Admin</span>
        </header>
        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-navy/40" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full">{sidebar}</div>
        </div>
      )}
    </div>
  );
}
