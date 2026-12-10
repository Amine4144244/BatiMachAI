import {
  Archive,
  Building2,
  Check,
  FileText,
  LogIn,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { ConversationSummary } from "@/types/chat";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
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

interface SidebarProps {
  conversations: ConversationSummary[];
  activeId?: string;
  onCreateNew: () => void;
  onRename: (id: string, title: string) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  onCloseMobile?: () => void;
  isCreating?: boolean;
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
}: SidebarProps) {
  const { user, logout } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const grouped = groupConversations(conversations);
  const isMobile = Boolean(onCloseMobile);

  const header = (
    <div className="flex items-center justify-between border-b border-[#2b3944] px-4 h-14 shrink-0">
      <Link to="/" className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#1b2a35] border border-[#2b3944]">
          <Building2 className="h-4 w-4 text-[#EB7215]" />
        </div>
        <span className="font-heading text-base font-bold text-[#f4f6f7]">
          BatiMatch <span className="text-[#EB7215]">AI</span>
        </span>
      </Link>
      {isMobile && <SheetClose />}
    </div>
  );

  const newSearchButton = (
    <div className="p-3">
      <Button variant="primary" size="sm" className="w-full justify-start" onClick={onCreateNew} disabled={isCreating}>
        {isCreating ? (
          <span className="flex items-center gap-2"><Plus className="h-4 w-4" /> Création en cours…</span>
        ) : (
          <span className="flex items-center gap-2"><Plus className="h-4 w-4" /> Nouvelle recherche</span>
        )}
      </Button>
    </div>
  );

  const list = (
    <ScrollArea className="flex-1 px-2.5 space-y-4">
      {Object.entries(grouped).map(([label, list]) => {
        if (list.length === 0) return null;
        return (
          <div key={label}>
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#8a97a0]">
              {label}
            </div>
            <div className="space-y-0.5">
              {list.map((conv) => {
                const isActive = conv.id === activeId;
                const isEditing = editingId === conv.id;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center justify-between gap-1 rounded-[10px] px-2.5 py-2 text-xs transition-colors ${
                      isActive
                        ? `bg-[#263541] font-semibold text-[#f4f6f7] border border-[#2b3944]`
                        : `text-[#e8edf0]/90 hover:bg-[#263541]`
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1">
                        <Input
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          className="h-7 px-2 py-1 text-xs border border-[#2b3944] bg-[#111c27] text-[#e8edf0] placeholder:text-[#bac5cc]/60 focus:border-[#EB7215]"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingTitle.trim()) onRename(conv.id, editingTitle.trim());
                            setEditingId(null);
                          }}
                          className="p-1 text-[#26865B] hover:text-[#26865B]/90"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <Link
                          to={`/app/chat/${conv.id}`}
                          onClick={onCloseMobile}
                          className="flex flex-1 items-center gap-2 truncate"
                        >
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1b2a35] border border-[#2b3944] text-[#EB7215]">
                            <MessageSquare className="h-3 w-3" />
                          </div>
                          <span className="truncate text-[#e8edf0]">{conv.title}</span>
                        </Link>
                        <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                          <Tooltip content="Renommer">
                            <button
                              type="button"
                              title="Renommer"
                              onClick={() => {
                                setEditingId(conv.id);
                                setEditingTitle(conv.title);
                              }}
                              className="p-1 text-[#bac5cc] hover:text-[#f4f6f7]"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </Tooltip>
                          <Tooltip content="Archiver">
                            <button
                              type="button"
                              title="Archiver"
                              onClick={() => onArchive(conv.id)}
                              className="p-1 text-[#bac5cc] hover:text-[#f4f6f7]"
                            >
                              <Archive className="h-3 w-3" />
                            </button>
                          </Tooltip>
                          <Tooltip content="Supprimer">
                            <button
                              type="button"
                              title="Supprimer"
                              onClick={() => onDelete(conv.id)}
                              className="p-1 text-[#bac5cc] hover:text-[#d9534f]"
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
    </ScrollArea>
  );

  const bottom = (
    <div className="border-t border-[#2b3944] p-3 space-y-1.5 text-xs">
      <Link
        to="/app/rfqs"
        className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 font-medium text-[#e8edf0]/90 hover:bg-[#263541] hover:text-[#f4f6f7]"
      >
        <FileText className="h-4 w-4 text-[#EB7215]" />
        Mes demandes de devis (RFQs)
      </Link>
      <Link
        to="/suppliers"
        className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-[#bac5cc] hover:text-[#f4f6f7] hover:bg-[#263541]"
      >
        <Building2 className="h-4 w-4 text-[#bac5cc]/60" />
        Annuaire fournisseurs
      </Link>

      <div className="pt-2 border-t border-[#2b3944]">
        {user ? (
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="truncate">
              <div className="font-semibold text-[#f4f6f7] truncate">{user.full_name}</div>
              <div className="text-[11px] text-[#bac5cc] truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              title="Se déconnecter"
              className="p-1.5 rounded-lg text-[#bac5cc] hover:bg-[#263541] hover:text-[#f4f6f7]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link to="/login">
            <Button variant="outline" size="sm" className="w-full border-[#2b3944] text-[#bac5cc] hover:bg-[#263541] hover:text-[#f4f6f7]">
              <LogIn className="h-3.5 w-3.5" />
              Connexion acheteur
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  const content = (<>{header}{newSearchButton}{list}{bottom}</>);

  // Mobile: shadcn/ui Sheet drawer portaled to body.
  if (isMobile) {
    return (
      <Sheet open={true} onOpenChange={() => void onCloseMobile?.()}>
        <SheetOverlay />
        <SheetContent side="left" className="h-full w-full max-w-[420px] bg-[#111c27] text-[#e8edf0] border-l border-[#2b3944] shadow-xl">
          {content}
        </SheetContent>
      </Sheet>
    );
  }

  // Desktop: fixed sidebar.
  return (
    <div className="bm-sidebar flex h-full flex-col w-[282px] shrink-0">
      {content}
    </div>
  );
}

