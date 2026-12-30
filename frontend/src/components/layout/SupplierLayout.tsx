import {
  BarChart3,
  Building2,
  Camera,
  ExternalLink,
  FileCheck,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  RotateCcw,
  UserCircle,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { EmailVerificationBanner } from "@/components/auth/EmailVerificationBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const SUPPLIER_NAV = [
  { to: "/supplier/dashboard", label: "Vue d'ensemble", icon: LayoutDashboard },
  { to: "/supplier/profile", label: "Profil entreprise", icon: UserCircle },
  { to: "/supplier/building-photos", label: "Photos du bâtiment", icon: Camera },
  { to: "/supplier/products", label: "Catalogue produits", icon: Package },
  { to: "/supplier/requests", label: "Demandes reçues", icon: Inbox },
  { to: "/supplier/quotations", label: "Devis soumis", icon: FileCheck },
  { to: "/supplier/returns", label: "Retours & réclamations", icon: RotateCcw },
  { to: "/supplier/analytics", label: "Analytique", icon: BarChart3 },
];

export function SupplierLayout({ children }: { children: ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  if (!isLoading && (!user || user.role !== "supplier")) {
    return (
      <div className="min-h-screen bg-tint flex items-center justify-center px-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-tint text-[#0C0600] ring-1 ring-black/[0.08]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="font-heading text-xl font-bold text-[#0C0600]">
              {user ? "Accès réservé aux fournisseurs" : "Connexion fournisseur requise"}
            </h1>
            <p className="text-sm text-muted">
              {user
                ? "Votre compte actuel n'est pas un compte fournisseur. Connectez-vous avec un compte fournisseur pour accéder à cet espace."
                : "Connectez-vous à votre compte fournisseur pour gérer votre catalogue et vos demandes de devis."}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Link to="/login?redirect=/supplier/dashboard">
                <Button variant="primary">Se connecter</Button>
              </Link>
              <Link to="/become-a-supplier">
                <Button variant="outline">Devenir fournisseur</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-black/[0.08] w-[256px]">
      <div className="flex items-center justify-between border-b border-black/[0.06] px-4 h-16 shrink-0">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0C0600] text-white">
            <Building2 className="h-4 w-4 text-[#F97316]" />
          </div>
          <div>
            <div className="font-heading text-sm font-bold text-[#0C0600] leading-none">
              BatiMatch <span className="text-[#F97316]">AI</span>
            </div>
            <div className="mt-0.5 text-[11px] text-muted">Espace Fournisseur</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Fermer le menu"
          className="lg:hidden p-1 text-ink"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {SUPPLIER_NAV.map((item) => {
          const Icon = item.icon;
          const active = location.pathname.startsWith(item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors",
                active ? "text-[#A7510F] font-semibold" : "text-muted hover:bg-tint hover:text-ink",
              )}
            >
              {active && (
                <motion.span
                  layoutId="supplier-nav-active"
                  transition={{ type: "spring", stiffness: 360, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-[#FDF1E8] ring-1 ring-[#F6BE93]"
                />
              )}
              <Icon className="relative z-10 h-4 w-4 shrink-0 text-[#EB7215]" />
              <span className="relative z-10">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-black/[0.06] p-3 space-y-2 text-xs">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-muted hover:bg-tint hover:text-ink transition-colors"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Voir le site public
        </Link>
        {user && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-tint px-3 py-2 ring-1 ring-black/[0.06]">
            <div className="truncate">
              <div className="font-semibold text-ink truncate">{user.full_name}</div>
              <div className="text-[11px] text-muted truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                void logout().then(() => navigate("/"));
              }}
              title="Se déconnecter"
              aria-label="Se déconnecter"
              className="p-1 text-muted hover:text-ink cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-tint text-ink">
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0">{sidebarContent}</aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-14 items-center justify-between border-b border-black/[0.06] bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#0C0600]"
          >
            <Menu className="h-5 w-5" />
            Menu fournisseur
          </button>
          <span className="font-heading text-sm font-bold text-[#0C0600]">
            BatiMatch <span className="text-[#F97316]">Pro</span>
          </span>
        </header>

        <EmailVerificationBanner />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0C0600]/45 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </div>
  );
}
