import { AlertTriangle, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { EmailVerificationOtpForm } from "@/components/auth/EmailVerificationOtpForm";
import { Button } from "@/components/ui/Button";
import { MOTION_EASE } from "@/components/ui/MotionPrimitives";
import { useAuth } from "@/lib/auth";

export function EmailVerificationBanner({
  compact = false,
  stickyBelowHeader = false,
}: {
  compact?: boolean;
  stickyBelowHeader?: boolean;
}) {
  const { user } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);

  if (!user || user.email_verified) {
    return null;
  }

  return (
    <>
      <div
        role="status"
        className={
          stickyBelowHeader
            ? "sticky top-[72px] z-40 border-b border-[#F6BE93] bg-[#FDF1E8] px-4 py-2.5 text-[13px] text-[#0C0600] shadow-xs"
            : compact
              ? "relative z-30 shrink-0 border-b border-[#F6BE93] bg-[#FDF1E8] px-4 py-2.5 text-xs text-[#0C0600]"
              : "relative z-30 shrink-0 border-b border-[#F6BE93] bg-[#FDF1E8] px-4 py-2.5 text-[13px] text-[#0C0600]"
        }
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#EB7215]" />
            <p className="leading-snug">
              <span className="font-semibold">Adresse e-mail non vérifiée ({user.email}).</span>{" "}
              Vérifiez votre code à 6 chiffres pour utiliser l&apos;assistant IA, envoyer des RFQ et
              soumettre des devis.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setModalOpen(true)}
          >
            Vérifier mon e-mail
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-[#0C0600]/45 backdrop-blur-xs"
              onClick={() => setModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: MOTION_EASE }}
              className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 ring-1 ring-black/[0.08] shadow-[0_24px_60px_-15px_rgba(12,6,0,0.28)]"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-heading text-lg font-bold text-[#0C0600]">
                    Vérification de votre e-mail
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Saisissez le code à 6 chiffres reçu par e-mail pour débloquer toutes les actions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Fermer"
                  className="rounded-lg p-1.5 text-muted hover:bg-tint hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <EmailVerificationOtpForm
                email={user.email}
                submitLabel="Confirmer le code"
                secondaryLabel="Fermer"
                onVerified={() => setModalOpen(false)}
                onSecondary={() => setModalOpen(false)}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
