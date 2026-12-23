import {
  Archive,
  Building2,
  Check,
  FileText,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import type { ConversationSummary } from "@/types/chat";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetContent, SheetOverlay, SheetClose } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip } from "@/components/ui/tooltip";

function groupConversations(items: ConversationSummary[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 24 * 60 * 60 * 1000;

  const groups: Record<string, ConversationSummary[]> = {
    "Aujourd'hui": [],
    Hier: [],
    "7 derniers jours": [],
    "Plus ancien": [],
  };

  for (const item of items) {
    const ts = new Date(item.updated_at).getTime();
    if (ts >= startOfToday) groups["Aujourd'hui"].push(item);
    else if (ts >= startOfToday - oneDay) groups.Hier.push(item);
    else if (ts >= startOfToday - 7 * oneDay) groups["7 derniers jours"].push(item);
    else groups["Plus ancien"].push(item);
  }
  return groups;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

interface SidebarProps {
  conversations: ConversationSummary[];
  activeId?: string;
  onCreateNew: () => void;
  onRename: (id: string, title: string) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  onCloseMobile?: () => void;
  isCreating?: boolean;
  isLoading?: boolean;
}

export function ConversationSidebar({
  conversations,
  activeId,
  onCreateNew,
  onRename,
  onArchive,
  onDelete,
  onCloseMobile,
  isCreating = false,
  isLoading = false,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const grouped = useMemo(() => groupConversations(filtered), [filtered]);
  const isMobile = Boolean(onCloseMobile);

  const commitRename = (id: string) => {
    if (editingTitle.trim()) onRename(id, editingTitle.trim());
    setEditingId(null);
  };

  const handleRenameKeyDown = (e: KeyboardEvent<HTMLInputElement>, id: string) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitRename(id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setEditingId(null);
    }
  };

  const header = (
    <div className="flex h-14 items-center justify-between px-4 shrink-0">
      <Link to="/" className="flex items-center gap-2.5 group">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDF1E8] border border-[#F6BE93]/60 text-[#EB7215]">
          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
        <span className="font-heading text-[15px] font-bold tracking-[-0.02em] text-[#0F172A]">
          BatiMatch <span className="text-[#EB7215]">AI</span>
        </span>
      </Link>
      {isMobile && <SheetClose />}
    </div>
  );

  const controls = (
    <div className="px-3 pb-2.5 space-y-2 shrink-0">
      <button
        type="button"
        onClick={onCreateNew}
        disabled={isCreating}
        className="flex w-full items-center justify-between rounded-[11px] border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] font-medium text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-[#EB7215]/55 hover:bg-[#FFFBF8] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB7215] cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#EB7215] text-white">
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
          </span>
          <span>{isCreating ? "Création en cours…" : "Nouvelle recherche"}</span>
        </span>
      </button>

      {conversations.length > 3 && (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer l'historique…"
            aria-label="Filtrer les conversations"
            className="h-8 w-full rounded-[9px] border border-transparent bg-[#ECEFF3]/80 pl-8 pr-7 text-xs text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:border-[#CBD5E1] focus:bg-white focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Effacer le filtre"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  const list = (
    <ScrollArea className="flex-1 px-2.5 py-1">
      {isLoading && conversations.length === 0 ? (
        <div className="space-y-2 px-1.5 py-2" aria-label="Chargement des conversations">
          <div className="h-3 w-20 rounded bg-[#E6EAEF] animate-pulse" />
          <div className="h-8 w-full rounded-[9px] bg-[#ECEFF3] animate-pulse" />
          <div className="h-8 w-11/12 rounded-[9px] bg-[#ECEFF3] animate-pulse" />
          <div className="h-8 w-4/5 rounded-[9px] bg-[#ECEFF3] animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-2.5 py-6 text-center text-xs text-[#94A3B8]">
          {searchQuery ? "Aucune conversation correspondante." : "Vos recherches apparaîtront ici."}
        </div>
      ) : (
        <div className="space-y-4 pb-4">
          {Object.entries(grouped).map(([label, items]) => {
            if (items.length === 0) return null;
            return (
              <div key={label}>
                <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
                  {label}
                </div>
                <div className="space-y-0.5">
                  {items.map((conv) => {
                    const isActive = conv.id === activeId;
                    const isEditing = editingId === conv.id;

                    return (
                      <div
                        key={conv.id}
                        className={`group relative flex items-center justify-between gap-1 rounded-[9px] px-2.5 py-1.5 text-[13px] transition-colors ${
                          isActive
                            ? "bg-[#EAECEF] font-medium text-[#0F172A]"
                            : "text-[#475569] hover:bg-[#EFEFF2]/80 hover:text-[#0F172A]"
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-1">
                            <input
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => handleRenameKeyDown(e, conv.id)}
                              className="h-7 flex-1 min-w-0 rounded-md border border-[#EB7215] bg-white px-2 text-xs text-[#0F172A] focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => commitRename(conv.id)}
                              aria-label="Valider le titre"
                              className="rounded p-1 text-[#26865B] hover:bg-[#26865B]/10 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Annuler"
                              className="rounded p-1 text-[#64748B] hover:bg-[#E2E8F0] cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <Link
                              to={`/app/chat/${conv.id}`}
                              onClick={onCloseMobile}
                              className="flex-1 truncate py-0.5 leading-snug"
                            >
                              {conv.title}
                            </Link>
                            <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0 pl-1">
                              <Tooltip content="Renommer">
                                <button
                                  type="button"
                                  aria-label="Renommer"
                                  onClick={() => {
                                    setEditingId(conv.id);
                                    setEditingTitle(conv.title);
                                  }}
                                  className="rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              </Tooltip>
                              <Tooltip content="Archiver">
                                <button
                                  type="button"
                                  aria-label="Archiver"
                                  onClick={() => onArchive(conv.id)}
                                  className="rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                                >
                                  <Archive className="h-3 w-3" />
                                </button>
                              </Tooltip>
                              <Tooltip content="Supprimer">
                                <button
                                  type="button"
                                  aria-label="Supprimer"
                                  onClick={() => onDelete(conv.id)}
                                  className="rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#D9534F] cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </Tooltip>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ScrollArea>
  );

  const bottom = (
    <div className="border-t border-[#E6EAEF] p-2.5 space-y-0.5 text-[12.5px] shrink-0">
      <Link
        to="/app/rfqs"
        onClick={onCloseMobile}
        className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 font-medium text-[#334155] transition-colors hover:bg-[#EAECEF]/80 hover:text-[#0F172A]"
      >
        <FileText className="h-3.5 w-3.5 text-[#EB7215]" aria-hidden="true" />
        <span>Mes demandes de devis</span>
      </Link>
      <Link
        to="/suppliers"
        onClick={onCloseMobile}
        className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[#64748B] transition-colors hover:bg-[#EAECEF]/80 hover:text-[#0F172A]"
      >
        <Building2 className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
        <span>Annuaire fournisseurs</span>
      </Link>

      <div className="pt-2 mt-1.5 border-t border-[#E6EAEF]">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-[10px] px-2 py-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-[11px] font-semibold text-white">
                {getInitials(user.full_name, user.email)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#0F172A]">
                  {user.full_name}
                </div>
                <div className="truncate text-[11px] text-[#64748B]">{user.email}</div>
              </div>
            </div>
            <Tooltip content="Se déconnecter">
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Se déconnecter"
                className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#EAECEF] hover:text-[#0F172A] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
        ) : (
          <Link to="/login">
            <Button variant="outline" size="sm" className="w-full">
              <LogIn className="h-3.5 w-3.5" />
              Connexion acheteur
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  const content = (
    <>
      {header}
      {controls}
      {list}
      {bottom}
    </>
  );

  if (isMobile) {
    return (
      <Sheet open={true} onOpenChange={() => void onCloseMobile?.()}>
        <SheetOverlay />
        <SheetContent
          side="left"
          className="flex h-full w-full max-w-[300px] flex-col bg-[#F7F8FA] text-[#0F172A] border-r border-[#E6EAEF] shadow-xl p-0"
        >
          {content}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div className="flex h-full w-[264px] shrink-0 flex-col border-r border-[#E6EAEF] bg-[#F7F8FA] text-[#0F172A]">
      {content}
    </div>
  );
}
