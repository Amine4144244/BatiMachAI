import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Orb, type OrbState } from "@yogesharc/thinking-orbs";
import { AiBotAvatar } from "@aicss/react/ai-bot-avatar";
import {
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Send,
  User,
  ArrowUpRight,
  BookOpenText,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch, fetchWithAuthRetry, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type {
  ChatMessage,
  CatalogueSource,
  ConversationDetail,
  ConversationSummary,
  ProcurementContext,
  RFQDraftData,
  StructuredBlock,
} from "@/types/chat";
import { ContextPanel } from "@/components/chat/ContextPanel";
import { CatalogueSourcesPanel, type SourceGroup } from "@/components/chat/CatalogueSourcesPanel";
import { CitationText } from "@/components/chat/CitationText";
import { ConversationSidebar } from "@/components/chat/ConversationSidebar";
import { StructuredBlocksList } from "@/components/chat/StructuredBlocks";
import { AuthModal } from "@/components/auth/AuthModal";
import { EmailVerificationBanner } from "@/components/auth/EmailVerificationBanner";
import { EmailVerificationOtpForm } from "@/components/auth/EmailVerificationOtpForm";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import "./ChatWorkspacePage.css";

const EMPTY_SUGGESTIONS = [
  "Je cherche 500 sacs de ciment à Casablanca.",
  "Trouve des fournisseurs de fer à béton à Rabat.",
  "Je veux comparer des fournisseurs de matériaux.",
  "J'ai besoin de matériaux pour construire une maison.",
];

function formatCleanChatText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .split("\n")
    .map((line) =>
      line
        .trim()
        .replace(/^#{1,6}\s*/, "")
        .replace(/^[-*•]\s+/, "")
        .replace(/\s+\/\s+/g, ", "),
    )
    .filter(Boolean)
    .join("\n\n");
}

function getSources(blocks: StructuredBlock[]): CatalogueSource[] {
  return blocks.flatMap((block) => block.type === "sources" ? block.data.items : []);
}

function orbStateForStatus(status: string | null): OrbState {
  if (!status) return "working";
  if (/recherche|consultation/i.test(status)) return "searching";
  if (/analyse|extraction|comparaison/i.test(status)) return "reasoning";
  return "working";
}

export function ChatWorkspacePage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [contextEditorOpen, setContextEditorOpen] = useState(false);

  const [input, setInput] = useState("");
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
  const [streamingStatus, setStreamingStatus] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [streamingBlocks, setStreamingBlocks] = useState<StructuredBlock[]>([]);
  const [pendingUserMessage, setPendingUserMessage] = useState<{
    conversationId: string;
    baseCount: number;
    message: ChatMessage;
  } | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<RFQDraftData | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [rfqSubmitting, setRfqSubmitting] = useState(false);
  const [createdRfq, setCreatedRfq] = useState<{ id: string; reference: string } | null>(null);
  const autoTriggeredRef = useRef<string | null>(null);
  const activeStreamRef = useRef(false);
  const creatingConversationRef = useRef(false);
  const lastCreatedConversationRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const { data: conversations = [], isLoading: conversationsLoading } = useQuery({
    queryKey: ["conversations"],
    queryFn: () => apiFetch<ConversationSummary[]>("/api/conversations"),
    enabled: Boolean(user && user.email_verified),
  });

  // Redirect /app/chat without ID to a new or latest conversation (verified & authenticated only).
  // Never auto-create when conversations already exist — navigate to the latest instead.
  // This prevents double session creation: effect auto-creates one, then user clicks "Nouvelle recherche"
  // and handleCreateNew creates a second one.
  useEffect(() => {
    if (conversationId) {
      // We've arrived at a conversation we just created — clear the dedup marker.
      if (lastCreatedConversationRef.current === conversationId) {
        lastCreatedConversationRef.current = null;
      }
      creatingConversationRef.current = false;
      setIsCreating(false);
      return;
    }
    if (!(user && user.email_verified)) return;
    if (creatingConversationRef.current) return;
    if (conversationsLoading) return;

    // If handleCreateNew just created a conversation we haven't navigated to yet, go there instead.
    if (lastCreatedConversationRef.current) {
      navigate(`/app/chat/${lastCreatedConversationRef.current}`, { replace: true });
      return;
    }

    if (conversations.length > 0) {
      // Existing conversations: open the most recent one instead of creating a duplicate.
      navigate(`/app/chat/${conversations[0].id}`, { replace: true });
      return;
    }

    creatingConversationRef.current = true;
    setIsCreating(true);
    void (async () => {
      try {
        const created = await apiFetch<ConversationDetail>("/api/conversations", {
          method: "POST",
          body: JSON.stringify({}),
        });
        lastCreatedConversationRef.current = created.id;
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
        navigate(`/app/chat/${created.id}`, { replace: true });
      } catch (err) {
        creatingConversationRef.current = false;
        setIsCreating(false);
        setStreamError(err instanceof Error ? err.message : "Impossible de créer la conversation.");
      } finally {
        // Note: creatingConversationRef is reset when conversationId becomes truthy (above branch).
        // If navigation never completes, the ref stays true to block re-entry until recovery.
      }
    })();
  }, [user, conversationId, conversations, conversationsLoading, navigate, queryClient]);

  // Auto-resize the composer textarea as the user types.
  useEffect(() => {
    const el = composerTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  const {
    data: activeConv,
    isLoading: convLoading,
    isError: convError,
    error: convErrObj,
    refetch: refetchConv,
  } = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => apiFetch<ConversationDetail>(`/api/conversations/${conversationId}`),
    enabled: Boolean(user && user.email_verified && conversationId),
    refetchOnWindowFocus: () => !activeStreamRef.current,
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConv?.messages.length, pendingUserMessage?.message.id, streamingText, streamingBlocks.length]);

  const streamAgentTurn = useCallback(
    async (opts: { content?: string; triggerPending?: boolean; supplierIds?: string[]; requestId?: string }) => {
      if (!conversationId || activeStreamRef.current) return;
      activeStreamRef.current = true;
      setStreamError(null);
      setStreamingStatus("Connexion à l'assistant BatiMatch...");
      setStreamingText("");
      setStreamingBlocks([]);

      try {
        const res = await fetchWithAuthRetry(`/api/conversations/${conversationId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: opts.content ?? null,
            request_id: opts.requestId ?? null,
            trigger_pending: Boolean(opts.triggerPending),
            selected_supplier_ids: opts.supplierIds ?? selectedSupplierIds,
          }),
        });
        if (!res.ok || !res.body) {
          let detail = `Erreur serveur (${res.status})`;
          try {
            const errJson = await res.json();
            if (typeof errJson?.detail === "string") detail = errJson.detail;
          } catch {
            // ignore parse errors on non-JSON error responses
          }
          throw new Error(detail);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let currentEvent = "message";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";

          for (const rawEvent of parts) {
            const lines = rawEvent.split("\n");
            let dataLine = "";
            for (const line of lines) {
              if (line.startsWith("event: ")) currentEvent = line.slice(7).trim();
              else if (line.startsWith("data: ")) dataLine += line.slice(6);
            }
            if (!dataLine) continue;
            const payload = JSON.parse(dataLine);

            if (currentEvent === "status") {
              setStreamingStatus(payload.label ?? null);
            } else if (currentEvent === "block") {
              setStreamingBlocks((prev) => [...prev, payload.block]);
            } else if (currentEvent === "delta") {
              setStreamingStatus(null);
              setStreamingText((prev) => prev + (payload.text ?? ""));
            } else if (currentEvent === "replace") {
              setStreamingText(payload.text ?? "");
            } else if (currentEvent === "error") {
              setStreamError(payload.detail ?? "Erreur de l'agent IA.");
            } else if (currentEvent === "done") {
              setStreamingStatus(null);
              setStreamingText("");
              setStreamingBlocks([]);
            }
          }
        }
      } catch (err) {
        setStreamError(
          err instanceof Error ? err.message : "Impossible de joindre l'assistant IA.",
        );
      } finally {
        activeStreamRef.current = false;
        setStreamingStatus(null);
        setStreamingText("");
        setStreamingBlocks([]);
        await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
        setPendingUserMessage(null);
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      }
    },
    [conversationId, queryClient, selectedSupplierIds],
  );

  // Auto-trigger response when arriving from "/" hero search with an unanswered initial message
  useEffect(() => {
    if (!activeConv || streamingStatus) return;
    const msgs = activeConv.messages;
    if (
      msgs.length === 1 &&
      msgs[0].role === "user" &&
      autoTriggeredRef.current !== activeConv.id
    ) {
      autoTriggeredRef.current = activeConv.id;
      void streamAgentTurn({ triggerPending: true });
    }
  }, [activeConv, streamingStatus, streamAgentTurn]);

  const handleSendText = async (text: string, supplierIds?: string[]) => {
    const trimmed = text.trim();
    if (!trimmed || !conversationId || streamingStatus || activeStreamRef.current) return;

    // Keep the submitted user prompt in local state while streaming so a background
    // conversation refetch cannot overwrite it before the backend commits the turn.
    setPendingUserMessage({
      conversationId,
      baseCount: activeConv?.messages.length ?? 0,
      message: {
        id: `temp-${Date.now()}`,
        role: "user",
        content: trimmed,
        structured_blocks: [],
        created_at: new Date().toISOString(),
      },
    });

    setInput("");
    await streamAgentTurn({ content: trimmed, supplierIds, requestId: crypto.randomUUID() });
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSendText(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSendText(input);
    }
  };

  const handleCreateNew = async () => {
    if (creatingConversationRef.current) return;
    // If a conversation was just created (by effect or previous call) and we haven't
    // navigated to it yet, go there instead of creating a duplicate.
    if (lastCreatedConversationRef.current) {
      navigate(`/app/chat/${lastCreatedConversationRef.current}`, { replace: true });
      return;
    }
    creatingConversationRef.current = true;
    setIsCreating(true);
    try {
      const created = await apiFetch<ConversationDetail>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({}),
      });
      lastCreatedConversationRef.current = created.id;
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setSelectedSupplierIds([]);
      navigate(`/app/chat/${created.id}`, { replace: true });
    } finally {
      creatingConversationRef.current = false;
      setIsCreating(false);
    }
  };

  const handleRename = async (id: string, title: string) => {
    await apiFetch(`/api/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    });
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    await queryClient.invalidateQueries({ queryKey: ["conversation", id] });
  };

  const handleArchive = async (id: string) => {
    await apiFetch(`/api/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_archived: true }),
    });
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    if (id === conversationId) navigate("/app/chat");
  };

  const handleDelete = async (id: string) => {
    // Optimistically remove from the cached list so the UI updates instantly.
    queryClient.setQueryData<ConversationSummary[]>(["conversations"], (prev) =>
      prev ? prev.filter((c) => c.id !== id) : prev
    );
    try {
      await apiFetch(`/api/conversations/${id}`, { method: "DELETE" });
    } catch (err) {
      // Treat 404 as idempotent: the conversation is already gone.
      if (!(err instanceof ApiError && err.status === 404)) throw err;
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    }
    if (id === conversationId) navigate("/app/chat");
  };

  const handleSaveContext = async (updated: ProcurementContext) => {
    if (!conversationId) return;
    await apiFetch(`/api/conversations/${conversationId}/context`, {
      method: "PATCH",
      body: JSON.stringify(updated),
    });
    await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
  };

  const handleToggleSupplier = (supplierId: string) => {
    setSelectedSupplierIds((prev) =>
      prev.includes(supplierId) ? prev.filter((id) => id !== supplierId) : [...prev, supplierId],
    );
  };

  const submitRfqDraft = async (draft: RFQDraftData) => {
    const city = (draft.delivery_city || activeConv?.context_jsonb?.city || "").trim();
    if (!city) {
      setStreamError(
        "Veuillez indiquer la ville de livraison dans les besoins du chantier avant d'envoyer le devis.",
      );
      setContextEditorOpen(true);
      return;
    }

    setRfqSubmitting(true);
    setStreamError(null);
    try {
      const created = await apiFetch<{ id: string; reference: string }>("/api/rfqs", {
        method: "POST",
        body: JSON.stringify({
          conversation_id: conversationId,
          title: draft.title,
          delivery_city: city,
          delivery_address: draft.delivery_address || null,
          delivery_required: draft.delivery_required,
          deadline_date: draft.deadline_date || null,
          notes: draft.notes || null,
          items: draft.items.map((it) => ({
            product_name: it.product_name,
            category_slug: it.category_slug || null,
            quantity: Number(it.quantity) || 1,
            unit: it.unit || "unité",
            specifications: it.specifications || {},
          })),
          supplier_ids: draft.suppliers.map((s) => s.supplier_id),
        }),
      });
      setCreatedRfq(created);
      setPendingDraft(null);
      setAuthModalOpen(false);
    } catch (err) {
      setStreamError(
        err instanceof Error ? err.message : "Impossible d'envoyer la demande de devis.",
      );
    } finally {
      setRfqSubmitting(false);
    }
  };

  const handleConfirmRFQ = (draft: RFQDraftData) => {
    if (!user) {
      setPendingDraft(draft);
      setAuthModalOpen(true);
      return;
    }
    void submitRfqDraft(draft);
  };

  const renderBlocks = (blocks: StructuredBlock[]) => (
    <StructuredBlocksList
      blocks={blocks.filter((block) => block.type !== "sources")}
      selectedSupplierIds={selectedSupplierIds}
      onToggleSupplier={handleToggleSupplier}
      onSelectFollowUp={(option) => void handleSendText(option)}
      onOpenContextPanel={() => setContextEditorOpen(true)}
      onCompareSelected={() => void handleSendText("Compare les fournisseurs sélectionnés.")}
      onPrepareRFQ={() => void handleSendText("Prépare une demande de devis (RFQ) pour les fournisseurs sélectionnés.")}
      onConfirmRFQ={handleConfirmRFQ}
    />
  );

  const isStreaming = Boolean(streamingStatus || streamingText || streamingBlocks.length > 0);
  const persistedMessages = activeConv?.messages ?? [];
  const shouldShowPendingUser =
    pendingUserMessage !== null &&
    pendingUserMessage.conversationId === conversationId &&
    persistedMessages.length <= pendingUserMessage.baseCount;
  const messages = shouldShowPendingUser
    ? [...persistedMessages, pendingUserMessage.message]
    : persistedMessages;
  const sourceGroups: SourceGroup[] = messages
    .filter((message) => message.role === "assistant")
    .map((message, index) => ({ id: message.id, label: `Réponse ${index + 1}`, items: getSources(message.structured_blocks) }))
    .filter((group) => group.items.length > 0);
  const liveSources = getSources(streamingBlocks);
  if (liveSources.length > 0) {
    sourceGroups.push({ id: "streaming", label: "Réponse en cours", items: liveSources });
  }

  if (!authLoading && !user) {
    return (
      <div className="min-h-screen bg-offwhite flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-[14px] border border-concrete bg-white p-7 text-center space-y-4 shadow-xs">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-offwhite text-navy">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-heading text-lg font-bold text-navy">
            Inscription ou connexion requise
          </h1>
          <p className="text-[13px] leading-relaxed text-navy/75">
            Créez un compte gratuit ou connectez-vous pour utiliser l&apos;assistant IA BatiMatch
            et sauvegarder vos recherches de fournisseurs.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <Link to={`/login?redirect=${encodeURIComponent(window.location.pathname)}`}>
              <Button variant="primary" size="md">
                Se connecter / S&apos;inscrire
              </Button>
            </Link>
            <Link to="/">
              <Button variant="outline" size="md">
                Retour à l&apos;accueil
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!authLoading && user && !user.email_verified) {
    return (
      <div className="min-h-screen bg-offwhite flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-[14px] border border-concrete bg-white p-7 space-y-4 shadow-xs">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#FDF1E8] text-[#EB7215]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="font-heading text-lg font-bold text-navy">
              Vérification de l&apos;adresse e-mail requise
            </h1>
            <p className="text-[13px] leading-relaxed text-navy/75">
              Vérifiez votre code à 6 chiffres pour débloquer l&apos;assistant IA BatiMatch et
              l&apos;envoi de demandes de devis.
            </p>
          </div>
          <EmailVerificationOtpForm
            email={user.email}
            submitLabel="Vérifier et accéder à l'assistant IA"
            secondaryLabel="Retour à l'accueil"
            onVerified={async () => {
              await queryClient.invalidateQueries({ queryKey: ["conversations"] });
            }}
            onSecondary={() => navigate("/")}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="bm-answer-engine flex h-screen overflow-hidden text-navy">
      {/* Desktop Left Sidebar */}
      {leftOpen && (
        <aside className="hidden lg:block shrink-0">
          <ConversationSidebar
            conversations={conversations}
            activeId={conversationId}
            onCreateNew={() => void handleCreateNew()}
            onRename={(id, t) => void handleRename(id, t)}
            onArchive={(id) => void handleArchive(id)}
            onDelete={(id) => void handleDelete(id)}
            isCreating={isCreating}
          />
        </aside>
      )}

      {/* Center Chat Area */}
      <div className="bm-answer-main flex flex-1 flex-col min-w-0">
        {/* Top bar */}
        <header className="bm-answer-header flex h-16 items-center justify-between border-b border-concrete bg-white px-3 sm:px-7 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileLeftOpen(true)}
              className="lg:hidden rounded-lg border border-concrete p-1.5 text-navy"
              aria-label="Historique"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setLeftOpen((p) => !p)}
              className="hidden lg:inline-flex rounded-lg border border-concrete p-1.5 text-navy/75 hover:text-navy"
              aria-label="Afficher ou masquer l'historique"
            >
              {leftOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </button>
            <div className="min-w-0">
              <div className="bm-eyebrow hidden sm:block">BATIMATCH / RECHERCHE</div>
              <h1 className="truncate font-heading text-sm font-semibold text-navy">
                {activeConv?.title ?? "Nouvelle recherche"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileRightOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-concrete px-2.5 py-1.5 text-xs font-medium text-navy"
            >
              <BookOpenText className="h-4 w-4" /> Sources
            </button>
            <button
              type="button"
              onClick={() => setRightOpen((p) => !p)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-concrete px-2.5 py-1.5 text-xs font-medium text-navy/80 hover:text-navy"
            >
              {rightOpen ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRightOpen className="h-4 w-4" />
              )}
              Sources du catalogue
            </button>
          </div>
        </header>

        <EmailVerificationBanner compact />

        {/* Messages stream */}
        <div className="bm-answer-scroll flex-1 overflow-y-auto px-4 py-7 sm:px-8">
          <div className="mx-auto max-w-[850px] space-y-9">
            {convLoading && (
              <div className="space-y-4">
                <Skeleton className="h-16 w-3/4 ml-auto" />
                <Skeleton className="h-36 w-full" />
              </div>
            )}

            {convError && (
              <ErrorState
                message={
                  convErrObj instanceof Error ? convErrObj.message : "Conversation introuvable."
                }
                onRetry={() => void refetchConv()}
              />
            )}

            {!convLoading && !convError && messages.length === 0 && !isStreaming && (
              <div className="bm-empty-state">
                <div className="bm-empty-mark" aria-hidden="true"><AiBotAvatar size={100} emotion="neutral" activity="idle" colors={["#EB7215", "#EB7215"]} label="Assistant BatiMatch" /></div>
                <p className="bm-eyebrow">VOTRE CATALOGUE BTP, EN DIRECT</p>
                <h2>Que cherchez-vous<br /><span>pour votre chantier&nbsp;?</span></h2>
                <p className="bm-empty-intro">Décrivez un matériau, une quantité et une ville. BatiMatch recherche dans le catalogue fournisseur et cite les fiches utilisées.</p>
                <div className="bm-suggestion-label">COMMENCER AVEC UNE QUESTION</div>
                <div className="bm-suggestion-grid">
                  {EMPTY_SUGGESTIONS.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => void handleSendText(suggestion)} className="bm-suggestion">
                      <span>{suggestion}</span><ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="bm-user-turn flex justify-end">
                    <div className="flex items-start gap-2.5 max-w-[88%]">
                      <div className="bm-user-message px-4 py-3 text-sm text-white whitespace-pre-wrap">
                        {msg.content}
                      </div>
                      <div className="bm-user-avatar flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-navy">
                        <User className="h-4 w-4" />
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="bm-assistant-turn flex items-start gap-4">
                  <div className="bm-assistant-mark flex h-9 w-9 shrink-0 items-center justify-center text-orange">
                    <AiBotAvatar size={28} emotion="neutral" activity="idle" colors={["#EB7215", "#EB7215"]} label="Assistant BatiMatch" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="bm-answer-label">RÉPONSE BATIMATCH</div>
                    {msg.content && (
                      <div className="bm-answer-prose text-[15px] leading-relaxed text-navy whitespace-pre-wrap">
                        <CitationText text={formatCleanChatText(msg.content)} sources={getSources(msg.structured_blocks)} />
                      </div>
                    )}
                    {renderBlocks(msg.structured_blocks)}
                  </div>
                </div>
              );
            })}

            {isStreaming && (
              <div className="bm-assistant-turn flex items-start gap-4">
                <div className="bm-assistant-mark flex h-9 w-9 shrink-0 items-center justify-center text-orange">
                  <Orb state={orbStateForStatus(streamingStatus)} size={24} />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  {streamingStatus && (
                    <div className="bm-stream-status text-xs font-medium text-navy/65" role="status" aria-live="polite">{streamingStatus}</div>
                  )}
                  {streamingText && (
                    <div className="bm-answer-prose text-[15px] leading-relaxed text-navy whitespace-pre-wrap">
                      <CitationText text={formatCleanChatText(streamingText)} sources={liveSources} />
                    </div>
                  )}
                  {renderBlocks(streamingBlocks)}
                </div>
              </div>
            )}

            {streamError && (
              <div className="rounded-[12px] border border-error/35 bg-error/10 p-3.5 text-xs font-medium text-error">
                {streamError}
                {!conversationId && (
                  <Button size="sm" variant="outline" onClick={() => { setStreamError(null); void handleCreateNew(); }}>
                    Réessayer
                  </Button>
                )}
              </div>
            )}

            {createdRfq && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-success/35 bg-success/10 p-4 text-xs text-navy">
                <div>
                  Demande de devis <strong>{createdRfq.reference}</strong> envoyée aux fournisseurs
                  sélectionnés.
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => navigate(`/app/rfqs/${createdRfq.id}`)}
                >
                  Suivre les devis
                </Button>
              </div>
            )}

            {rfqSubmitting && (
              <div className="text-xs font-medium text-navy/70">
                Envoi de votre demande de devis en cours...
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Fixed bottom composer */}
        <div className="bm-composer-wrap px-4 py-4 sm:px-8 shrink-0">
          <form onSubmit={handleFormSubmit} className="bm-composer flex items-end gap-2">
            <Textarea
              ref={composerTextareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Posez une question sur les produits, les prix ou les fournisseurs…"
              className="bm-composer-input flex-1 max-h-[200px] resize-none text-sm text-navy placeholder:text-navy/45 focus:outline-none"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="bm-prompt-button"
              disabled={!input.trim() || isStreaming}
              aria-label="Envoyer"
            >
              <Send className="h-5 w-5" />
            </Button>
          </form>
        </div>
      </div>

      {/* Desktop catalogue sources */}
      {rightOpen && (
        <aside className="hidden lg:block shrink-0">
          <CatalogueSourcesPanel
            groups={sourceGroups}
            onClose={() => setRightOpen(false)}
          />
        </aside>
      )}

      {/* Mobile Left Drawer */}
      {mobileLeftOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy/40"
            onClick={() => setMobileLeftOpen(false)}
          />
          <div className="relative z-10 h-full">
            <ConversationSidebar
              conversations={conversations}
              activeId={conversationId}
              onCreateNew={() => {
                setMobileLeftOpen(false);
                void handleCreateNew();
              }}
              onRename={(id, t) => void handleRename(id, t)}
              onArchive={(id) => void handleArchive(id)}
              onDelete={(id) => void handleDelete(id)}
              onCloseMobile={() => setMobileLeftOpen(false)}
              isCreating={isCreating}
            />
          </div>
        </div>
      )}

      {/* Mobile catalogue sources */}
      {mobileRightOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-navy/40"
            onClick={() => setMobileRightOpen(false)}
          />
          <div className="relative z-10 h-full">
            <CatalogueSourcesPanel groups={sourceGroups} onClose={() => setMobileRightOpen(false)} />
          </div>
        </div>
      )}

      {/* Needs editor, opened only from an answer or RFQ review. */}
      {contextEditorOpen && activeConv && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-navy/40" onClick={() => setContextEditorOpen(false)} />
          <div className="relative z-10 h-full">
            <ContextPanel
              context={activeConv.context_jsonb || {}}
              onSave={async (updated) => { await handleSaveContext(updated); setContextEditorOpen(false); }}
              onClose={() => setContextEditorOpen(false)}
            />
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={async () => {
          if (pendingDraft) {
            await submitRfqDraft(pendingDraft);
          } else {
            setAuthModalOpen(false);
          }
        }}
      />
    </div>
  );
}
