import { Building2 } from "lucide-react";
import { Link } from "react-router-dom";
import Noise from "@/components/Noise";

export function PublicFooter() {
  return (
    <footer
      data-dark-section="true"
      className="relative overflow-hidden dark-espresso-band border-t border-white/10 text-white pb-20 md:pb-0"
    >
      <Noise opacity={0.045} fps={0} contrast={0.5} blendMode="overlay" zIndex={0} />
      <div className="relative z-10 mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                <Building2 className="h-4 w-4 text-[#F97316]" />
              </div>
              <span className="font-heading text-base font-bold text-white">
                BatiMatch <span className="text-[#F97316]">AI</span>
              </span>
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/60">
              Plateforme d&apos;approvisionnement BTP assistée par IA pour identifier des
              fournisseurs vérifiés au Maroc et comparer vos devis en toute transparence.
            </p>
            <p className="mt-2.5 font-mono text-[11px] uppercase tracking-wider text-[#F2A162]">
              Approvisionnement BTP • Maroc
            </p>
          </div>

          <div>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Découverte
            </h4>
            <ul className="mt-3 space-y-2 text-[13px] text-white/75">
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
              <li>
                <Link to="/become-a-supplier" className="hover:text-[#F97316] transition-colors">
                  Devenir fournisseur
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Plateforme
            </h4>
            <ul className="mt-3 space-y-2 text-[13px] text-white/75">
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
                <a
                  href="mailto:contact@batimatch.ma"
                  className="hover:text-[#F97316] transition-colors"
                >
                  contact@batimatch.ma
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/45">
          <span>© 2026 BatiMatch AI — Maroc. Tous droits réservés.</span>
          <span>Langue active : Français (LTR)</span>
        </div>
      </div>
    </footer>
  );
}
