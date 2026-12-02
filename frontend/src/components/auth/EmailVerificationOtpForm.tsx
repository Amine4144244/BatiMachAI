import { MailCheck, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth";

interface EmailVerificationOtpFormProps {
  email?: string;
  submitLabel?: string;
  secondaryLabel?: string;
  onVerified: () => void | Promise<void>;
  onSecondary?: () => void;
}

export function EmailVerificationOtpForm({
  email,
  submitLabel = "Vérifier mon e-mail",
  secondaryLabel,
  onVerified,
  onSecondary,
}: EmailVerificationOtpFormProps) {
  const { user, verifyEmailOtp, resendVerificationOtp } = useAuth();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const targetEmail = email || user?.email;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      setError("Veuillez saisir le code à 6 chiffres.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await verifyEmailOtp(cleaned);
      await onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Code invalide ou expiré.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resending || cooldown > 0) return;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resendVerificationOtp();
      setNotice(res.detail);
      setCooldown(30);
      if (res.already_verified) {
        await onVerified();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de renvoyer le code.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[#FDF1E8]/70 p-3.5 ring-1 ring-[#F6BE93]/70 flex items-start gap-3">
        <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#EB7215]" />
        <p className="text-xs leading-relaxed text-[#0C0600]">
          Un code à 6 chiffres a été envoyé à{" "}
          <span className="font-semibold">{targetEmail || "votre adresse e-mail"}</span>. Ce code
          expire dans 15 minutes.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-[#0C0600] mb-1">
            Code de vérification (6 chiffres) *
          </label>
          <Input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            className="text-center font-mono text-lg tracking-[0.35em]"
          />
        </div>

        {error && <p className="text-xs font-medium text-error">{error}</p>}
        {notice && <p className="text-xs font-medium text-success">{notice}</p>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={submitting || code.length !== 6}
        >
          {submitting ? "Vérification..." : submitLabel}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
        <button
          type="button"
          onClick={() => void handleResend()}
          disabled={resending || cooldown > 0}
          className="inline-flex items-center gap-1.5 font-medium text-[#EB7215] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
          {cooldown > 0 ? `Renvoyer (${cooldown}s)` : "Renvoyer le code"}
        </button>

        {secondaryLabel && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            className="text-[#64748B] hover:text-[#0C0600] hover:underline cursor-pointer"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}
