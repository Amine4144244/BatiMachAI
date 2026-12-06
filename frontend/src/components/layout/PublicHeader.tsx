import { Building2, ChevronDown, LogOut, Menu, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { RollText } from "@/components/shared/EditorialPrimitives";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

function useHeaderAppearance(fullBleedHero: boolean) {
  const [mode, setMode] = useState<"video" | "dark" | "light">(fullBleedHero ? "video" : "light");

  useEffect(() => {
    const update = () => {
      const y = window.scrollY;
      const heroEl = document.querySelector<HTMLElement>('[data-hero-video="true"]');
      if (fullBleedHero && heroEl) {
        const rect = heroEl.getBoundingClientRect();
        if (rect.bottom > 84 && y >= 0) {
          setMode("video");
          return;
        }
      }

      const darkEls = document.querySelectorAll<HTMLElement>('[data-dark-section="true"]');
      let hitDark = false;
      darkEls.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= 72 && rect.bottom >= 24) {
          hitDark = true;
        }
      });

      setMode(hitDark ? "dark" : "light");
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [fullBleedHero]);

  return mode;
}

export function PublicHeader({ fullBleedHero = false }: { fullBleedHero?: boolean }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const mode = useHeaderAppearance(fullBleedHero);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setDropdownOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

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

  const isLightInk = mode === "video" || mode === "dark";

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-50 h-[72px] w-full transition-colors duration-250",
          mode === "video" && "bg-transparent text-white",
          mode === "dark" &&
            "bg-[#0C0600]/86 text-white backdrop-blur-[20px] backdrop-saturate-[180%] border-b border-white/10",
          mode === "light" &&
            "bg-white/82 text-[#0C0600] backdrop-blur-[20px] backdrop-saturate-[180%] border-b border-[rgba(12,6,0,0.08)]",
        )}
      >
        <div className="ed-wrap flex h-full items-center gap-4">
          {/* Left Wordmark */}
          <Link to="/" className="inline-flex items-center gap-2.5 shrink-0">
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-[7px] transition-colors",
                isLightInk ? "bg-white/14 ring-1 ring-white/20" : "bg-[#0C0600]",
              )}
            >
              <Building2 className="h-4 w-4 text-[#F97316]" />
            </span>
            <span className="text-[16px] font-medium tracking-[-0.025em] whitespace-nowrap">
              BatiMatch <span className="text-[#F97316]">AI</span>
            </span>
          </Link>

          <div className="flex-1" />

          {/* Desktop 3-link Navigation + Single Pill CTA */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-[15px] font-normal"
          >
            {/* Dropdown: Explorer */}
            <div
              className="relative"
              onMouseEnter={() => setDropdownOpen(true)}
              onMouseLeave={() => setDropdownOpen(false)}
            >
              <button
                type="button"
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen((o) => !o)}
                className={cn(
                  "inline-flex items-center gap-1 py-2 transition-opacity cursor-pointer",
                  isLightInk ? "text-white/90 hover:text-white" : "text-[#0C0600]/80 hover:text-[#0C0600]",
                )}
              >
                <span>Catalogue</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-200",
                    dropdownOpen && "rotate-180",
                  )}
                />
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 top-full pt-2">
                  <div className="min-w-[224px] rounded-[14px] bg-white p-2 text-[#0C0600] shadow-[0_12px_32px_rgba(12,6,0,0.12),0_2px_6px_rgba(12,6,0,0.06),0_0_0_1px_rgba(12,6,0,0.06)]">
                    <Link
                      to="/suppliers"
                      className="block rounded-[10px] px-3 py-2.5 text-[14px] hover:bg-[#F8F9FA] transition-colors"
                    >
                      <div className="font-medium text-[#0C0600]">Annuaire fournisseurs</div>
                      <div className="text-[12px] text-[#64748B]">Vérifiés RC / ICE au Maroc</div>
                    </Link>
                    {(!user || user.role === "buyer") && <Link
                      to="/app/suppliers/map"
                      className="block rounded-[10px] px-3 py-2.5 text-[14px] hover:bg-[#F8F9FA] transition-colors"
                    >
                      <div className="font-medium text-[#0C0600]">Carte des fournisseurs</div>
                      <div className="text-[12px] text-[#64748B]">Espace acheteurs</div>
                    </Link>}
                    <Link
                      to="/materials"
                      className="block rounded-[10px] px-3 py-2.5 text-[14px] hover:bg-[#F8F9FA] transition-colors"
                    >
                      <div className="font-medium text-[#0C0600]">Catalogue matériaux</div>
                      <div className="text-[12px] text-[#64748B]">Fiches techniques &amp; tarifs</div>
                    </Link>
                    <Link
                      to="/app/chat"
                      className="block rounded-[10px] px-3 py-2.5 text-[14px] hover:bg-[#FDF1E8] transition-colors"
                    >
                      <div className="font-medium text-[#A7510F]">Assistant IA achats</div>
                      <div className="text-[12px] text-[#64748B]">Recherche FR &amp; darija</div>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <NavLink
              to="/how-it-works"
              className={({ isActive }) =>
                cn(
                  "py-2 transition-opacity whitespace-nowrap",
                  isLightInk
                    ? isActive
                      ? "text-white font-medium"
                      : "text-white/85 hover:text-white"
                    : isActive
                      ? "text-[#EB7215] font-medium"
                      : "text-[#0C0600]/80 hover:text-[#0C0600]",
                )
              }
            >
              Comment ça marche
            </NavLink>

            <NavLink
              to="/become-a-supplier"
              className={({ isActive }) =>
                cn(
                  "py-2 transition-opacity whitespace-nowrap",
                  isLightInk
                    ? isActive
                      ? "text-white font-medium"
                      : "text-white/85 hover:text-white"
                    : isActive
                      ? "text-[#EB7215] font-medium"
                      : "text-[#0C0600]/80 hover:text-[#0C0600]",
                )
              }
            >
              Devenir fournisseur
            </NavLink>
          </nav>

          {/* Right Single Compact Pill CTA */}
          <div className="hidden md:flex items-center gap-2 shrink-0 pl-2">
            {user ? (
              <>
                <Link
                  to={accountPath}
                  className={cn(
                    "ed-roll-trigger inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14px] font-medium whitespace-nowrap transition-colors",
                    isLightInk
                      ? "bg-white text-[#0C0600] hover:bg-[#FDF1E8]"
                      : "bg-[#0C0600] text-white hover:bg-[#1C1008]",
                  )}
                >
                  <User className="h-3.5 w-3.5 text-[#F97316]" />
                  <RollText>{accountLabel}</RollText>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout().then(() => navigate("/"))}
                  title="Se déconnecter"
                  aria-label="Se déconnecter"
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer",
                    isLightInk
                      ? "text-white/80 hover:bg-white/10 hover:text-white"
                      : "text-[#64748B] hover:bg-[#F8F9FA] hover:text-[#0C0600]",
                  )}
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className={cn(
                  "ed-roll-trigger inline-flex h-10 items-center rounded-full px-5 text-[14px] font-medium whitespace-nowrap transition-colors",
                  isLightInk
                    ? "bg-white text-[#0C0600] hover:bg-[#FDF1E8]"
                    : "bg-[#0C0600] text-white hover:bg-[#F97316]",
                )}
              >
                <RollText>Connexion</RollText>
              </Link>
            )}
          </div>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={mobileOpen}
            className={cn(
              "flex md:hidden h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer",
              isLightInk
                ? "bg-white/14 text-white ring-1 ring-white/20"
                : "bg-[#F8F9FA] text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.08)]",
            )}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Fullscreen Editorial Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 top-[72px] z-40 flex flex-col justify-between bg-white px-6 py-8 md:hidden overflow-y-auto border-t border-[rgba(12,6,0,0.08)]">
          <nav className="flex flex-col gap-5 text-[22px] font-normal tracking-[-0.02em] text-[#0C0600]">
            <Link to="/" className="py-1 hover:text-[#EB7215]">
              Accueil
            </Link>
            <Link to="/suppliers" className="py-1 hover:text-[#EB7215]">
              Annuaire fournisseurs
            </Link>
            {(!user || user.role === "buyer") && <Link to="/app/suppliers/map" className="py-1 hover:text-[#EB7215]">Carte des fournisseurs</Link>}
            <Link to="/materials" className="py-1 hover:text-[#EB7215]">
              Catalogue matériaux
            </Link>
            <Link to="/how-it-works" className="py-1 hover:text-[#EB7215]">
              Comment ça marche
            </Link>
            <Link to="/become-a-supplier" className="py-1 hover:text-[#EB7215]">
              Devenir fournisseur
            </Link>
          </nav>

          <div className="space-y-3 pt-8 border-t border-[rgba(12,6,0,0.1)]">
            {user ? (
              <>
                <Link
                  to={accountPath}
                  className="flex h-12 w-full items-center justify-center rounded-full bg-[#0C0600] text-[15px] font-medium text-white"
                >
                  {accountLabel}
                </Link>
                <button
                  type="button"
                  onClick={() => void logout().then(() => navigate("/"))}
                  className="flex h-12 w-full items-center justify-center rounded-full text-[15px] font-medium text-[#0C0600] shadow-[inset_0_0_0_1px_rgba(12,6,0,0.28)]"
                >
                  Se déconnecter
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="flex h-12 w-full items-center justify-center rounded-full bg-[#F97316] text-[15px] font-medium text-white"
              >
                Connexion
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
