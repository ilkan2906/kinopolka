"use client";

import {
  BookOpen,
  ChartNoAxesColumn,
  ChevronDown,
  Clapperboard,
  Compass,
  Eye,
  History,
  Layers3,
  Library,
  ListPlus,
  LockKeyhole,
  LogOut,
  NotebookPen,
  Play,
  Settings2,
  Share2,
  ShieldCheck,
  Sparkles,
  UsersRound,
  Wand2,
  X,
} from "lucide-react";
import { useState } from "react";
import type { ListDef, StatusDef, User, ViewMode } from "@/lib/types";
import type { SheetId } from "@/lib/sheets";
import { cn, plural, roleLabel } from "@/lib/utils";
import { Avatar, IconButton, Popover } from "./ui";

type Counts = Record<string, number>;

function NavItem({
  icon,
  label,
  count,
  active,
  onClick,
  dotColor,
  emoji,
  lock,
  badge,
}: {
  icon?: React.ReactNode;
  label: string;
  count?: number;
  active?: boolean;
  onClick: () => void;
  dotColor?: string;
  emoji?: string;
  lock?: boolean;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-2 rounded-lg px-2.5 py-[7px] text-left text-[12.5px] font-medium transition",
        active
          ? "bg-accent-soft text-ink shadow-[inset_2px_0_0_var(--accent)]"
          : "text-ink hover:bg-surface-2 hover:text-accent",
      )}
    >
      {emoji ? (
        <span className="ml-0.5 w-5 shrink-0 text-center text-[13px] leading-none">
          {emoji}
        </span>
      ) : dotColor ? (
        <span
          className="ml-0.5 h-2 w-2 shrink-0 rounded-full"
          style={{ background: dotColor }}
        />
      ) : (
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-transparent",
            active ? "text-accent" : "text-muted group-hover:text-ink",
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge}
      {lock && (
        <LockKeyhole className="h-3 w-3 shrink-0 text-faint" aria-label="Нет доступа к тайтлам" />
      )}
      {typeof count === "number" && (
        <span
          className={cn(
            "rounded px-1 text-[9.5px] font-semibold tabular-nums",
            active ? "bg-accent/15 text-accent" : "text-muted",
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function CollapsibleHeader({
  label,
  hint,
  open,
  onToggle,
  action,
}: {
  label: string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-1 flex items-center justify-between px-2.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="group flex min-w-0 items-center gap-1.5 text-left"
      >
        <ChevronDown
          className={cn(
            "h-3 w-3 shrink-0 text-faint transition-transform",
            !open && "-rotate-90",
          )}
        />
        <span className="truncate text-[9px] font-bold uppercase tracking-[0.15em] text-muted transition group-hover:text-ink">
          {label}
        </span>
      </button>
      {action ?? (
        hint ? (
          <span className="shrink-0 text-[8.5px] font-semibold uppercase tracking-wider text-muted">
            {hint}
          </span>
        ) : null
      )}
    </div>
  );
}

const SIDEBAR_SECTIONS_KEY = "kinopolka.sidebar.sections.v1";

export function Sidebar({
  currentUser,
  activeOwnerId,
  sheetUsers,
  lists,
  counts,
  statuses = [],
  recommendationCount = 0,
  currentSheet,
  view,
  members,
  lockedOwnerIds,
  onSelectSheet,
  onSelectView,
  onAddList,
  onOpenShare,
  onOpenAccess,
  onOpenCustomize,
  onOpenRecommendations,
  onSwitchUser,
  onClose,
  mode = "demo",
  showOverlaps = false,
  overlapPeople = 0,
  onSignOut,
}: {
  currentUser: User;
  activeOwnerId: string;
  sheetUsers: User[];
  lists: ListDef[];
  counts: Counts;
  // Набор статусов владельца активного листа.
  statuses?: StatusDef[];
  recommendationCount?: number;
  currentSheet: SheetId;
  view: ViewMode;
  members: User[];
  lockedOwnerIds: string[];
  onSelectSheet: (sheet: SheetId) => void;
  onSelectView: (view: ViewMode) => void;
  onAddList: () => void;
  onOpenShare: () => void;
  onOpenAccess: () => void;
  onOpenCustomize: () => void;
  onOpenRecommendations?: () => void;
  onSwitchUser: (userId: string) => void;
  onClose?: () => void;
  mode?: "demo" | "cloud";
  showOverlaps?: boolean;
  overlapPeople?: number;
  onSignOut?: () => void;
}) {
  // Начальное состояние читаем сразу при первом рендере. Компонент живёт
  // только на клиенте (после монтирования), поэтому window уже доступен.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(SIDEBAR_SECTIONS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, boolean>;
      }
    } catch {
      // Состояние секций — вспомогательное, ошибку не показываем.
    }
    return {};
  });

  const toggleSection = (id: string) => {
    setCollapsed((previous) => {
      const next = { ...previous, [id]: !previous[id] };
      try {
        window.localStorage.setItem(SIDEBAR_SECTIONS_KEY, JSON.stringify(next));
      } catch {
        // Приватный режим — просто не запоминаем.
      }
      return next;
    });
  };

  const isOpen = (id: string) => !collapsed[id];

  const memberList = members.length ? members : [currentUser];
  const activeOwnerUser =
    sheetUsers.find((user) => user.id === activeOwnerId) ?? currentUser;
  const ownLists = lists.filter((list) => list.ownerId === currentUser.id);
  const friendLists = lists.filter((list) => list.ownerId !== currentUser.id);

  const renderList = (list: ListDef) => {
    const owner = sheetUsers.find((user) => user.id === list.ownerId);
    return (
      <NavItem
        key={list.id}
        label={list.title}
        emoji={list.emoji || undefined}
        dotColor={list.emoji ? undefined : list.color}
        count={counts[`list:${list.id}`] ?? 0}
        active={view === "table" && currentSheet === `list:${list.id}`}
        onClick={() => onSelectSheet(`list:${list.id}`)}
        lock={Boolean(owner && lockedOwnerIds.includes(owner.id))}
        badge={
          list.ownerId !== currentUser.id && owner ? (
            <span
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[7.5px] font-bold text-black/70"
              style={{ background: owner.color }}
              title={`Список ${owner.name}`}
            >
              {owner.initials}
            </span>
          ) : undefined
        }
      />
    );
  };

  return (
    <aside className="flex h-full w-[276px] shrink-0 flex-col border-r border-line bg-surface/70 backdrop-blur-xl">
      <div className="flex items-center gap-3 px-4 pb-4 pt-5">
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent-soft text-accent shadow-[0_8px_20px_-12px_var(--accent)]">
          <Clapperboard className="h-[19px] w-[19px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-semibold leading-tight tracking-[-0.02em] text-ink">
            КиноПолка
          </p>
          <p className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted">
            ваша фильмотека
          </p>
        </div>
        {onClose ? (
          <IconButton label="Закрыть меню" size="sm" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        ) : mode === "demo" ? (
          <span className="rounded-full border border-line bg-surface-2 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-faint">
            демо
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-2.5 pb-4">
        <div>
          <p className="mb-1 px-2.5 text-[9px] font-bold uppercase tracking-[0.15em] text-faint">
            Обзор
          </p>
          <div className="space-y-0.5">
            <NavItem
              icon={<ChartNoAxesColumn className="h-[15px] w-[15px]" />}
              label="Статистика"
              active={view === "stats"}
              onClick={() => onSelectView("stats")}
            />
            <NavItem
              icon={<Layers3 className="h-[15px] w-[15px]" />}
              label="Списки и коллекции"
              count={lists.length}
              active={view === "lists"}
              onClick={() => onSelectView("lists")}
            />
            <NavItem
              icon={<Compass className="h-[15px] w-[15px]" />}
              label="Подборки"
              active={view === "catalog"}
              onClick={() => onSelectView("catalog")}
            />
            <NavItem
              icon={<Wand2 className="h-[15px] w-[15px]" />}
              label="Рекомендации"
              active={view === "recommendations"}
              onClick={() => onSelectView("recommendations")}
            />
            <NavItem
              icon={<Sparkles className="h-[15px] w-[15px]" />}
              label="Советы друзьям"
              count={recommendationCount > 0 ? recommendationCount : undefined}
              active={false}
              onClick={() => onOpenRecommendations?.()}
            />
            <NavItem
              icon={<Play className="h-[15px] w-[15px]" />}
              label="Продолжить просмотр"
              active={view === "continue"}
              onClick={() => onSelectView("continue")}
            />
            <NavItem
              icon={<History className="h-[15px] w-[15px]" />}
              label="Лента активности"
              active={view === "activity"}
              onClick={() => onSelectView("activity")}
            />
            {showOverlaps && (
              <NavItem
                icon={<Sparkles className="h-[15px] w-[15px]" />}
                label="Совпадения"
                count={overlapPeople > 0 ? overlapPeople : undefined}
                active={view === "overlaps"}
                onClick={() => onSelectView("overlaps")}
              />
            )}
            <NavItem
              icon={<BookOpen className="h-[15px] w-[15px]" />}
              label="Инструкция"
              active={view === "guide"}
              onClick={() => onSelectView("guide")}
            />
            <NavItem
              icon={<NotebookPen className="h-[15px] w-[15px]" />}
              label="Заметки"
              active={view === "notes"}
              onClick={() => onSelectView("notes")}
            />
          </div>
        </div>

        <div>
          <CollapsibleHeader
            label="Листы"
            hint="у каждого свой"
            open={isOpen("sheets")}
            onToggle={() => toggleSection("sheets")}
          />
          {isOpen("sheets") && (
            <div className="space-y-0.5">
              {sheetUsers.map((user) => {
                const sheetId = `sheet:${user.id}` as const;
                const isOwn = user.id === currentUser.id;
                const isLocked = lockedOwnerIds.includes(user.id);
                return (
                  <NavItem
                    key={user.id}
                    icon={<Library className="h-[15px] w-[15px]" />}
                    label={isOwn ? "Мой лист" : `Лист · ${user.name}`}
                    count={counts[sheetId] ?? 0}
                    active={view === "table" && currentSheet === sheetId}
                    onClick={() => onSelectSheet(sheetId)}
                    lock={isLocked}
                    badge={
                      isOwn ? undefined : (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: user.color }}
                          title={user.name}
                        />
                      )
                    }
                  />
                );
              })}
            </div>
          )}

          <div className="mt-3">
            <CollapsibleHeader
              label="Статусы в активном листе"
              hint={activeOwnerUser.name}
              open={isOpen("statuses")}
              onToggle={() => toggleSection("statuses")}
            />
            {isOpen("statuses") && (
              <div className="space-y-0.5">
                {statuses.map((item) => (
                  <NavItem
                    key={item.id}
                    label={item.label}
                    dotColor={item.color}
                    count={counts[item.id] ?? 0}
                    active={view === "table" && currentSheet === item.id}
                    onClick={() => onSelectSheet(item.id)}
                    lock={lockedOwnerIds.includes(activeOwnerUser.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <CollapsibleHeader
            label="Мои списки"
            open={isOpen("ownLists")}
            onToggle={() => toggleSection("ownLists")}
            action={
              <button
                type="button"
                onClick={onAddList}
                disabled={currentUser.role === "reader"}
                className="text-[9.5px] font-semibold text-faint transition hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
              >
                + новый
              </button>
            }
          />
          {isOpen("ownLists") && (
            <>
              <div className="space-y-0.5">{ownLists.map(renderList)}</div>
              {ownLists.length === 0 && (
                <button
                  type="button"
                  onClick={onAddList}
                  disabled={currentUser.role === "reader"}
                  className="mt-0.5 flex w-full items-center gap-2 rounded-lg border border-dashed border-line px-2.5 py-2 text-[11px] font-medium text-faint transition hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  Создать первый список
                </button>
              )}
            </>
          )}
        </div>

        {friendLists.length > 0 && (
          <div className="rounded-xl border border-line/70 bg-surface-2/30 p-1.5">
            <CollapsibleHeader
              label="Списки друзей"
              open={isOpen("friendLists")}
              onToggle={() => toggleSection("friendLists")}
              action={
                <span className="rounded px-1 text-[9px] font-semibold tabular-nums text-faint">
                  {friendLists.length}
                </span>
              }
            />
            {isOpen("friendLists") && (
              <>
                <div className="space-y-0.5">{friendLists.map(renderList)}</div>
                <p className="mt-1 px-1 text-[9px] leading-relaxed text-faint">
                  Видны только списки, куда вас пригласил владелец.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-line p-2.5">
        <button
          type="button"
          onClick={onOpenShare}
          className="group w-full rounded-xl border border-line bg-surface-2/70 p-2.5 text-left transition hover:border-accent/30 hover:bg-surface-2"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-faint">
              <UsersRound className="h-3.5 w-3.5" />
              Люди и приглашения
            </span>
            <Share2 className="h-3 w-3 text-faint transition group-hover:text-accent" />
          </div>
          <div className="mt-2 flex items-center justify-between">
            <div className="flex -space-x-1.5">
              {memberList.slice(0, 4).map((user) => (
                <Avatar key={user.id} user={user} size={22} ring />
              ))}
            </div>
            <span className="truncate pl-2 text-[10px] font-medium text-muted">
              {activeOwnerUser.name} · {memberList.length}{" "}
              {plural(memberList.length, "участник", "участника", "участников")}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAccess}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-2.5 py-2 text-left transition hover:border-accent/30 hover:bg-surface-2"
        >
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-faint">
            <ShieldCheck className="h-3.5 w-3.5" />
            Кто что видит
          </span>
          <span className="text-[9px] text-faint">матрица доступов</span>
        </button>

        <Popover
          width={250}
          align="start"
          trigger={
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface px-2 py-1.5 text-left transition hover:border-line-strong"
            >
              <Avatar user={currentUser} size={28} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-semibold leading-tight text-ink">
                  {currentUser.name}
                </p>
                <p className="truncate text-[9.5px] text-faint">
                  {roleLabel(currentUser.role)}
                  {mode === "demo" ? " · демо-профиль" : ""}
                </p>
              </div>
              <Settings2 className="h-4 w-4 shrink-0 text-faint" />
            </button>
          }
        >
          {(close) => (
            <div>
              <div className="px-2.5 pb-1 pt-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-faint">
                  {mode === "demo" ? "Демо-пользователи" : "Аккаунт"}
                </p>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-faint">
                  {mode === "demo"
                    ? "Переключитесь, чтобы проверить права."
                    : "Вы вошли в свой аккаунт КиноПолки."}
                </p>
              </div>
              <div className="space-y-0.5 px-1 pb-1">
                {(mode === "demo" ? sheetUsers : [currentUser]).map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => {
                      if (mode !== "demo") {
                        close();
                        return;
                      }
                      onSwitchUser(user.id);
                      close();
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-surface-2",
                      user.id === currentUser.id && "bg-accent-soft/60",
                    )}
                  >
                    <Avatar user={user} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-semibold text-ink">
                        {user.name}
                      </span>
                      <span className="block text-[9.5px] text-faint">
                        {roleLabel(user.role)}
                      </span>
                    </span>
                    {mode === "demo" && user.id === currentUser.id && (
                      <Eye className="h-3.5 w-3.5 text-accent" />
                    )}
                  </button>
                ))}
              </div>
              <div className="border-t border-line p-1">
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
              </div>
            </div>
          )}
        </Popover>
      </div>
    </aside>
  );
}
