import { ArrowRight, CheckCircle2, FileText, Search, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import Beams from "@/components/Beams";
import BlurText from "@/components/BlurText";
import Magnet from "@/components/Magnet";
import Noise from "@/components/Noise";
import SpotlightCard from "@/components/SpotlightCard";
import TiltedCard from "@/components/TiltedCard";
import Topography from "@/components/Topography";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ScrollProgressBar, ScrollReveal } from "@/components/ui/MotionPrimitives";

export function HowItWorksPage() {
  return (
    <PublicLayout>
      <ScrollProgressBar />

      {/* Topography Architectural Hero */}
      <section className="relative overflow-hidden border-b border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-0 opacity-65">
          <Topography
            color="#EB7215"
            lineCount={26}
            lineWidth={1}
            speed={0.3}
            opacity={0.3}
            lightMode
            mouseInteraction
            hoverEffect="lift"
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-dashed-grid-fade opacity-65" />

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 py-14 lg:px-6 text-center">
          <Badge variant="orange">Transparence &amp; Méthode</Badge>
          <h1 className="mx-auto mt-3 max-w-2xl font-heading text-[clamp(1.85rem,3.6vw,2.9rem)] font-extrabold leading-[1.08] tracking-[-0.025em] text-[#0C0600]">
            <BlurText
              as="span"
              text="Comment fonctionne BatiMatch AI ?"
              animateBy="words"
              effect="focus"
              delay={35}
              blur={4}
              trigger="load"
              className="justify-center"
            />
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted">
            De la description de votre chantier en langage naturel à la comparaison structurée des
            devis fournisseurs.
          </p>
        </div>
      </section>

      {/* Split Editorial Workflow + Photo Showcase */}
      <section className="mx-auto max-w-[1220px] px-4 py-14 lg:px-6">
        <div className="grid gap-10 lg:grid-cols-12 items-center">
          <div className="lg:col-span-5">
            <TiltedCard
              imageSrc="/images/hero-construction.jpg"
              altText="Chantier BTP moderne au Maroc"
              containerWidth="100%"
              containerHeight={420}
              imageWidth="100%"
              imageHeight="100%"
              radius={22}
              rotateAmplitude={7}
              glare={0.4}
              glareColor="#EB7215"
              showTooltip={false}
              displayOverlayContent
              overlayContent={
                <div className="flex h-full flex-col justify-end p-5 bg-gradient-to-t from-[#0C0600]/80 via-transparent to-transparent rounded-[22px]">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#F2A162]">
                    Sourcing BTP Structuré
                  </span>
                  <p className="mt-1 font-heading text-base font-bold text-white">
                    Zéro prix inventé, zéro envoi automatique sans votre validation.
                  </p>
                </div>
              }
            />
          </div>

          <div className="lg:col-span-7 space-y-4">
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
                <SpotlightCard
                  key={item.title}
                  theme="light"
                  spotlightColor="#EB7215"
                  intensity={0.12}
                  borderGlow={0.75}
                  className="rounded-2xl p-5 ring-1 ring-black/[0.08]"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF1E8] text-[#EB7215] ring-1 ring-[#F6BE93]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#EB7215]">
                          ÉTAPE {item.num}
                        </span>
                      </div>
                      <h2 className="font-heading text-[17px] font-semibold text-[#0C0600]">
                        {item.title}
                      </h2>
                      <p className="text-[13px] leading-relaxed text-muted">{item.body}</p>
                    </div>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dark Espresso Commitments Band with Beams + Depot Image */}
      <section
        data-dark-section="true"
        className="relative overflow-hidden dark-espresso-band text-white"
      >
        <div className="pointer-events-none absolute inset-0 opacity-40">
          <Beams color="#EB7215" backgroundColor="#0C0600" speed={0.5} opacity={0.4} />
        </div>
        <Noise opacity={0.04} fps={0} contrast={0.5} blendMode="overlay" zIndex={0} />

        <div className="relative z-10 mx-auto max-w-[1220px] px-4 py-16 lg:px-6">
          <ScrollReveal>
            <div className="grid gap-10 lg:grid-cols-12 items-center">
              <div className="lg:col-span-7 space-y-5">
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-[-0.02em]">
                  Nos engagements de fiabilité
                </h2>
                <ul className="space-y-3 text-sm text-white/85">
                  {[
                    "Aucun fournisseur, tarif ou stock n'est jamais inventé par l'IA.",
                    "Lorsqu'un prix unitaire n'est pas confirmé par le fournisseur, la mention « Prix sur demande » s'affiche clairement.",
                    "Aucune demande commerciale (RFQ) n'est envoyée sans votre confirmation explicite.",
                    "Chaque fournisseur vérifié a soumis ses pièces justificatives (RC / ICE) pour validation.",
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-3 flex flex-wrap gap-3">
                  <Magnet padding={24} magnetStrength={5} maxOffset={3}>
                    <Link to="/app/chat">
                      <Button variant="primary" size="lg">
                        Ouvrir l&apos;assistant IA
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </Link>
                  </Magnet>
                  <Link to="/become-a-supplier">
                    <Button
                      variant="outline"
                      size="lg"
                      className="border-white/20 bg-white/5 text-white hover:bg-white/10 hover:border-white/35"
                    >
                      Inscrire votre entreprise
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-2xl ring-1 ring-white/15">
                  <img
                    src="/images/b2b-depot.jpg"
                    alt="Dépôt logistique matériaux de construction"
                    className="h-64 w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </PublicLayout>
  );
}
