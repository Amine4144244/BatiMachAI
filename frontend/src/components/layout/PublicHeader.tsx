import {
  ArrowRight,
  Building2,
  Compass,
  Home,
  LogOut,
  Package,
  Search,
  User,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const DESKTOP_LINKS = [
  { to: "/", label: "Accueil", end: true },
  { to: "/suppliers", label: "Fournisseurs" },
  { to: "/materials", label: "Matériaux" },
  { to: "/how-it-works", label: "Comment ça marche" },
];

function useOverDarkBand() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const check = () => {
      const darkEls = document.querySelectorAll<HTMLElement>('[data-dark-section="true"]');
      let hit = false;
      darkEls.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= 72 && rect.bottom >= 24) {
          hit = true;
        }
      });
      setIsDark(hit);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  return isDark;
}

export function PublicHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const overDark = useOverDarkBand();

  const accountPath =
    user?.role === "admin"
      ? "/admin/dashboard"
      : user?.role === "supplier"
        ? "/supplier/dashboard"
        : "/app/rfqs";

  const accountLabel =
    user?.role === "admin"
      ? "Admin"
      : user?.role === "supplier"
        ? "Espace pro"
        : "Mes devis";

  return (
    <>
      {/* Desktop Floating Centered Pill Navbar (>= 768px) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 hidden md:flex justify-center pt-4 px-4">
        <header
          className={cn(
            "pointer-events-auto flex h-13 w-full max-w-[960px] items-center justify-between gap-4 rounded-full px-3 pl-4 backdrop-blur-md transition-colors duration-200 shadow-[0_2px_16px_rgba(0,0,0,0.08)] ring-1",
            overDark
              ? "bg-[#0C0600]/92 text-white ring-white/15"
              : "bg-white/88 text-ink ring-black/[0.08]",
          )}
        >
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0C0600] text-white ring-1 ring-white/15">
              <Building2 className="h-4 w-4 text-[#F97316]" />
            </div>
            <span className="font-heading text-sm font-bold tracking-tight">
              BatiMatch <span className="text-[#F97316]">AI</span>
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {DESKTOP_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors",
                    isActive
                      ? overDark
                        ? "bg-white/12 text-[#F97316] font-semibold"
                        : "bg-[#FDF1E8] text-[#A7510F] font-semibold"
                      : overDark
                        ? "text-white/75 hover:text-white"
                        : "text-muted hover:text-ink",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/materials"
              title="Rechercher des matériaux"
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
                overDark
                  ? "text-white/75 hover:bg-white/10 hover:text-white"
                  : "text-muted hover:bg-tint hover:text-ink",
              )}
            >
              <Search className="h-4 w-4" />
            </Link>

            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
                overDark
                  ? "ring-white/15 text-white/80"
                  : "ring-black/[0.08] bg-tint text-muted",
              )}
            >
              FR
            </span>

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to={accountPath}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F97316] px-3.5 text-[13px] font-semibold text-white hover:bg-[#EA6A0C] transition-colors"
                >
                  <User className="h-3.5 w-3.5" />
                  {accountLabel}
                </Link>
                <button
                  type="button"
                  onClick={() => void logout().then(() => navigate("/"))}
                  title="Se déconnecter"
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer",
                    overDark
                      ? "text-white/70 hover:bg-white/10 hover:text-white"
                      : "text-muted hover:bg-tint hover:text-ink",
                  )}
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F97316] px-4 text-[13px] font-semibold text-white hover:bg-[#EA6A0C] transition-colors"
              >
                Connexion
              </Link>
            )}
          </div>
        </header>
      </div>

      {/* Mobile Minimal Top Bar (< 768px) */}
      <header className="sticky top-0 z-40 flex h-13 items-center justify-between border-b border-black/[0.06] bg-white/90 px-4 backdrop-blur-md md:hidden">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0C0600] text-white">
            <Building2 className="h-4 w-4 text-[#F97316]" />
          </div>
          <span className="font-heading text-sm font-bold tracking-tight text-ink">
            BatiMatch <span className="text-[#F97316]">AI</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-tint px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-black/[0.08]">
            FR
          </span>
          {user && (
            <button
              type="button"
              onClick={() => void logout().then(() => navigate("/"))}
              className="rounded-full p-1.5 text-muted hover:text-ink"
              aria-label="Se déconnecter"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Mobile Bottom Floating Pill Bar (< 768px) */}
      <nav className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 md:hidden pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#0C0600]/92 px-2 py-1.5 text-white shadow-[0_6px_24px_rgba(0,0,0,0.22)] ring-1 ring-white/15 backdrop-blur-md">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                "flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium",
                isActive ? "bg-white/15 text-[#F97316]" : "text-white/80",
              )
            }
          >
            <Home className="h-3.5 w-3.5" />
            Accueil
          </NavLink>
          <NavLink
            to="/suppliers"
            className={({ isActive }) =>
              cn(
                "flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium",
                isActive ? "bg-white/15 text-[#F97316]" : "text-white/80",
              )
            }
          >
            <Compass className="h-3.5 w-3.5" />
            Fourn.
          </NavLink>
          <NavLink
            to="/materials"
            className={({ isActive }) =>
              cn(
                "flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium",
                isActive ? "bg-white/15 text-[#F97316]" : "text-white/80",
              )
            }
          >
            <Package className="h-3.5 w-3.5" />
            Prod.
          </NavLink>
          <Link
            to={user ? accountPath : "/login"}
            className="ml-0.5 rounded-full bg-[#F97316] px-3.5 py-1.5 text-xs font-semibold text-white"
          >
            {user ? accountLabel : "Connexion"}
          </Link>
        </div>
      </nav>

      {/* Desktop Bottom-Right B2B Supplier Dock */}
      {(!user || user.role === "buyer") && (
        <Link
          to="/become-a-supplier"
          className="group fixed bottom-5 right-5 z-30 hidden md:inline-flex items-center gap-2 rounded-full bg-[#0C0600] px-4 py-2 text-xs font-medium text-white shadow-[0_4px_18px_rgba(0,0,0,0.18)] ring-1 ring-white/15 transition-colors hover:bg-[#1C1008]"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#F97316]" />
          <span>Vous êtes fournisseur ?</span>
          <span className="inline-flex items-center gap-1 font-semibold text-[#F97316]">
            Rejoindre
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      )}
    </>
  );
}
