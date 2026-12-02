import { Building2, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import RubberSegment from "@/components/RubberSegment";
import { EmailVerificationOtpForm } from "@/components/auth/EmailVerificationOtpForm";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { StageVideo } from "@/components/shared/EditorialPrimitives";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth";
import { sanitizeInternalRedirect } from "@/lib/neonAuth";

export function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingVerifyTarget, setPendingVerifyTarget] = useState<string | null>(null);

  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = sanitizeInternalRedirect(searchParams.get("redirect"));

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
        navigate(target);
      } else {
        const res = await register({
          email,
          password,
          full_name: fullName,
          city: city || undefined,
        });
        if (!res.user.email_verified) {
          setPendingVerifyTarget(target);
        } else {
          navigate(target);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'authentification.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ed-shell min-h-[100dvh] bg-white grid lg:grid-cols-2">
      {/* Left Auth Column */}
      <div className="flex flex-col justify-between px-6 py-8 sm:px-12">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#0C0600] text-white">
              <Building2 className="h-4 w-4 text-[#F97316]" />
            </span>
            <span className="text-[16px] font-medium tracking-[-0.025em] text-[#0C0600]">
              BatiMatch <span className="text-[#F97316]">AI</span>
            </span>
          </Link>
        </div>

        <main className="mx-auto w-full max-w-[430px] my-8">
          <div className="rounded-[24px] bg-[#F8F9FA] p-2.5 ring-1 ring-[rgba(12,6,0,0.08)]">
            <div className="rounded-[18px] bg-white p-6 sm:p-8">
              <h1 className="text-[28px] font-normal tracking-[-0.03em] text-[#0C0600]">
                {pendingVerifyTarget
                  ? "Vérification e-mail"
                  : mode === "login"
                    ? "Connexion"
                    : "Créer un compte"}
              </h1>
              <p className="mt-1.5 text-[14px] text-[#64748B]">
                {pendingVerifyTarget
                  ? "Saisissez le code à 6 chiffres pour activer l'assistant IA et vos demandes de devis."
                  : "Accédez à l'assistant IA BatiMatch et à vos demandes de devis."}
              </p>

              {pendingVerifyTarget ? (
                <div className="mt-5">
                  <EmailVerificationOtpForm
                    email={email}
                    submitLabel="Valider mon adresse e-mail"
                    secondaryLabel="Continuer sans vérifier"
                    onVerified={() => navigate(pendingVerifyTarget)}
                    onSecondary={() => navigate(pendingVerifyTarget)}
                  />
                </div>
              ) : (
                <>
                  <div className="mt-5">
                    <GoogleAuthButton redirectTo={redirectParam} onError={setError} />
                  </div>

                  <div className="mt-4">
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
                      trackColor="#F8F9FA"
                      thumbColor="#FFFFFF"
                      textColor="#64748B"
                      activeTextColor="#0C0600"
                      size="md"
                      radius={999}
                      inset={3}
                      className="w-full ring-1 ring-[rgba(12,6,0,0.08)]"
                      aria-label="Mode d'authentification"
                    />
                  </div>

                  <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
                    {mode === "register" && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-[#0C0600] mb-1">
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
                          <label className="block text-xs font-medium text-[#0C0600] mb-1">
                            Ville
                          </label>
                          <Input
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="Casablanca"
                          />
                        </div>
                      </>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">E-mail *</label>
                      <Input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nom@exemple.ma"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#0C0600] mb-1">
                        Mot de passe *
                      </label>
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
                </>
              )}
            </div>
          </div>
        </main>

        <footer className="text-center text-xs text-[#64748B]">
          Vous êtes fournisseur de matériaux ?{" "}
          <Link to="/become-a-supplier" className="font-medium text-[#EB7215] hover:underline">
            Inscrire votre entreprise
          </Link>
        </footer>
      </div>

      {/* Right Editorial Dark Video Showcase Column (Desktop >= 1024px) */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#0C0600] p-12 text-white">
        <div className="pointer-events-none absolute inset-0">
          <StageVideo
            src="/videos/hero.mp4"
            poster="/images/hero-construction.jpg"
            className="opacity-70"
          />
          <div className="ed-hero-veil absolute inset-0" />
        </div>

        <div className="relative z-10 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-[#F2A162] ring-1 ring-white/15 backdrop-blur-sm">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F97316]" />
            Plateforme BTP Maroc
          </span>
          <span className="font-mono text-[11px] text-white/70">HT • TVA • TTC</span>
        </div>

        <div className="relative z-10 my-auto max-w-lg space-y-4">
          <h2 className="ed-h-l text-white">
            Comparez des devis vérifiés en toute transparence.
          </h2>
          <p className="text-[15px] leading-relaxed text-white/75">
            Centralisez vos recherches de matériaux, sollicitez plusieurs fournisseurs vérifiés et
            suivez vos devis depuis un espace unique.
          </p>
        </div>

        <div className="relative z-10 text-xs text-white/55">
          © 2026 BatiMatch AI — Approvisionnement BTP, Maroc.
        </div>
      </div>
    </div>
  );
}
