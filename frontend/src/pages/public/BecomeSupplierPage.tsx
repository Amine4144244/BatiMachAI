import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Beams from "@/components/Beams";
import BlurText from "@/components/BlurText";
import BorderGlow from "@/components/BorderGlow";
import Noise from "@/components/Noise";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/Button";
import { CardContent, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export function BecomeSupplierPage() {
  const { applyAuthResponse } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [supplierType, setSupplierType] = useState("grossiste");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("Casablanca-Settat");
  const [address, setAddress] = useState("");
  const [deliveryCitiesText, setDeliveryCitiesText] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const delivery_cities = deliveryCitiesText
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const res = await apiFetch<{
        supplier_slug: string;
        access_token: string;
      }>("/api/public/supplier-applications", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          phone,
          company_name: companyName,
          supplier_type: supplierType,
          city,
          region,
          address: address || null,
          description: description || null,
          delivery_cities,
        }),
      });
      await applyAuthResponse({ access_token: res.access_token });
      setCreatedSlug(res.supplier_slug);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'inscription.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-dashed-grid-fade" />
        <div className="relative mx-auto max-w-[1220px] px-4 py-12 lg:px-6 grid gap-10 lg:grid-cols-[1fr_1.25fr] items-start">
          {/* Dark Espresso Architectural Partner Showcase */}
          <div
            data-dark-section="true"
            className="relative overflow-hidden rounded-3xl dark-espresso-band p-7 sm:p-8 text-white ring-1 ring-white/10 lg:sticky lg:top-24"
          >
            <div className="pointer-events-none absolute inset-0 opacity-40">
              <Beams color="#EB7215" backgroundColor="#0C0600" speed={0.5} opacity={0.45} />
            </div>
            <Noise opacity={0.04} fps={0} contrast={0.5} blendMode="overlay" zIndex={0} />

            <div className="relative z-10 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#F2A162] ring-1 ring-white/15">
                <ShieldCheck className="h-3.5 w-3.5 text-[#F97316]" />
                Partenaire fournisseur BatiMatch AI
              </span>
              <h1 className="font-heading text-[clamp(1.65rem,3vw,2.35rem)] font-extrabold leading-[1.1] tracking-[-0.025em]">
                <BlurText
                  as="span"
                  text="Recevez des demandes de devis qualifiées."
                  animateBy="words"
                  effect="focus"
                  delay={35}
                  blur={4}
                  trigger="load"
                />
              </h1>
              <p className="text-sm leading-relaxed text-white/70">
                Présentez vos matériaux, précisez vos zones de livraison au Maroc et répondez
                rapidement aux chantiers proches de votre activité.
              </p>

              <div className="overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img
                  src="/images/b2b-depot.jpg"
                  alt="Entrepôt BTP partenaire"
                  className="h-44 w-full object-cover"
                />
              </div>

              <ul className="space-y-3 text-[13px] text-white/85 pt-1">
                {[
                  "Profil entreprise public avec badge de vérification.",
                  "Catalogue structuré (tarifs confirmés ou Prix sur demande).",
                  "Demandes de devis structurées avec quantités et ville de livraison.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <BorderGlow
            backgroundColor="#FFFFFF"
            borderRadius={18}
            glowColor="26 92 52"
            colors={["#F2A162", "#EB7215", "#F97316"]}
            glowRadius={22}
            glowIntensity={0.5}
            fillOpacity={0.16}
          >
            <CardHeader>
              <h2 className="font-heading text-lg font-bold text-[#0C0600]">
                Inscription fournisseur
              </h2>
            </CardHeader>
            <CardContent>
              {createdSlug ? (
                <div className="space-y-4 rounded-xl bg-success/5 p-5 ring-1 ring-success/25">
                  <h3 className="font-heading text-base font-bold text-ink">
                    Dossier enregistré avec succès
                  </h3>
                  <p className="text-[13px] text-ink/80">
                    Votre entreprise est créée avec le statut{" "}
                    <strong>En attente de vérification</strong>. Vous pouvez dès maintenant accéder
                    à votre tableau de bord pour compléter votre catalogue et déposer vos pièces
                    (RC, ICE).
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <Link to="/supplier/dashboard">
                      <Button variant="primary" size="sm">
                        Ouvrir l&apos;espace fournisseur
                      </Button>
                    </Link>
                    <Link to={`/suppliers/${createdSlug}`}>
                      <Button variant="outline" size="sm">
                        Voir la fiche publique
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Nom complet *
                      </label>
                      <Input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ex. Karim Bennani"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Téléphone *
                      </label>
                      <Input
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+212 6XX XX XX XX"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        E-mail professionnel *
                      </label>
                      <Input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="contact@entreprise.ma"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Mot de passe (8 car. min.) *
                      </label>
                      <Input
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Raison sociale *
                      </label>
                      <Input
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Ex. Atlas Matériaux SARL"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Type d&apos;entreprise *
                      </label>
                      <Select
                        value={supplierType}
                        onChange={(e) => setSupplierType(e.target.value)}
                      >
                        <option value="grossiste">Grossiste</option>
                        <option value="distributeur">Distributeur</option>
                        <option value="fabricant">Fabricant</option>
                        <option value="carriere">Carrière</option>
                        <option value="importateur">Importateur</option>
                      </Select>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Ville principale *
                      </label>
                      <Input
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Casablanca"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">Région *</label>
                      <Select value={region} onChange={(e) => setRegion(e.target.value)}>
                        <option value="Casablanca-Settat">Casablanca-Settat</option>
                        <option value="Rabat-Salé-Kénitra">Rabat-Salé-Kénitra</option>
                        <option value="Marrakech-Safi">Marrakech-Safi</option>
                        <option value="Tanger-Tétouan-Al Hoceïma">
                          Tanger-Tétouan-Al Hoceïma
                        </option>
                        <option value="Fès-Meknès">Fès-Meknès</option>
                        <option value="Souss-Massa">Souss-Massa</option>
                        <option value="Oriental">Oriental</option>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Villes livrées (séparées par des virgules)
                    </label>
                    <Input
                      value={deliveryCitiesText}
                      onChange={(e) => setDeliveryCitiesText(e.target.value)}
                      placeholder="Casablanca, Mohammedia, Settat"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Adresse</label>
                    <Input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Zone Industrielle..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Présentation de l&apos;activité
                    </label>
                    <Textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Vos gammes principales, capacités logistiques..."
                    />
                  </div>

                  {error && <p className="text-xs font-medium text-error">{error}</p>}

                  <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
                    {submitting ? "Envoi en cours..." : "Soumettre ma candidature fournisseur"}
                  </Button>
                </form>
              )}
            </CardContent>
          </BorderGlow>
        </div>
      </div>
    </PublicLayout>
  );
}
