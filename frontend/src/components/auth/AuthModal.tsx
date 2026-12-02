import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import RubberSegment from "@/components/RubberSegment";
import { EmailVerificationOtpForm } from "@/components/auth/EmailVerificationOtpForm";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MOTION_EASE } from "@/components/ui/MotionPrimitives";

interface AuthModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onBeforeOAuth?: () => void;
  onClose: () => void;
  onAuthenticated: () => void | Promise<void>;
}

export function AuthModal({
  open,
  title = "Connexion requise pour envoyer votre demande de devis",
  subtitle = "Vos échanges et votre sélection de fournisseurs sont conservés.",
  onBeforeOAuth,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [step, setStep] = useState<"form" | "otp">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { user, login, register } = useAuth();
  const effectiveStep = user && !user.email_verified ? "otp" : step;

  const handleClose = () => {
    setStep("form");
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "login") {
        const res = await login(email, password);
        if (!res.user.email_verified) {
          setStep("otp");
        } else {
          setStep("form");
          await onAuthenticated();
        }
      } else {
        const res = await register({
          email,
          password,
          full_name: fullName,
          city: city || undefined,
        });
        if (!res.user.email_verified) {
          setStep("otp");
        } else {
          setStep("form");
          await onAuthenticated();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'authentification.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-[#0C0600]/45 backdrop-blur-xs"
            onClick={handleClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: MOTION_EASE }}
            className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 ring-1 ring-black/[0.08] shadow-[0_24px_60px_-15px_rgba(12,6,0,0.28)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-lg font-bold text-[#0C0600]">
                  {effectiveStep === "otp" ? "Vérifiez votre adresse e-mail" : title}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {effectiveStep === "otp"
                    ? "Saisissez le code à 6 chiffres pour activer l'assistant IA et les demandes de devis."
                    : subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Fermer"
                className="rounded-lg p-1.5 text-muted hover:bg-tint hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {effectiveStep === "otp" ? (
              <div className="mt-4">
                <EmailVerificationOtpForm
                  email={user?.email || email}
                  submitLabel="Vérifier et continuer"
                  secondaryLabel="Vérifier plus tard"
                  onVerified={async () => {
                    setStep("form");
                    await onAuthenticated();
                  }}
                  onSecondary={handleClose}
                />
              </div>
            ) : (
              <>
                <div className="mt-4">
                  <GoogleAuthButton
                    redirectTo={window.location.pathname + window.location.search}
                    onBeforeRedirect={onBeforeOAuth}
                    onError={setError}
                  />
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

                <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
                  {mode === "register" && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">Nom complet *</label>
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
                      ? "Envoi en cours..."
                      : mode === "login"
                        ? "Se connecter et continuer"
                        : "Créer mon compte et continuer"}
                  </Button>
                </form>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
