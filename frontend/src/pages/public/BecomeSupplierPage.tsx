import { CheckCircle2, ShieldCheck, UserCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { EmailVerificationOtpForm } from "@/components/auth/EmailVerificationOtpForm";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export function BecomeSupplierPage() {
  const { user, applyAuthResponse } = useAuth();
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

  useEffect(() => {
    if (!user) return;
    setFullName((prev) => prev || user.full_name || "");
    setPhone((prev) => prev || user.phone || "");
    setCity((prev) => prev || user.city || "");
  }, [user]);

  const isUpgradeMode = user?.role === "buyer";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const delivery_cities = deliveryCitiesText
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const endpoint = isUpgradeMode
        ? "/api/public/supplier-applications/upgrade"
        : "/api/public/supplier-applications";

      const baseBody = {
        full_name: fullName,
        phone,
        company_name: companyName,
        supplier_type: supplierType,
        city,
        region,
        address: address || null,
        description: description || null,
        delivery_cities,
      };

      const res = await apiFetch<{
        supplier_slug: string;
        access_token: string;
      }>(endpoint, {
        method: "POST",
        body: JSON.stringify(
          isUpgradeMode ? baseBody : { ...baseBody, email, password },
        ),
      });
      setCreatedSlug(res.supplier_slug);
      await applyAuthResponse({ access_token: res.access_token });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'inscription.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="ed-wrap py-12 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.25fr] items-start">
          {/* Dark Espresso Architectural Partner Showcase */}
          <div
            data-dark-section="true"
            className="rounded-[24px] bg-[#0C0600] p-7 sm:p-9 text-white ring-1 ring-white/10 lg:sticky lg:top-24 space-y-6"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-[#F2A162] ring-1 ring-white/15">
              <ShieldCheck className="h-3.5 w-3.5 text-[#F97316]" />
              Partenaire fournisseur BatiMatch AI
            </span>

            <h1 className="ed-h-m text-white">Recevez des demandes de devis qualifiées.</h1>

            <p className="text-[14px] leading-relaxed text-white/70">
              Présentez vos matériaux, précisez vos zones de livraison au Maroc et répondez
              rapidement aux chantiers proches de votre activité.
            </p>

            <div className="overflow-hidden rounded-[16px] ring-1 ring-white/15">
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
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
            <div className="rounded-[18px] bg-white p-6 sm:p-8">
              <div className="border-b border-[rgba(12,6,0,0.08)] pb-4 mb-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#EB7215]">
                  Espace Pro
                </p>
                <h2 className="mt-1 text-[22px] font-medium tracking-[-0.02em] text-[#0C0600]">
                  Inscription fournisseur
                </h2>
              </div>

              {createdSlug ? (
                <div className="space-y-4 rounded-[16px] bg-success/5 p-5 ring-1 ring-success/25">
                  <h3 className="text-[17px] font-medium text-[#0C0600]">
                    Dossier enregistré avec succès
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#0F172A]/80">
                    Votre entreprise est créée avec le statut{" "}
                    <strong>En attente de vérification</strong>. Vous pouvez dès maintenant accéder
                    à votre tableau de bord pour compléter votre catalogue et déposer vos pièces
                    (RC, ICE).
                  </p>
                  {user && !user.email_verified && (
                    <div className="rounded-xl bg-white p-4 ring-1 ring-[rgba(12,6,0,0.08)]">
                      <EmailVerificationOtpForm
                        email={user.email || email}
                        submitLabel="Vérifier mon e-mail professionnel"
                        onVerified={() => {}}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2.5">
                    <Link to="/supplier/building-photos">
                      <Button variant="primary" size="sm">Étape suivante : photos du bâtiment</Button>
                    </Link>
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
              ) : user?.role === "supplier" ? (
                <div className="space-y-4 rounded-[16px] bg-[#F8F9FA] p-5 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <h3 className="text-[17px] font-medium text-[#0C0600]">
                    Votre espace fournisseur est déjà actif
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#64748B]">
                    Vous êtes connecté avec <strong>{user.email}</strong>. Gérez votre fiche
                    entreprise, votre catalogue et vos demandes de devis depuis votre tableau de
                    bord.
                  </p>
                  <Link to="/supplier/dashboard" className="inline-block">
                    <Button variant="primary" size="sm">
                      Accéder à mon espace fournisseur
                    </Button>
                  </Link>
                </div>
              ) : user?.role === "admin" ? (
                <div className="space-y-4 rounded-[16px] bg-[#F8F9FA] p-5 ring-1 ring-[rgba(12,6,0,0.08)]">
                  <h3 className="text-[17px] font-medium text-[#0C0600]">
                    Compte administrateur connecté
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#64748B]">
                    Les comptes administrateurs ne peuvent pas soumettre de candidature fournisseur.
                    Déconnectez-vous ou utilisez un compte acheteur pour créer une fiche entreprise.
                  </p>
                  <Link to="/admin/dashboard" className="inline-block">
                    <Button variant="outline" size="sm">
                      Retour au tableau de bord admin
                    </Button>
                  </Link>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                  {isUpgradeMode ? (
                    <div className="flex items-center gap-2.5 rounded-xl bg-[#FDF1E8]/70 px-3.5 py-2.5 text-xs text-[#0C0600] ring-1 ring-[#F6BE93]/70">
                      <UserCheck className="h-4 w-4 shrink-0 text-[#EB7215]" />
                      <span>
                        Compte connecté : <strong>{user.email}</strong> — complétez simplement les
                        informations de votre entreprise.
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs text-[#64748B] ring-1 ring-[rgba(12,6,0,0.06)]">
                      <span>Vous avez déjà un compte acheteur ?</span>
                      <Link
                        to="/login?redirect=/become-a-supplier"
                        className="font-medium text-[#EB7215] hover:underline whitespace-nowrap"
                      >
                        Se connecter
                      </Link>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">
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
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">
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

                  {!isUpgradeMode && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-[#0C0600] mb-1">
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
                        <label className="block text-xs font-medium text-[#0C0600] mb-1">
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
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">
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
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">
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
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">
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
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">
                        Région *
                      </label>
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
                    <label className="block text-xs font-medium text-[#0C0600] mb-1">
                      Villes livrées (séparées par des virgules)
                    </label>
                    <Input
                      value={deliveryCitiesText}
                      onChange={(e) => setDeliveryCitiesText(e.target.value)}
                      placeholder="Casablanca, Mohammedia, Settat"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0C0600] mb-1">Adresse</label>
                    <Input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Zone Industrielle..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0C0600] mb-1">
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

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={submitting}
                  >
                    {submitting ? "Envoi en cours..." : "Soumettre ma candidature fournisseur"}
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
