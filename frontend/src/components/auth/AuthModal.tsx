import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface AuthModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onAuthenticated: () => void | Promise<void>;
}

export function AuthModal({
  open,
  title = "Connexion requise pour envoyer votre demande de devis",
  subtitle = "Vos échanges et votre sélection de fournisseurs sont conservés.",
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { login, register } = useAuth();

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          city: city || undefined,
        });
      }
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'authentification.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-navy/45 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 ring-1 ring-black/[0.08] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#0C0600]">{title}</h2>
            <p className="mt-1 text-xs text-muted">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-navy/60 hover:bg-offwhite hover:text-navy"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex rounded-[10px] border border-concrete bg-offwhite p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
              mode === "login" ? "bg-white text-navy shadow-xs" : "text-navy/65"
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
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
              mode === "register" ? "bg-white text-navy shadow-xs" : "text-navy/65"
            }`}
          >
            Créer un compte
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-navy mb-1">Nom complet *</label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Youssef El Amrani"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-navy mb-1">Ville</label>
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Casablanca"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-navy mb-1">E-mail *</label>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nom@exemple.ma"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-navy mb-1">Mot de passe *</label>
            <Input
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="text-xs font-medium text-error">{error}</p>}

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting
              ? "Envoi en cours..."
              : mode === "login"
                ? "Se connecter et envoyer le RFQ"
                : "Créer mon compte et envoyer le RFQ"}
          </Button>
        </form>
      </div>
    </div>
  );
}
