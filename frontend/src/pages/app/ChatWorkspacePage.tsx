import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Orb, type OrbState } from "@yogesharc/thinking-orbs";
import { BotAvatar } from "bot-avatars";
import {
  BookOpenText,
  Check,
  Copy,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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
import { AgentStatus } from "@/components/ai-elements/agent-status";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageAvatar,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputToolbar,
  type PromptStatus,
} from "@/components/ai-elements/prompt-input";
import { Source, Sources, SourcesContent, SourcesTrigger } from "@/components/ai-elements/sources";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { ContextPanel } from "@/components/chat/ContextPanel";
import { CatalogueSourcesPanel, type SourceGroup } from "@/components/chat/CatalogueSourcesPanel";
import { CitationText } from "@/components/chat/CitationText";
import { ConversationSidebar } from "@/components/chat/ConversationSidebar";
import { StructuredBlocksList } from "@/components/chat/StructuredBlocks";
import { AuthModal } from "@/components/auth/AuthModal";
import { EmailVerificationBanner } from "@/components/auth/EmailVerificationBanner";
import { EmailVerificationOtpForm } from "@/components/auth/EmailVerificationOtpForm";
import { Button } from "@/components/ui/Button";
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
  return blocks.flatMap((block) => (block.type === "sources" ? block.data.items : []));
}

function orbStateForStatus(status: string | null): OrbState {
  if (!status) return "working";
  if (/recherche|consultation/i.test(status)) return "searching";
  if (/analyse|extraction|comparaison/i.test(status)) return "reasoning";
  return "working";
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (typeof err === "object" && err !== null && "name" in err && (err as { name?: string }).name === "AbortError")
  );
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
  const [completedStatuses, setCompletedStatuses] = useState<string[]>([]);
  const [streamingText, setStreamingText] = useState("");
  const [streamingBlocks, setStreamingBlocks] = useState<StructuredBlock[]>([]);
  const [pendingUserMessage, setPendingUserMessage] = useState<{
    conversationId: string;
    baseCount: number;
    message: ChatMessage;
  } | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<RFQDraftData | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [rfqSubmitting, setRfqSubmitting] = useState(false);
  const [createdRfq, setCreatedRfq] = useState<{ id: string; reference: string } | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const autoTriggeredRef = useRef<string | null>(null);
  const activeStreamRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const creatingConversationRef = useRef(false);
  const lastCreatedConversationRef = useRef<string | null>(null);

  const { data: conversations = [], isLoading: conversationsLoading } = useQuery({
    queryKey: ["conversations"],
    queryFn: () => apiFetch<ConversationSummary[]>("/api/conversations"),
    enabled: Boolean(user && user.email_verified),
    staleTime: 30_000,
  });

  // Redirect /app/chat without ID to the latest conversation or create one once.
  useEffect(() => {
    if (conversationId) {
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

    if (lastCreatedConversationRef.current) {
      navigate(`/app/chat/${lastCreatedConversationRef.current}`, { replace: true });
      return;
    }

    if (conversations.length > 0) {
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
        queryClient.setQueryData(["conversation", created.id], created);
        queryClient.setQueryData<ConversationSummary[]>(["conversations"], (prev = []) => [
          {
            id: created.id,
            title: created.title,
            is_archived: created.is_archived,
            created_at: created.created_at,
            updated_at: created.updated_at,
          },
          ...prev.filter((c) => c.id !== created.id),
        ]);
        navigate(`/app/chat/${created.id}`, { replace: true });
      } catch (err) {
        creatingConversationRef.current = false;
        setIsCreating(false);
        setStreamError(err instanceof Error ? err.message : "Impossible de créer la conversation.");
      }
    })();
  }, [user, conversationId, conversations, conversationsLoading, navigate, queryClient]);

  // Abort any active stream on unmount.
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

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
    staleTime: 30_000,
    refetchOnWindowFocus: () => !activeStreamRef.current,
  });

  const handleStopStream = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const streamAgentTurn = useCallback(
    async (opts: { content?: string; triggerPending?: boolean; supplierIds?: string[]; requestId?: string }) => {
      if (!conversationId || activeStreamRef.current) return;
      activeStreamRef.current = true;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setStreamError(null);
      setCompletedStatuses([]);
      setStreamingStatus("Connexion à l'assistant BatiMatch...");
      setStreamingText("");
      setStreamingBlocks([]);

      let latestStatus: string | null = "Connexion à l'assistant BatiMatch...";

      try {
        const res = await fetchWithAuthRetry(`/api/conversations/${conversationId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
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
              const nextLabel: string | null = payload.label ?? null;
              if (latestStatus && latestStatus !== nextLabel && !latestStatus.startsWith("Connexion")) {
                const prev = latestStatus;
                setCompletedStatuses((steps) => (steps.includes(prev) ? steps : [...steps, prev]));
              }
              latestStatus = nextLabel;
              setStreamingStatus(nextLabel);
            } else if (currentEvent === "block") {
              setStreamingBlocks((prev) => [...prev, payload.block]);
            } else if (currentEvent === "delta") {
              latestStatus = null;
              setStreamingStatus(null);
              setCompletedStatuses([]);
              setStreamingText((prev) => prev + (payload.text ?? ""));
            } else if (currentEvent === "replace") {
              setStreamingText(payload.text ?? "");
            } else if (currentEvent === "error") {
              setStreamError(payload.detail ?? "Erreur de l'agent IA.");
            } else if (currentEvent === "done") {
              latestStatus = null;
              setStreamingStatus(null);
              setCompletedStatuses([]);
              setStreamingText("");
              setStreamingBlocks([]);
            }
          }
        }
      } catch (err) {
        if (!isAbortError(err)) {
          setStreamError(
            err instanceof Error ? err.message : "Impossible de joindre l'assistant IA.",
          );
        }
      } finally {
        activeStreamRef.current = false;
        abortControllerRef.current = null;
        setStreamingStatus(null);
        setCompletedStatuses([]);
        setStreamingText("");
        setStreamingBlocks([]);
        await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
        setPendingUserMessage(null);
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      }
    },
    [conversationId, queryClient, selectedSupplierIds],
  );

  // Auto-trigger response when arriving from "/" hero search with an unanswered initial message.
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

  const handleCopyMessage = async (messageId: string, rawText: string) => {
    const clean = formatCleanChatText(rawText);
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedMessageId(messageId);
      window.setTimeout(() => {
        setCopiedMessageId((curr) => (curr === messageId ? null : curr));
      }, 1800);
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  };

  const handleCreateNew = async () => {
    if (creatingConversationRef.current) return;
    if (
      activeConv &&
      activeConv.messages.length === 0 &&
      !isStreaming &&
      !pendingUserMessage
    ) {
      setSelectedSupplierIds([]);
      setStreamError(null);
      return;
    }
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
      queryClient.setQueryData(["conversation", created.id], created);
      queryClient.setQueryData<ConversationSummary[]>(["conversations"], (prev = []) => [
        {
          id: created.id,
          title: created.title,
          is_archived: created.is_archived,
          created_at: created.created_at,
          updated_at: created.updated_at,
        },
        ...prev.filter((c) => c.id !== created.id),
      ]);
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
    queryClient.setQueryData<ConversationSummary[]>(["conversations"], (prev) =>
      prev ? prev.filter((c) => c.id !== id) : prev,
    );
    try {
      await apiFetch(`/api/conversations/${id}`, { method: "DELETE" });
    } catch (err) {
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
      onPrepareRFQ={() =>
        void handleSendText("Prépare une demande de devis (RFQ) pour les fournisseurs sélectionnés.")
      }
      onConfirmRFQ={handleConfirmRFQ}
    />
  );

  const isStreaming = Boolean(streamingStatus || streamingText || streamingBlocks.length > 0);
  const promptStatus: PromptStatus = streamingText
    ? "streaming"
    : streamingStatus
      ? "submitted"
      : streamError
        ? "error"
        : "ready";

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
    .map((message, index) => ({
      id: message.id,
      label: `Réponse ${index + 1}`,
      items: getSources(message.structured_blocks),
    }))
    .filter((group) => group.items.length > 0);
  const liveSources = getSources(streamingBlocks);
  if (liveSources.length > 0) {
    sourceGroups.push({ id: "streaming", label: "Réponse en cours", items: liveSources });
  }
  const totalSourceCount = sourceGroups.reduce((acc, g) => acc + g.items.length, 0);
  const activeCity = activeConv?.context_jsonb?.city?.trim() || "";
  const stickKey = `${messages.length}-${streamingStatus ?? ""}-${streamingText.length}-${streamingBlocks.length}`;
  const isResolvingRoute = Boolean(user && user.email_verified) && !conversationId && !streamError;
  const isConversationLoading =
    authLoading ||
    isResolvingRoute ||
    convLoading ||
    (Boolean(conversationId) && !activeConv && !convError);

  if (authLoading) {
    return (
      <div className="bm-answer-engine flex h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-xs text-[#64748B]">
          <div className="h-8 w-8 rounded-full border-2 border-[#E6EAEF] border-t-[#EB7215] animate-spin" />
          <span>Chargement de votre espace BatiMatch…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-offwhite flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-[16px] border border-concrete bg-white p-7 text-center space-y-4 shadow-xs">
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

  if (user && !user.email_verified) {
    return (
      <div className="min-h-screen bg-offwhite flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-[16px] border border-concrete bg-white p-7 space-y-4 shadow-xs">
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
            isLoading={conversationsLoading}
          />
        </aside>
      )}

      {/* Center AI Elements Workspace */}
      <div className="bm-answer-main flex flex-1 flex-col min-w-0">
        {/* Minimal Translucent Top Bar */}
        <header className="bm-answer-header flex h-14 items-center justify-between border-b border-[#E6EAEF] px-3 sm:px-6 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileLeftOpen(true)}
              className="lg:hidden rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-navy hover:border-[#CBD5E1]"
              aria-label="Historique"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setLeftOpen((p) => !p)}
              className="hidden lg:inline-flex rounded-lg border border-transparent p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              aria-label="Afficher ou masquer l'historique"
            >
              {leftOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </button>
            <div className="min-w-0 flex items-center gap-2.5">
              <h1 className="truncate font-heading text-[14px] font-semibold text-[#0F172A]">
                {activeConv?.title ??
                  conversations.find((c) => c.id === conversationId)?.title ??
                  (isConversationLoading ? "Chargement…" : "Nouvelle recherche")}
              </h1>
              {activeCity && (
                <button
                  type="button"
                  onClick={() => setContextEditorOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-medium text-[#475569] hover:border-[#EB7215]/50 hover:text-[#0F172A] cursor-pointer"
                >
                  {activeCity}
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {activeConv && (
              <button
                type="button"
                onClick={() => setContextEditorOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-[#475569] transition-colors hover:border-[#E2E8F0] hover:bg-white hover:text-[#0F172A] cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#EB7215]" aria-hidden="true" />
                <span className="hidden sm:inline">Besoins</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileRightOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-navy"
            >
              <BookOpenText className="h-3.5 w-3.5 text-[#EB7215]" />
              <span>Sources</span>
              {totalSourceCount > 0 && (
                <span className="rounded-full bg-[#FDF1E8] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#C25E14]">
                  {totalSourceCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setRightOpen((p) => !p)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:border-[#CBD5E1] hover:text-[#0F172A] cursor-pointer"
            >
              {rightOpen ? (
                <PanelRightClose className="h-3.5 w-3.5 text-[#64748B]" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5 text-[#64748B]" />
              )}
              <span>Sources</span>
              {totalSourceCount > 0 && (
                <span className="rounded-full bg-[#FDF1E8] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#C25E14]">
                  {totalSourceCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <EmailVerificationBanner compact />

        {/* Conversation Stream (AI Elements Conversation) */}
        <Conversation stickKey={stickKey}>
          <ConversationContent>
            {isConversationLoading && (
              <div className="space-y-5 pt-2" aria-label="Chargement de la conversation">
                <Skeleton className="h-11 w-2/5 ml-auto rounded-2xl" />
                <div className="flex items-start gap-3.5">
                  <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2.5">
                    <Skeleton className="h-3.5 w-24 rounded" />
                    <Skeleton className="h-4 w-full rounded" />
                    <Skeleton className="h-4 w-5/6 rounded" />
                    <Skeleton className="h-24 w-full rounded-xl mt-2" />
                  </div>
                </div>
              </div>
            )}

            {!isConversationLoading && convError && (
              <ErrorState
                message={
                  convErrObj instanceof Error ? convErrObj.message : "Conversation introuvable."
                }
                onRetry={() => void refetchConv()}
              />
            )}

            {!isConversationLoading && !convError && activeConv && messages.length === 0 && !isStreaming && (
              <ConversationEmptyState
                icon={
                  <BotAvatar
                    type="flower"
                    state="working"
                    size={96}
                    shading="plastic"
                    color="#EB7215"
                    aria-label="Assistant BatiMatch"
                  />
                }
                eyebrow="Votre catalogue BTP, en direct"
                title={
                  <>
                    Que cherchez-vous
                    <br />
                    <span className="text-[#64748B] font-medium">pour votre chantier&nbsp;?</span>
                  </>
                }
                description="Décrivez un matériau, une quantité et une ville. BatiMatch recherche dans le catalogue fournisseur vérifié et cite chaque fiche utilisée."
              >
                <div className="bm-suggestion-label mb-3 text-left">
                  COMMENCER AVEC UNE QUESTION
                </div>
                <Suggestions layout="grid">
                  {EMPTY_SUGGESTIONS.map((suggestion) => (
                    <Suggestion
                      key={suggestion}
                      suggestion={suggestion}
                      onClick={(text) => void handleSendText(text)}
                    />
                  ))}
                </Suggestions>
              </ConversationEmptyState>
            )}

            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <Message key={msg.id} from="user">
                    <MessageContent variant="user">{msg.content}</MessageContent>
                  </Message>
                );
              }

              const msgSources = getSources(msg.structured_blocks);
              const cleanedText = formatCleanChatText(msg.content);
              const isCopied = copiedMessageId === msg.id;

              return (
                <Message key={msg.id} from="assistant">
                  <MessageAvatar className="border border-[#F2E5DA] bg-[#FFF8F3]">
                    <BotAvatar
                      type="flower"
                      state="default"
                      size={28}
                      shading="plastic"
                      color="#EB7215"
                      aria-label="Assistant BatiMatch"
                    />
                  </MessageAvatar>
                  <MessageContent variant="assistant">
                    <div className="bm-answer-label">BATIMATCH AI</div>

                    {cleanedText && (
                      <MessageResponse>
                        <CitationText text={cleanedText} sources={msgSources} />
                      </MessageResponse>
                    )}

                    {msgSources.length > 0 && (
                      <Sources>
                        <SourcesTrigger count={msgSources.length} />
                        <SourcesContent>
                          {msgSources.map((src) => (
                            <Source
                              key={`${src.number}-${src.supplier_id}-${src.product_id}`}
                              href={src.url}
                              number={src.number}
                              title={src.title}
                              supplierName={src.supplier_name}
                              supplierCity={src.supplier_city}
                              verified={src.supplier_verified}
                              imageUrl={src.image_url}
                            />
                          ))}
                        </SourcesContent>
                      </Sources>
                    )}

                    {renderBlocks(msg.structured_blocks)}

                    {cleanedText && (
                      <MessageActions>
                        <MessageAction
                          label={isCopied ? "Copié" : "Copier la réponse"}
                          onClick={() => void handleCopyMessage(msg.id, msg.content)}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#26865B]" aria-hidden="true" />
                              <span className="text-[#26865B]">Copié</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Copier</span>
                            </>
                          )}
                        </MessageAction>
                        {msgSources.length > 0 && !rightOpen && (
                          <MessageAction
                            label="Ouvrir le panneau des sources"
                            onClick={() => setRightOpen(true)}
                          >
                            <BookOpenText className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Panneau sources</span>
                          </MessageAction>
                        )}
                      </MessageActions>
                    )}
                  </MessageContent>
                </Message>
              );
            })}

            {isStreaming && (
              <Message from="assistant">
                <MessageAvatar className="border border-[#F2E5DA] bg-[#FFF8F3]">
                  <Orb state={orbStateForStatus(streamingStatus)} size={24} />
                </MessageAvatar>
                <MessageContent variant="assistant">
                  <div className="bm-answer-label">BATIMATCH AI</div>
                  <AgentStatus
                    currentStatus={streamingStatus}
                    completedSteps={completedStatuses}
                  />
                  {streamingText && (
                    <MessageResponse>
                      <CitationText
                        text={formatCleanChatText(streamingText)}
                        sources={liveSources}
                      />
                    </MessageResponse>
                  )}
                  {renderBlocks(streamingBlocks)}
                </MessageContent>
              </Message>
            )}

            {streamError && (
              <div className="flex items-center justify-between gap-3 rounded-[14px] border border-error/30 bg-error/8 px-4 py-3 text-xs font-medium text-error">
                <span>{streamError}</span>
                {!conversationId && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setStreamError(null);
                      void handleCreateNew();
                    }}
                  >
                    Réessayer
                  </Button>
                )}
              </div>
            )}

            {createdRfq && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-success/35 bg-success/10 p-4 text-xs text-navy">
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
          </ConversationContent>

          <ConversationScrollButton />
        </Conversation>

        {/* Compact Single-Bar AI Elements Prompt Composer */}
        <div className="bm-composer-wrap px-4 pb-4 pt-2 sm:px-8 shrink-0">
          {selectedSupplierIds.length > 0 && (
            <PromptInputToolbar>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EB7215]/30 bg-[#FDF1E8] pl-3 pr-1.5 py-1 text-xs font-medium text-[#A7510F]">
                <span>
                  {selectedSupplierIds.length}{" "}
                  {selectedSupplierIds.length === 1
                    ? "fournisseur sélectionné"
                    : "fournisseurs sélectionnés"}
                </span>
                {selectedSupplierIds.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => void handleSendText("Compare les fournisseurs sélectionnés.")}
                    disabled={isStreaming}
                    className="rounded-full border border-[#EB7215]/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#A7510F] hover:border-[#EB7215] disabled:opacity-50 cursor-pointer"
                  >
                    Comparer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void handleSendText(
                      "Prépare une demande de devis (RFQ) pour les fournisseurs sélectionnés.",
                    )
                  }
                  disabled={isStreaming}
                  className="rounded-full bg-[#EB7215] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#D66813] disabled:opacity-50 cursor-pointer"
                >
                  Devis
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSupplierIds([])}
                  aria-label="Effacer la sélection"
                  className="rounded-full p-0.5 text-[#A7510F]/70 hover:text-[#A7510F] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </PromptInputToolbar>
          )}
          <PromptInput onSubmit={handleFormSubmit}>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onSubmitShortcut={() => void handleSendText(input)}
              placeholder="Posez une question sur les produits, les prix ou les fournisseurs…"
            />
            <PromptInputSubmit
              status={promptStatus}
              onStop={handleStopStream}
              disabled={!input.trim()}
            />
          </PromptInput>
        </div>
      </div>

      {/* Desktop Catalogue Sources Panel */}
      {rightOpen && (
        <aside className="hidden lg:block shrink-0">
          <CatalogueSourcesPanel groups={sourceGroups} onClose={() => setRightOpen(false)} />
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
              isLoading={conversationsLoading}
            />
          </div>
        </div>
      )}

      {/* Mobile Catalogue Sources Drawer */}
      {mobileRightOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-navy/40"
            onClick={() => setMobileRightOpen(false)}
          />
          <div className="relative z-10 h-full">
            <CatalogueSourcesPanel
              groups={sourceGroups}
              onClose={() => setMobileRightOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Needs Editor Drawer */}
      {contextEditorOpen && activeConv && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-navy/40"
            onClick={() => setContextEditorOpen(false)}
          />
          <div className="relative z-10 h-full">
            <ContextPanel
              context={activeConv.context_jsonb || {}}
              onSave={async (updated) => {
                await handleSaveContext(updated);
                setContextEditorOpen(false);
              }}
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
