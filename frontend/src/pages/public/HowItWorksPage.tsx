import { ArrowRight, CheckCircle2, FileText, Search, ShieldCheck } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { EditorialPillLink, StageVideo } from "@/components/shared/EditorialPrimitives";
import { ScrollProgressBar } from "@/components/ui/MotionPrimitives";

export function HowItWorksPage() {
  return (
    <PublicLayout>
      <ScrollProgressBar />

      {/* Editorial Centered Hero */}
      <section className="border-b border-[rgba(12,6,0,0.08)] bg-white">
        <div className="ed-wrap py-14 sm:py-20 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#EB7215]">
            Transparence &amp; Méthode
          </p>
          <h1 className="ed-h-l mx-auto mt-3 max-w-[16ch] text-[#0C0600]">
            Comment fonctionne BatiMatch AI.
          </h1>
          <p className="ed-lede mx-auto mt-4 max-w-[46ch] text-[#64748B]">
            De la description de votre chantier en langage naturel à la comparaison structurée des
            devis fournisseurs.
          </p>
        </div>
      </section>

      {/* Contained Video Stage + 3 Editorial Workflow Cards */}
      <section className="py-14 sm:py-20">
        <div className="ed-wide">
          <div className="ed-stage ed-stage-grow">
            <StageVideo src="/videos/operations.mp4" poster="/images/hero-construction.jpg" />
          </div>
        </div>

        <div className="ed-wrap pt-14 sm:pt-20">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                num: "01",
                icon: Search,
                title: "Décrivez vos besoins",
                body: "Indiquez les matériaux, quantités, normes (CPJ 45, HA Ø12…) et votre ville de livraison en français ou en darija.",
              },
              {
                num: "02",
                icon: ShieldCheck,
                title: "Matching réel & transparent",
                body: "Notre agent interroge uniquement la base de fournisseurs réels, vérifie leurs zones de livraison et explique chaque correspondance.",
              },
              {
                num: "03",
                icon: FileText,
                title: "Envoyez vos RFQ & comparez",
                body: "Confirmez votre demande de devis et comparez prix HT, transport, TVA, délais et validité dans un tableau clair.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.num}
                  className="rounded-[24px] bg-[#F8F9FA] p-2.5 ring-1 ring-[rgba(12,6,0,0.08)]"
                >
                  <div className="h-full rounded-[18px] bg-white p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#EB7215]">
                        ÉTAPE {item.num}
                      </span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FDF1E8] text-[#EB7215] ring-1 ring-[#F6BE93]">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <h2 className="text-[20px] font-medium tracking-[-0.02em] text-[#0C0600]">
                      {item.title}
                    </h2>
                    <p className="text-[14px] leading-relaxed text-[#64748B]">{item.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dark Espresso Commitments Band */}
      <section data-dark-section="true" className="bg-[#0C0600] text-white py-20 sm:py-24">
        <div className="ed-wrap">
          <div className="grid gap-12 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#F2A162]">
                Garde-fous déterministes
              </p>
              <h2 className="ed-h-l max-w-[14ch] text-white">Nos engagements de fiabilité.</h2>
              <ul className="space-y-3.5 text-[15px] text-white/80">
                {[
                  "Aucun fournisseur, tarif ou stock n'est jamais inventé par l'IA.",
                  "Lorsqu'un prix unitaire n'est pas confirmé par le fournisseur, la mention « Prix sur demande » s'affiche clairement.",
                  "Aucune demande commerciale (RFQ) n'est envoyée sans votre confirmation explicite.",
                  "Chaque fournisseur vérifié a soumis ses pièces justificatives (RC / ICE) pour validation.",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-3">
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#F97316]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-3 flex flex-wrap gap-3">
                <EditorialPillLink
                  to="/app/chat"
                  variant="light"
                  label="Ouvrir l'assistant IA"
                  trailingIcon={<ArrowRight className="h-4 w-4" />}
                />
                <EditorialPillLink
                  to="/become-a-supplier"
                  variant="outline-dark"
                  label="Inscrire votre entreprise"
                />
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-[24px] ring-1 ring-white/15">
                <img
                  src="/images/b2b-depot.jpg"
                  alt="Dépôt logistique matériaux de construction"
                  className="h-72 w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
