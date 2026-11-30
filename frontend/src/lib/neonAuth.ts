import { createAuthClient } from "@neondatabase/auth";
import { apiFetch, type AuthResponse } from "./api";

const NEON_AUTH_URL = (import.meta.env.VITE_NEON_AUTH_URL ?? "").trim();

export const isGoogleAuthEnabled = Boolean(NEON_AUTH_URL);

const neonAuthClient = NEON_AUTH_URL ? createAuthClient(NEON_AUTH_URL) : null;

export const PENDING_AI_PROMPT_KEY = "bm_pending_ai_prompt";

export function sanitizeInternalRedirect(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
}

export async function startGoogleSignIn(redirectTo?: string | null): Promise<void> {
  if (!neonAuthClient) {
    throw new Error("Authentification Google non configurée (VITE_NEON_AUTH_URL manquant).");
  }
  const safeRedirect = sanitizeInternalRedirect(redirectTo);
  const callbackPath = safeRedirect
    ? `/auth/callback?redirect=${encodeURIComponent(safeRedirect)}`
    : "/auth/callback";

  const res = await neonAuthClient.signIn.social({
    provider: "google",
    callbackURL: `${window.location.origin}${callbackPath}`,
  });

  if (res && "error" in res && res.error) {
    throw new Error(res.error.message || "Impossible de démarrer la connexion Google.");
  }
}

export async function completeGoogleSignIn(): Promise<AuthResponse> {
  if (!neonAuthClient) {
    throw new Error("Authentification Google non configurée.");
  }

  const { data, error } = await neonAuthClient.getSession({
    fetchOptions: { headers: { "X-Force-Fetch": "true" } },
  });

  const token = data?.session?.token;
  if (error || !token) {
    throw new Error(
      error?.message || "Session Google introuvable ou expirée. Veuillez réessayer.",
    );
  }

  try {
    return await apiFetch<AuthResponse>("/api/auth/neon", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  } catch (err) {
    await signOutNeonAuth();
    throw err;
  }
}

export async function signOutNeonAuth(): Promise<void> {
  if (!neonAuthClient) return;
  try {
    await neonAuthClient.signOut();
  } catch {
    // Best-effort cleanup of Neon Auth session
  }
}
