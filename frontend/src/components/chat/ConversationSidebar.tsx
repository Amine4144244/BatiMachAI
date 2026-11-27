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
  X,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { ConversationSummary } from "@/types/chat";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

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
    else if (ts >= startOfToday - oneDay) groups["Hier"].push(item);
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
}

export function ConversationSidebar({
  conversations,
  activeId,
  onCreateNew,
  onRename,
  onArchive,
  onDelete,
  onCloseMobile,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const grouped = groupConversations(conversations);

  return (
    <div className="flex h-full flex-col bg-white border-r border-concrete w-[270px]">
      <div className="flex items-center justify-between border-b border-concrete px-4 h-14 shrink-0">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-navy text-white">
            <Building2 className="h-4 w-4 text-orange" />
          </div>
          <span className="font-heading text-base font-bold text-navy">
            BatiMatch <span className="text-orange">AI</span>
          </span>
        </Link>
        {onCloseMobile && (
          <button type="button" onClick={onCloseMobile} className="lg:hidden text-navy p-1">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="p-3">
        <Button variant="primary" size="sm" className="w-full justify-start" onClick={onCreateNew}>
          <Plus className="h-4 w-4" />
          Nouvelle recherche
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 space-y-4">
        {Object.entries(grouped).map(([label, list]) => {
          if (list.length === 0) return null;
          return (
            <div key={label}>
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-navy/50">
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
                          ? "bg-offwhite font-semibold text-navy border border-concrete"
                          : "text-navy/80 hover:bg-offwhite/70"
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-1">
                          <Input
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            className="h-7 px-2 py-1 text-xs"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (editingTitle.trim()) onRename(conv.id, editingTitle.trim());
                              setEditingId(null);
                            }}
                            className="p-1 text-success"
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
                            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-navy/45" />
                            <span className="truncate">{conv.title}</span>
                          </Link>
                          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              title="Renommer"
                              onClick={() => {
                                setEditingId(conv.id);
                                setEditingTitle(conv.title);
                              }}
                              className="p-1 text-navy/55 hover:text-navy"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Archiver"
                              onClick={() => onArchive(conv.id)}
                              className="p-1 text-navy/55 hover:text-navy"
                            >
                              <Archive className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Supprimer"
                              onClick={() => onDelete(conv.id)}
                              className="p-1 text-navy/55 hover:text-error"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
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

      <div className="border-t border-concrete p-3 space-y-1.5 text-xs">
        <Link
          to="/app/rfqs"
          className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 font-medium text-navy/80 hover:bg-offwhite hover:text-navy"
        >
          <FileText className="h-4 w-4 text-orange" />
          Mes demandes de devis (RFQs)
        </Link>
        <Link
          to="/suppliers"
          className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-navy/75 hover:bg-offwhite hover:text-navy"
        >
          <Building2 className="h-4 w-4 text-navy/55" />
          Annuaire fournisseurs
        </Link>

        <div className="pt-2 border-t border-concrete">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="truncate">
                <div className="font-semibold text-navy truncate">{user.full_name}</div>
                <div className="text-[11px] text-navy/60 truncate">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                title="Se déconnecter"
                className="p-1.5 rounded-lg text-navy/60 hover:bg-offwhite hover:text-navy"
              >
                <LogOut className="h-4 w-4" />
              </button>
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
    </div>
  );
}
