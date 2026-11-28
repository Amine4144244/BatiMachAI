import { Building2, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Beams from "@/components/Beams";
import BorderGlow from "@/components/BorderGlow";
import Noise from "@/components/Noise";
import RubberSegment from "@/components/RubberSegment";
import ShinyText from "@/components/ShinyText";
import TiltedCard from "@/components/TiltedCard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth";

export function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get("redirect");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      let target = redirectParam || "/";
      if (mode === "login") {
        const res = await login(email, password);
        if (!redirectParam && res.user.role === "admin") {
          target = "/admin/dashboard";
        } else if (!redirectParam && res.user.role === "supplier") {
          target = "/supplier/dashboard";
        }
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          city: city || undefined,
        });
      }
      navigate(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'authentification.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white grid lg:grid-cols-2">
      {/* Left Auth Column */}
      <div className="relative flex flex-col justify-between px-6 py-8 sm:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-dashed-grid-fade opacity-75" />

        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0C0600] text-white">
              <Building2 className="h-4 w-4 text-[#F97316]" />
            </div>
            <span className="font-heading text-base font-bold text-[#0C0600]">
              BatiMatch <span className="text-[#F97316]">AI</span>
            </span>
          </Link>
        </div>

        <main className="relative mx-auto w-full max-w-[410px] my-8">
          <BorderGlow
            backgroundColor="#FFFFFF"
            borderRadius={16}
            glowColor="26 92 52"
            colors={["#F2A162", "#EB7215", "#F97316"]}
            glowRadius={22}
            glowIntensity={0.5}
            fillOpacity={0.16}
          >
            <div className="p-6 sm:p-7">
              <h1 className="font-heading text-2xl font-extrabold tracking-[-0.025em] text-[#0C0600]">
                {mode === "login" ? "Connexion" : "Créer un compte"}
              </h1>
              <p className="mt-1 text-[13px] text-muted">
                Accédez à l&apos;assistant IA BatiMatch et à vos demandes de devis.
              </p>

              <div className="mt-5">
                <RubberSegment
                  items={[
                    { value: "login", label: "Connexion" },
                    { value: "register", label: "Créer un compte" },
                  ]}
                  value={mode}
                  onChange={(val) => {
                    setMode(val as "login" | "register");
                    setError(null);
                  }}
                  trackColor="#F1F5F9"
                  thumbColor="#FFFFFF"
                  textColor="#64748B"
                  activeTextColor="#0C0600"
                  size="md"
                  radius={10}
                  inset={3}
                  className="w-full ring-1 ring-black/[0.06]"
                  aria-label="Mode d'authentification"
                />
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
                {mode === "register" && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Nom complet *
                      </label>
                      <Input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ex. Youssef El Amrani"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">Ville</label>
                      <Input
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Casablanca"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">E-mail *</label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@exemple.ma"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Mot de passe *</label>
                  <Input
                    type="password"
                    required
                    minLength={mode === "register" ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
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
                  {submitting
                    ? "Traitement..."
                    : mode === "login"
                      ? "Se connecter"
                      : "Créer mon compte"}
                </Button>
              </form>
            </div>
          </BorderGlow>
        </main>

        <footer className="relative text-center text-xs text-muted">
          Vous êtes fournisseur de matériaux ?{" "}
          <Link to="/become-a-supplier" className="font-semibold text-[#EB7215] hover:underline">
            Inscrire votre entreprise
          </Link>
        </footer>
      </div>

      {/* Right Editorial Dark Showcase Column (Desktop >= 1024px) */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden dark-espresso-band p-10 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-45">
          <Beams color="#EB7215" backgroundColor="#0C0600" speed={0.55} opacity={0.45} />
        </div>
        <Noise opacity={0.04} fps={0} contrast={0.5} blendMode="overlay" zIndex={0} />

        <div className="relative z-10 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#F2A162] ring-1 ring-white/15">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F97316]" />
            Plateforme BTP Maroc
          </span>
          <span className="font-mono text-[11px] text-white/55">HT • TVA • TTC</span>
        </div>

        <div className="relative z-10 my-auto max-w-lg mx-auto w-full space-y-6">
          <TiltedCard
            imageSrc="/images/hero-construction.jpg"
            altText="Chantier BTP moderne au Maroc"
            containerWidth="100%"
            containerHeight={340}
            imageWidth="100%"
            imageHeight="100%"
            radius={22}
            rotateAmplitude={6}
            glare={0.4}
            glareColor="#F97316"
            showTooltip={false}
          />
          <div>
            <h2 className="font-heading text-2xl font-extrabold tracking-[-0.02em]">
              <ShinyText
                text="Comparez des devis vérifiés en toute transparence."
                color="#FFFFFF"
                shineColor="#F97316"
                speed={3.5}
              />
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/65">
              Centralisez vos recherches de matériaux, sollicitez plusieurs fournisseurs vérifiés et
              suivez vos devis depuis un espace unique.
            </p>
          </div>
        </div>

        <div className="relative z-10 text-xs text-white/45">
          © 2026 BatiMatch AI — Tous droits réservés.
        </div>
      </div>
    </div>
  );
}
