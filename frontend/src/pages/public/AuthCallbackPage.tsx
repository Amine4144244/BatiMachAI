import { Building2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { EditorialPillLink } from "@/components/shared/EditorialPrimitives";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  completeGoogleSignIn,
  PENDING_AI_PROMPT_KEY,
  sanitizeInternalRedirect,
} from "@/lib/neonAuth";

export function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { applyAuthResponse } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const run = async () => {
      try {
        const authRes = await completeGoogleSignIn();
        await applyAuthResponse({
          access_token: authRes.access_token,
          user: authRes.user,
        });

        const pendingPrompt = sessionStorage.getItem(PENDING_AI_PROMPT_KEY);
        if (pendingPrompt) {
          sessionStorage.removeItem(PENDING_AI_PROMPT_KEY);
          try {
            const conv = await apiFetch<{ conversation_id: string }>(
              "/api/public/conversations",
              {
                method: "POST",
                body: JSON.stringify({ initial_message: pendingPrompt }),
              },
            );
            navigate(`/app/chat/${conv.conversation_id}`, { replace: true });
            return;
          } catch {
            navigate("/app/chat", { replace: true });
            return;
          }
        }

        const redirectTarget = sanitizeInternalRedirect(searchParams.get("redirect"));
        if (redirectTarget) {
          navigate(redirectTarget, { replace: true });
          return;
        }
        if (authRes.user.role === "supplier") {
          navigate("/supplier/dashboard", { replace: true });
          return;
        }
        navigate("/", { replace: true });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Échec de la finalisation de la connexion Google.",
        );
      }
    };

    void run();
  }, [applyAuthResponse, navigate, searchParams]);

  return (
    <div className="ed-shell min-h-[100dvh] bg-white flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-md rounded-[24px] bg-[#F8F9FA] p-3 ring-1 ring-[rgba(12,6,0,0.08)]">
        <div className="rounded-[18px] bg-white p-8 text-center space-y-4">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#0C0600] text-white">
              <Building2 className="h-4 w-4 text-[#F97316]" />
            </span>
            <span className="text-[16px] font-medium tracking-[-0.025em] text-[#0C0600]">
              BatiMatch <span className="text-[#F97316]">AI</span>
            </span>
          </Link>

          {error ? (
            <>
              <h1 className="text-[22px] font-normal tracking-[-0.02em] text-[#0C0600]">
                Connexion interrompue
              </h1>
              <p className="text-sm text-error">{error}</p>
              <div className="pt-2">
                <EditorialPillLink
                  to="/login"
                  variant="brand"
                  compact
                  label="Retour à la connexion"
                />
              </div>
            </>
          ) : (
            <>
              <h1 className="text-[22px] font-normal tracking-[-0.02em] text-[#0C0600]">
                Finalisation de la connexion...
              </h1>
              <p className="text-sm text-[#64748B]">
                Vérification de votre session Google avec BatiMatch AI.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
