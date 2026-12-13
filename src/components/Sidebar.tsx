import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Menu,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { Conversation, NavSection } from '../types/zora';
import type { Translations } from '../i18n/translations';
import { filterAndSortConversations } from '../utils/zoraLogic';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  conversations: Conversation[];
  activeConversationId: string;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  userPhotoUrl?: string | null;
  userName?: string | null;
  t: Translations;
}

const ZORA_ORB = '/src/assets/images/zora_orb_logo_1797173435819.jpg';

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  conversations,
  activeConversationId,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onTogglePin,
  onDeleteConversation,
  userPhotoUrl,
  userName,
  t,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const sortedConversations = useMemo(
    () => filterAndSortConversations(conversations, searchQuery),
    [conversations, searchQuery],
  );

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const commitRename = (convId: string) => {
    const trimmed = editTitle.trim();
    if (trimmed) {
      onRenameConversation(convId, trimmed);
    }
    setEditingId(null);
  };

  const renderSidebarBody = (onItemPicked?: () => void) => (
    <div className="flex flex-col h-full w-full">
      {/* ZORA Brand Header */}
      <div className="flex items-center justify-between gap-2.5 px-3.5 pt-4 pb-3">
        <button
          type="button"
          onClick={() => {
            onSelectSection('chat');
            onItemPicked?.();
          }}
          className="flex items-center gap-2.5 min-w-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl"
        >
          <div className="w-9 h-9 rounded-xl overflow-hidden border border-sky-400/40 shadow-md shadow-sky-500/20 shrink-0 group-hover:scale-105 transition-transform">
            <img
              src={ZORA_ORB}
              alt="ZORA"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="text-base font-bold tracking-wide text-slate-900 dark:text-white font-display truncate">
            ZORA
          </span>
        </button>

        {mobileDrawerOpen && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close Sidebar"
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* ONLY New Chat button, Settings button, and Recents section */}
      <div className="px-3 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onItemPicked?.();
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white text-xs font-semibold shadow-md shadow-sky-500/20 hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{t.nav.newChat}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectSection('settings');
            onItemPicked?.();
          }}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          className={`w-full flex items-center gap-2.5 py-2 px-3 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            activeSection === 'settings'
              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-400/35'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>{t.nav.settings}</span>
        </button>
      </div>

      {/* Recents Section */}
      <div className="mt-4 flex-1 min-h-0 flex flex-col px-3">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.nav.recents}
          </span>
        </div>

        <div className="flex items-center gap-2 px-2.5 py-1.5 mb-2 rounded-xl bg-slate-100 dark:bg-[#12192C] border border-slate-200 dark:border-slate-800 focus-within:border-sky-400/60">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.nav.searchChats}
            aria-label={t.nav.searchChats}
            className="flex-1 min-w-0 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="text-slate-400 hover:text-slate-200"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto space-y-1 pe-0.5">
          {sortedConversations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-500 px-2 py-4 text-center">
              {t.nav.noChats}
            </p>
          ) : (
            sortedConversations.map((conv) => {
              const isSelected = activeSection === 'chat' && conv.id === activeConversationId;
              const isEditing = editingId === conv.id;

              return (
                <div
                  key={conv.id}
                  className={`group relative flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs transition-colors ${
                    isSelected
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-200 border border-sky-400/35'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename(conv.id);
                      }}
                      className="flex items-center gap-1 w-full"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onBlur={() => commitRename(conv.id)}
                        autoFocus
                        className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-sky-400 text-xs text-slate-900 dark:text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save title"
                        className="p-1 text-emerald-400 hover:text-emerald-300"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          onSelectSection('chat');
                          onItemPicked?.();
                        }}
                        className="flex-1 min-w-0 text-start flex items-center gap-1.5 focus-visible:outline-none"
                      >
                        {conv.pinned && <Pin className="w-3 h-3 text-sky-400 shrink-0" />}
                        <span className="truncate font-medium">{conv.title}</span>
                      </button>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startRename(conv);
                          }}
                          aria-label={`Rename ${conv.title}`}
                          title="Rename"
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-sky-400"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(conv.id);
                          }}
                          aria-label={`${conv.pinned ? 'Unpin' : 'Pin'} ${conv.title}`}
                          title={conv.pinned ? 'Unpin' : 'Pin'}
                          className={`p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 ${
                            conv.pinned ? 'text-sky-400' : 'text-slate-400 hover:text-sky-400'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteConversation(conv.id);
                          }}
                          aria-label={`Delete ${conv.title}`}
                          title="Delete"
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Account Profile */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            onSelectSection('settings');
            onItemPicked?.();
          }}
          className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
            {userPhotoUrl ? (
              <img
                src={userPhotoUrl}
                alt={userName || 'User'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-4 h-4 text-slate-500 dark:text-slate-300" />
            )}
          </div>
          <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
            {userName || t.nav.settings}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        aria-label="ZORA Sidebar"
        className="hidden md:flex flex-col w-[264px] shrink-0 bg-white/95 dark:bg-[#0B101D] border-e border-slate-200 dark:border-slate-800/80 select-none z-20"
      >
        {renderSidebarBody()}
      </aside>

      {/* Mobile Slide-Over Recents Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-[#0B101D] border-e border-slate-200 dark:border-slate-800 shadow-2xl">
            {renderSidebarBody(() => setMobileDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Mobile Compact Bottom Bar: New Chat | Recents | Settings */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0B101D]/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-around gap-1.5"
      >
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex-1 flex items-center justify-center gap-1.5 min-h-[42px] px-2 py-1.5 rounded-xl text-slate-600 dark:text-slate-300"
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span className="text-xs font-medium whitespace-nowrap">{t.nav.recents}</span>
        </button>

        <button
          type="button"
          onClick={onNewChat}
          className="flex-1 flex items-center justify-center gap-1.5 min-h-[42px] px-2 py-1.5 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-400/30"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="text-xs font-medium whitespace-nowrap">{t.nav.newChat}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSection(activeSection === 'settings' ? 'chat' : 'settings')}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          className={`flex-1 flex items-center justify-center gap-1.5 min-h-[42px] px-2 py-1.5 rounded-xl transition-colors ${
            activeSection === 'settings'
              ? 'text-sky-600 dark:text-sky-300 bg-sky-500/10 border border-sky-400/30'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {activeSection === 'settings' ? <Clock className="w-4 h-4 shrink-0" /> : <Settings className="w-4 h-4 shrink-0" />}
          <span className="text-xs font-medium whitespace-nowrap">
            {activeSection === 'settings' ? t.nav.chat : t.nav.settings}
          </span>
        </button>
      </nav>
    </>
  );
};
