import { CheckCircle2, FileSpreadsheet, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { EditorialInlineLink } from "@/components/shared/EditorialPrimitives";
import { cn } from "@/lib/utils";

interface StackCardData {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  linkLabel: string;
  linkTo: string;
  stickyTopClass: string;
}

const STACK_CARDS: StackCardData[] = [
  {
    id: "extract",
    eyebrow: "01 • FR & DARIJA",
    title: "Comprenez chaque demande chantier.",
    description:
      "L'assistant extrait matériaux, dosages, normes et ville de livraison sans exiger de formulaire rigide.",
    linkLabel: "Tester l'assistant",
    linkTo: "/app/chat",
    stickyTopClass: "lg:top-[88px]",
  },
  {
    id: "match",
    eyebrow: "02 • CATALOGUES RÉELS",
    title: "Ciblez des fournisseurs vérifiés.",
    description:
      "Seules les fiches réelles et zones livrées remontent. Aucun tarif non confirmé n'est jamais inventé.",
    linkLabel: "Parcourir l'annuaire",
    linkTo: "/suppliers",
    stickyTopClass: "lg:top-[104px]",
  },
  {
    id: "rfq",
    eyebrow: "03 • RFQ CONTRÔLÉ",
    title: "Validez avant chaque envoi.",
    description:
      "Votre brouillon RFQ récapitule quantités et destinataires. Rien ne part sans votre confirmation explicite.",
    linkLabel: "Voir la méthode",
    linkTo: "/how-it-works",
    stickyTopClass: "lg:top-[120px]",
  },
  {
    id: "compare",
    eyebrow: "04 • DEVIS DÉTERMINISTES",
    title: "Comparez HT, transport et TTC.",
    description:
      "Visualisez les offres structurées côte à côte : prix unitaire, transport, TVA 20 %, validité et délai.",
    linkLabel: "Explorer les matériaux",
    linkTo: "/materials",
    stickyTopClass: "lg:top-[136px]",
  },
];

function StackMockup({ id }: { id: string }) {
  if (id === "extract") {
    return (
      <div className="p-5 sm:p-6 text-left">
        <div className="flex items-center justify-between border-b border-[rgba(12,6,0,0.08)] pb-3">
          <div className="flex items-center gap-2 text-[12px] font-medium text-[#0C0600]">
            <Sparkles className="h-3.5 w-3.5 text-[#EB7215]" />
            Extraction structurée du besoin
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#26865B]">
            <span className="ed-st-pulse h-1.5 w-1.5 rounded-full bg-[#26865B]" />
            FR / Darija
          </span>
        </div>

        <div className="mt-4 rounded-[10px] bg-[#F8F9FA] p-3.5 text-[13px] text-[#0C0600] ring-1 ring-[rgba(12,6,0,0.07)]">
          &laquo; Khassni 500 sacs ciment CPJ 45 + 3 tonnes fer HA 12 à Rabat &raquo;
        </div>

        <svg className="mx-auto my-2 h-5 w-24 text-[#EB7215]" viewBox="0 0 96 20" fill="none">
          <line
            x1="48"
            y1="0"
            x2="48"
            y2="20"
            stroke="currentColor"
            strokeWidth="1.5"
            className="ed-sa-flow"
          />
        </svg>

        <div className="grid grid-cols-3 gap-2.5 text-[12px]">
          <div className="rounded-[8px] bg-[#FDF1E8] p-2.5 ring-1 ring-[#F6BE93]">
            <div className="font-mono text-[10px] text-[#A7510F]">POSTE 01</div>
            <div className="mt-0.5 font-medium text-[#0C0600]">Ciment CPJ 45</div>
            <div className="font-mono text-[11px] tabular-nums text-[#64748B]">500 sacs</div>
          </div>
          <div className="rounded-[8px] bg-[#FDF1E8] p-2.5 ring-1 ring-[#F6BE93]">
            <div className="font-mono text-[10px] text-[#A7510F]">POSTE 02</div>
            <div className="mt-0.5 font-medium text-[#0C0600]">Fer à béton HA</div>
            <div className="font-mono text-[11px] tabular-nums text-[#64748B]">3 t • Ø12</div>
          </div>
          <div className="rounded-[8px] bg-[#F8F9FA] p-2.5 ring-1 ring-[rgba(12,6,0,0.08)]">
            <div className="font-mono text-[10px] text-[#64748B]">LIVRAISON</div>
            <div className="mt-0.5 flex items-center gap-1 font-medium text-[#0C0600]">
              <MapPin className="h-3 w-3 text-[#EB7215]" />
              Rabat
            </div>
            <div className="font-mono text-[11px] text-[#64748B]">Zone vérifiée</div>
          </div>
        </div>
      </div>
    );
  }

  if (id === "match") {
    return (
      <div className="p-5 sm:p-6 text-left">
        <div className="flex items-center justify-between border-b border-[rgba(12,6,0,0.08)] pb-3">
          <div className="flex items-center gap-2 text-[12px] font-medium text-[#0C0600]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#26865B]" />
            Base fournisseurs réels — Rabat-Salé-Kénitra
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">0 hallucination</span>
        </div>

        <div className="mt-3 divide-y divide-[rgba(12,6,0,0.07)] text-[12px]">
          <div className="flex items-center justify-between py-2.5">
            <div>
              <div className="font-medium text-[#0C0600]">Atlas Matériaux</div>
              <div className="text-[11px] text-[#64748B]">Grossiste • Rabat, Salé, Témara</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#26865B]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#26865B]">
                Vérifié RC/ICE
              </span>
              <span className="font-mono tabular-nums text-[#0C0600]">Tarif confirmé</span>
            </div>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <div>
              <div className="font-medium text-[#0C0600]">Maghreb Acier</div>
              <div className="text-[11px] text-[#64748B]">Distributeur • Casablanca → Rabat</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#26865B]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#26865B]">
                Vérifié RC/ICE
              </span>
              <span className="rounded-full bg-[#FDF1E8] px-2.5 py-0.5 font-mono text-[11px] text-[#A7510F]">
                Prix sur demande
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === "rfq") {
    return (
      <div className="p-5 sm:p-6 text-left">
        <div className="flex items-center justify-between border-b border-[rgba(12,6,0,0.08)] pb-3">
          <span className="text-[12px] font-medium text-[#0C0600]">
            Brouillon RFQ prêt pour validation
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF1E8] px-2.5 py-0.5 text-[11px] font-medium text-[#A7510F]">
            <span className="ed-st-pulse h-1.5 w-1.5 rounded-full bg-[#F97316]" />
            Confirmation requise
          </span>
        </div>

        <div className="mt-3.5 grid gap-3 sm:grid-cols-2 text-[12px]">
          <div className="rounded-[10px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.07)]">
            <div className="text-[11px] text-[#64748B]">Destinataires sélectionnés</div>
            <div className="mt-1 font-medium text-[#0C0600]">2 fournisseurs vérifiés</div>
            <div className="mt-1 font-mono text-[11px] text-[#64748B]">Casablanca / Rabat</div>
          </div>
          <div className="rounded-[10px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.07)]">
            <div className="text-[11px] text-[#64748B]">Statut d&apos;envoi</div>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-[#0C0600]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#F97316]" />
              En attente de votre clic
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#64748B]">Contrôle humain 100 %</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 text-left">
      <div className="flex items-center justify-between border-b border-[rgba(12,6,0,0.08)] pb-3">
        <div className="flex items-center gap-2 text-[12px] font-medium text-[#0C0600]">
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#EB7215]" />
          Tableau comparatif des devis reçus
        </div>
        <span className="font-mono text-[11px] text-[#64748B]">Calcul déterministe</span>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="text-left text-[11px] text-[#64748B] border-b border-[rgba(12,6,0,0.07)]">
              <th className="pb-2 font-normal">Fournisseur</th>
              <th className="pb-2 font-normal">Total HT</th>
              <th className="pb-2 font-normal">Transport</th>
              <th className="pb-2 font-normal">TVA 20 %</th>
              <th className="pb-2 font-normal text-right">Délai</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgba(12,6,0,0.06)] font-mono tabular-nums">
            <tr>
              <td className="py-2.5 font-sans font-medium text-[#0C0600]">Offre A • Vérifié</td>
              <td className="py-2.5 text-[#0F172A]">Sous-total HT</td>
              <td className="py-2.5 text-[#64748B]">Inclus zone</td>
              <td className="py-2.5 text-[#64748B]">20 %</td>
              <td className="py-2.5 text-right text-[#26865B]">48 h</td>
            </tr>
            <tr>
              <td className="py-2.5 font-sans font-medium text-[#0C0600]">Offre B • Vérifié</td>
              <td className="py-2.5 text-[#0F172A]">Sous-total HT</td>
              <td className="py-2.5 text-[#64748B]">Chiffré</td>
              <td className="py-2.5 text-[#64748B]">20 %</td>
              <td className="py-2.5 text-right text-[#EB7215]">72 h</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function EditorialStackShowcase() {
  return (
    <section className="pt-28 pb-10 sm:pt-36">
      <div className="ed-wrap">
        <div className="mx-auto max-w-[660px] text-center">
          <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#EB7215]">
            Méthode BatiMatch
          </p>
          <h2 className="ed-h-l mt-3 text-[#0C0600]">
            Du besoin brut au devis comparé.
          </h2>
          <p className="ed-lede mx-auto mt-4 max-w-[44ch] text-[#64748B]">
            Quatre étapes structurées sur des catalogues réels, sans prix inventé ni envoi
            automatique.
          </p>
        </div>

        <div className="mx-auto mt-14 sm:mt-18 max-w-[880px] space-y-8 sm:space-y-12">
          {STACK_CARDS.map((card) => (
            <div
              key={card.id}
              className={cn(
                "ed-scard lg:sticky pt-10 sm:pt-14 px-5 sm:px-12 pb-0 text-center overflow-hidden",
                card.stickyTopClass,
              )}
            >
              <p className="font-mono text-[11px] tracking-[0.08em] text-[#EB7215]">
                {card.eyebrow}
              </p>
              <h3 className="ed-h-stack mx-auto mt-3 max-w-[16ch] text-[#0C0600]">
                {card.title}
              </h3>
              <p className="mx-auto mt-4 max-w-[36ch] text-[15px] leading-relaxed text-[#64748B]">
                {card.description}
              </p>
              <div className="mt-5">
                <EditorialInlineLink to={card.linkTo} label={card.linkLabel} />
              </div>

              {/* Bottom-docked animated product UI window clipped flush at bottom edge */}
              <div className="mx-auto mt-8 sm:mt-10 max-w-[680px] rounded-t-[12px] bg-white shadow-[0_30px_70px_-20px_rgba(12,6,0,0.28),0_0_0_1px_rgba(12,6,0,0.08)]">
                <StackMockup id={card.id} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
