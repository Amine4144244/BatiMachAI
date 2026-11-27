import { ArrowRight, CheckCircle2, FileText, Search, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";

export function HowItWorksPage() {
  return (
    <PublicLayout>
      <section className="relative border-b border-black/[0.06] bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-dashed-grid-fade" />
        <div className="relative mx-auto max-w-[1163px] px-4 py-12 lg:px-6 text-center">
          <Badge variant="orange">Transparence &amp; Méthode</Badge>
          <h1 className="mx-auto mt-3 max-w-2xl font-heading text-[clamp(1.75rem,3.4vw,2.75rem)] font-extrabold leading-[1.08] tracking-[-0.025em] text-[#0C0600]">
            Comment fonctionne BatiMatch AI ?
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted">
            De la description de votre chantier en langage naturel à la comparaison structurée des
            devis fournisseurs.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1163px] px-4 py-12 lg:px-6 space-y-10">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Search,
              title: "1. Décrivez vos besoins",
              body: "Indiquez les matériaux, quantités, normes (CPJ 45, HA Ø12…) et votre ville de livraison.",
            },
            {
              icon: ShieldCheck,
              title: "2. Matching réel & transparent",
              body: "Notre agent interroge uniquement la base de fournisseurs réels, vérifie leurs zones de livraison et explique chaque correspondance.",
            },
            {
              icon: FileText,
              title: "3. Envoyez vos RFQ & comparez",
              body: "Confirmez votre demande de devis et comparez prix HT, transport, TVA, délais et validité dans un tableau clair.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title}>
                <CardContent className="p-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF1E8] text-[#EB7215] ring-1 ring-[#F6BE93]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 font-heading text-[17px] font-semibold text-ink">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.body}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card>
          <CardContent className="p-6 sm:p-8 space-y-4">
            <h2 className="font-heading text-lg font-bold text-ink">
              Nos engagements de fiabilité
            </h2>
            <ul className="space-y-2.5 text-[13px] text-ink/85">
              {[
                "Aucun fournisseur, tarif ou stock n'est jamais inventé par l'IA.",
                "Lorsqu'un prix unitaire n'est pas confirmé par le fournisseur, la mention « Prix sur demande » s'affiche clairement.",
                "Aucune demande commerciale (RFQ) n'est envoyée sans votre confirmation explicite.",
                "Chaque fournisseur vérifié a soumis ses pièces justificatives pour validation.",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="pt-4 flex flex-wrap gap-3">
              <Link to="/app/chat">
                <Button variant="primary" size="lg">
                  Ouvrir l&apos;assistant IA
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/become-a-supplier">
                <Button variant="outline" size="lg">
                  Inscrire votre entreprise
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
