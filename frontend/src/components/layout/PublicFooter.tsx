import { Building2 } from "lucide-react";
import { Link } from "react-router-dom";

export function PublicFooter() {
  return (
    <footer
      data-dark-section="true"
      className="bg-[#0C0600] text-white border-t border-white/10"
    >
      <div className="ed-wrap py-16 sm:py-20">
        <div className="flex flex-col gap-12 lg:flex-row lg:items-start">
          {/* Brand pushed left */}
          <div className="lg:mr-auto max-w-sm">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-white/10 ring-1 ring-white/15">
                <Building2 className="h-4 w-4 text-[#F97316]" />
              </span>
              <span className="text-[17px] font-medium tracking-[-0.02em] text-white">
                BatiMatch <span className="text-[#F97316]">AI</span>
              </span>
            </Link>
            <p className="mt-4 text-[14px] leading-relaxed text-white/60">
              Plateforme marocaine d&apos;approvisionnement BTP assistée par IA : fournisseurs
              vérifiés, catalogues réels et comparaison transparente de devis.
            </p>
          </div>

          {/* 3 Compact Editorial Columns */}
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 sm:gap-14">
            <div>
              <h4 className="text-[12px] font-normal text-white/45">Découverte</h4>
              <ul className="mt-4 space-y-2.5 text-[14px] text-white/80">
                <li>
                  <Link to="/suppliers" className="hover:text-[#F97316] transition-colors">
                    Annuaire fournisseurs
                  </Link>
                </li>
                <li>
                  <Link to="/materials" className="hover:text-[#F97316] transition-colors">
                    Catalogue matériaux
                  </Link>
                </li>
                <li>
                  <Link to="/how-it-works" className="hover:text-[#F97316] transition-colors">
                    Comment ça marche
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-[12px] font-normal text-white/45">Plateforme</h4>
              <ul className="mt-4 space-y-2.5 text-[14px] text-white/80">
                <li>
                  <Link to="/app/chat" className="hover:text-[#F97316] transition-colors">
                    Assistant IA achats
                  </Link>
                </li>
                <li>
                  <Link to="/app/rfqs" className="hover:text-[#F97316] transition-colors">
                    Mes demandes de devis
                  </Link>
                </li>
                <li>
                  <Link to="/become-a-supplier" className="hover:text-[#F97316] transition-colors">
                    Devenir fournisseur
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-[12px] font-normal text-white/45">Contact</h4>
              <ul className="mt-4 space-y-2.5 text-[14px] text-white/80">
                <li>
                  <a
                    href="mailto:contact@batimatch.ma"
                    className="hover:text-[#F97316] transition-colors"
                  >
                    contact@batimatch.ma
                  </a>
                </li>
                <li>
                  <Link to="/login" className="hover:text-[#F97316] transition-colors">
                    Connexion compte
                  </Link>
                </li>
                <li className="font-mono text-[12px] text-white/45">Maroc • FR / Darija</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Hairline-bordered Base Row */}
        <div className="mt-14 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-white/12 pt-6 text-[13px] text-white/50">
          <span>© 2026 BatiMatch AI — Approvisionnement BTP, Maroc.</span>
          <span>Langue : Français (LTR)</span>
        </div>
      </div>
    </footer>
  );
}
