import { Building2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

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
    <div className="relative min-h-screen bg-white flex flex-col justify-between px-4 py-8">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-dashed-grid-fade" />

      {/* Minimal Brand-Mark-Only Top Bar */}
      <div className="relative mx-auto w-full max-w-5xl">
        <Link to="/" className="inline-flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0C0600] text-white">
            <Building2 className="h-4 w-4 text-[#F97316]" />
          </div>
          <span className="font-heading text-base font-bold text-[#0C0600]">
            BatiMatch <span className="text-[#F97316]">AI</span>
          </span>
        </Link>
      </div>

      {/* Centered Auth Card */}
      <main className="relative mx-auto w-full max-w-[400px] my-8">
        <div className="rounded-2xl bg-white p-6 sm:p-7 ring-1 ring-black/[0.08]">
          <h1 className="font-heading text-2xl font-extrabold tracking-[-0.025em] text-[#0C0600]">
            {mode === "login" ? "Connexion" : "Créer un compte"}
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            Accédez à l&apos;assistant IA BatiMatch et à vos demandes de devis.
          </p>

          <div className="mt-5 flex rounded-lg bg-tint p-1 ring-1 ring-black/[0.06]">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                mode === "login" ? "bg-white text-[#0C0600] ring-1 ring-black/[0.06]" : "text-muted"
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-white text-[#0C0600] ring-1 ring-black/[0.06]"
                  : "text-muted"
              }`}
            >
              Créer un compte
            </button>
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

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
              {submitting
                ? "Traitement..."
                : mode === "login"
                  ? "Se connecter"
                  : "Créer mon compte"}
            </Button>
          </form>
        </div>
      </main>

      {/* B2B Supplier Footer Link */}
      <footer className="relative text-center text-xs text-muted">
        Vous êtes fournisseur de matériaux ?{" "}
        <Link to="/become-a-supplier" className="font-semibold text-[#EB7215] hover:underline">
          Inscrire votre entreprise
        </Link>
      </footer>
    </div>
  );
}
