"use client";

import { useEffect, useRef } from "react";
import {
  AtSign,
  ChevronRight,
  CloudOff,
  LogOut,
  Mail,
  Menu,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Share2,
  UserRound,
  UserX,
  Users,
  X,
} from "lucide-react";
import type { User } from "@/lib/types";
import { cn, roleLabel } from "@/lib/utils";
import { Avatar, Button, IconButton, Kbd, Popover } from "./ui";

export function Topbar({
  title,
  query,
  currentUser,
  users,
  canAdd,
  addHint,
  addLabel,
  onQueryChange,
  onAddMovie,
  onOpenMenu,
  onOpenCustomize,
  onOpenShare,
  onOpenTeam,
  onSwitchUser,
  mode = "demo",
  onSignOut,
  onDeleteAccount,
  onOpenEmail,
  onOpenUsername,
  onRefreshTmdb,
  refreshing = false,
  isOnline = true,
  pendingCount = 0,
  syncing = false,
  onSync,
  onOpenQueue,
}: {
  title: string;
  query: string;
  currentUser: User;
  users: User[];
  canAdd: boolean;
  addHint?: string;
  addLabel?: string;
  onQueryChange: (value: string) => void;
  onAddMovie: () => void;
  onOpenMenu: () => void;
  onOpenCustomize: () => void;
  onOpenShare: () => void;
  onOpenTeam?: () => void;
  onSwitchUser: (userId: string) => void;
  mode?: "demo" | "cloud";
  onSignOut?: () => void;
  onDeleteAccount?: () => void;
  onOpenEmail?: () => void;
  onOpenUsername?: () => void;
  onRefreshTmdb?: () => void;
  refreshing?: boolean;
  isOnline?: boolean;
  pendingCount?: number;
  syncing?: boolean;
  onSync?: () => void;
  onOpenQueue?: () => void;
}) {
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (event.key === "/" && !isTyping && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="flex h-[60px] items-center gap-2 px-3 sm:gap-3 md:px-5">
        <IconButton
          label="Открыть меню"
          className="lg:hidden"
          onClick={onOpenMenu}
        >
          <Menu className="h-[18px] w-[18px]" />
        </IconButton>

        <div className="hidden min-w-0 items-center gap-1.5 text-[12px] md:flex">
          <span className="font-semibold text-faint">КиноПолка</span>
          <ChevronRight className="h-3.5 w-3.5 text-faint/60" />
          <span className="max-w-[230px] truncate font-semibold text-ink">
            {title}
          </span>
        </div>

        <div className="min-w-0 flex-1" />

        <div className="relative w-full max-w-[300px] sm:w-[260px] md:w-[300px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Найти тайтл…"
            aria-label="Поиск по фильмотеке"
            className="h-9 w-full rounded-xl border border-line bg-surface pl-8 pr-14 text-[12px] font-medium text-ink outline-none transition placeholder:text-faint focus:border-accent/50 focus:ring-2 focus:ring-accent/15"
          />
          {query ? (
            <button
              type="button"
              aria-label="Очистить поиск"
              onClick={() => onQueryChange("")}
              className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md text-faint transition hover:bg-surface-3 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 lg:block">
              <Kbd>/</Kbd>
            </span>
          )}
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={onAddMovie}
          disabled={!canAdd}
          title={canAdd ? undefined : addHint}
          className="shrink-0 px-3 sm:px-4"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">{addLabel ?? "Добавить"}</span>
        </Button>

        <IconButton
          label="Оформление таблицы"
          variant="outline"
          className="hidden sm:inline-flex"
          onClick={onOpenCustomize}
        >
          <Palette className="h-4 w-4" />
        </IconButton>

        {(!isOnline || pendingCount > 0) && (
          <button
            type="button"
            onClick={() => {
              // При наличии очереди открываем список: там можно сверить
              // тайтлы с TMDb, убрать лишнее или отправить всё.
              if (pendingCount > 0 && onOpenQueue) onOpenQueue();
              else onSync?.();
            }}
            disabled={syncing}
            title={
              !isOnline
                ? "Нет сети. Новые тайтлы и правки сохраняются в браузере и отправятся, когда интернет вернётся. Нажмите, чтобы увидеть очередь."
                : syncing
                  ? "Отправляем сохранённые изменения…"
                  : `Ждут отправки: ${pendingCount}. Нажмите, чтобы открыть очередь и сверить с TMDb.`
            }
            className={cn(
              "flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-2 text-[10.5px] font-semibold transition",
              !isOnline
                ? "border-[#e8b45a]/40 bg-[#e8b45a]/10 text-[#e8b45a]"
                : "border-line bg-surface text-muted hover:border-accent/40 hover:text-ink",
            )}
          >
            {isOnline ? (
              <RefreshCw
                className={cn("h-3.5 w-3.5", syncing && "animate-spin")}
              />
            ) : (
              <CloudOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {!isOnline
                ? "офлайн"
                : syncing
                  ? "синхронизация"
                  : `${pendingCount} в очереди`}
            </span>
          </button>
        )}

        <Popover
          width={256}
          align="end"
          trigger={
            <button
              type="button"
              aria-label="Профиль и настройки"
              className="flex items-center gap-1.5 rounded-full p-0.5 transition hover:bg-surface-3"
            >
              <Avatar user={currentUser} size={30} />
            </button>
          }
        >
          {(close) => (
            <div>
              <div className="flex items-center gap-2.5 border-b border-line px-2.5 py-2.5">
                <Avatar user={currentUser} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-ink">
                    {currentUser.name}
                  </p>
                  {currentUser.username && (
                    <p className="truncate text-[10px] text-muted">
                      @{currentUser.username}
                    </p>
                  )}
                  {/* Человек всегда должен видеть, под какой почтой он вошёл. */}
                  <p className="truncate text-[10px] text-faint">
                    {currentUser.email || "почта не указана"}
                  </p>
                  <p className="text-[10px] text-faint">
                    {roleLabel(currentUser.role)}
                    {mode === "demo" ? " · демо-профиль" : ""}
                  </p>
                </div>
              </div>

              {mode === "demo" && (
                <>
                  <div className="px-2.5 pb-1 pt-2">
                    <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-faint">
                      Проверить роль
                    </p>
                  </div>
                  <div className="space-y-0.5 px-1">
                    {users.map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => {
                          onSwitchUser(user.id);
                          close();
                        }}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-surface-2",
                          user.id === currentUser.id && "bg-accent-soft/60",
                        )}
                      >
                        <Avatar user={user} size={24} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11px] font-semibold text-ink">
                            {user.name}
                          </span>
                          <span className="block text-[9px] text-faint">
                            {roleLabel(user.role)}
                          </span>
                        </span>
                        {user.id === currentUser.id && (
                          <UserRound className="h-3.5 w-3.5 text-accent" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div className="mt-1 space-y-0.5 border-t border-line pt-1">
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    close();
                    onOpenCustomize();
                  }}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Оформление и данные
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    close();
                    onOpenShare();
                  }}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Люди и приглашения
                </button>
                {mode === "cloud" && onOpenEmail && (                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onOpenEmail();
                    }}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Сменить почту
                  </button>
                )}
                {mode === "cloud" && onOpenUsername && (
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onOpenUsername();
                    }}
                  >
                    <AtSign className="h-3.5 w-3.5" />
                    Сменить логин
                  </button>
                )}
                {onRefreshTmdb && (
                  <button
                    type="button"
                    className="menu-item"
                    disabled={refreshing}
                    onClick={() => {
                      close();
                      onRefreshTmdb();
                    }}
                  >
                    <RefreshCw
                      className={cn(
                        "h-3.5 w-3.5",
                        refreshing && "animate-spin",
                      )}
                    />
                    {refreshing
                      ? "Обновляем из TMDb…"
                      : "Обновить данные из TMDb"}
                  </button>
                )}
                {currentUser.role === "owner" && onOpenTeam && (
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onOpenTeam();
                    }}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Люди и роли
                  </button>
                )}
                {mode === "cloud" && onSignOut && (
                  <button
                    type="button"
                    className="menu-item text-negative"
                    onClick={() => {
                      close();
                      onSignOut();
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Выйти из аккаунта
                  </button>
                )}
                {mode === "cloud" && onDeleteAccount && (
                  <button
                    type="button"
                    className="menu-item text-negative"
                    onClick={() => {
                      close();
                      onDeleteAccount();
                    }}
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Удалить аккаунт
                  </button>
                )}
              </div>
              <div className="mt-1 border-t border-line px-2.5 py-2">
                <p className={cn("text-[9.5px] leading-relaxed text-faint")}>
                  {mode === "demo"
                    ? "Данные хранятся только в этом браузере. Настоящая синхронизация появится после подключения Supabase."
                    : "Данные хранятся в облаке Supabase. Видны только те листы и списки, к которым открыт доступ."}
                </p>
              </div>
            </div>
          )}
        </Popover>
      </div>
    </header>
  );
}
