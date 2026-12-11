"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Layers3,
  LockKeyhole,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { statusesForOwner } from "@/lib/statuses";
import {
  canAddToListItems,
  canManageList,
} from "@/lib/permissions";
import type { ListDef, Movie, StatusDef, User, WatchStatus } from "@/lib/types";
import { cn, groupCollectionsByOwner, matchesSmartQuery, plural } from "@/lib/utils";
import { Avatar, Badge, Button, IconButton, Popover } from "./ui";
import { Poster } from "./poster";

function ListCard({
  list,
  movies,
  users,
  currentUser,
  onOpen,
  onEdit,
  onDelete,
  onShare,
  onAddItems,
}: {
  list: ListDef;
  movies: Movie[];
  users: User[];
  currentUser: User;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onShare: () => void;
  onAddItems: () => void;
}) {
  const items = movies.filter((movie) => movie.listIds.includes(list.id));
  const preview = items.slice(0, 3);
  const owner = users.find((user) => user.id === list.ownerId) ?? currentUser;
  const members = users.filter(
    (user) =>
      user.id === list.ownerId ||
      user.role === "owner" ||
      list.sharedWith.includes(user.id) ||
      list.editors.includes(user.id),
  );
  const manageable = canManageList(currentUser, list);
  const canAddItems = canAddToListItems(currentUser, list);
  const visibleIds = new Set(users.map((user) => user.id));
  const editorCount = list.editors.filter(
    (id) => id !== list.ownerId && visibleIds.has(id),
  ).length;

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:border-line-strong hover:shadow-pop">
      <button
        type="button"
        onClick={onOpen}
        className="relative block h-[128px] w-full overflow-hidden text-left"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${list.color} 32%, transparent), var(--surface-2) 70%)`,
        }}
      >
        <span
          className="absolute -right-6 -top-10 h-32 w-32 rounded-full opacity-30 blur-2xl"
          style={{ background: list.color }}
        />
        <span
          className="absolute -bottom-8 left-6 h-20 w-20 rounded-full opacity-15 blur-xl"
          style={{ background: list.color }}
        />

        {list.emoji && (
          <span className="absolute left-4 top-3 text-[30px] leading-none drop-shadow-lg">
            {list.emoji}
          </span>
        )}

        <div className="relative flex h-full items-end gap-2 px-4 pb-3">
          {preview.length > 0 ? (
            <div className="flex items-end -space-x-3">
              {preview.map((movie, index) => (
                <Poster
                  key={movie.id}
                  movie={movie}
                  variant={index === 1 ? "lg" : "md"}
                  className={cn(
                    "origin-bottom shadow-pop transition-transform duration-300",
                    index === 0 && "-rotate-[4deg]",
                    index === 1 && "z-10 -translate-y-2 rotate-[1deg]",
                    index === 2 && "rotate-[5deg]",
                  )}
                />
              ))}
            </div>
          ) : (
            <div className="flex h-[64px] w-[46px] items-center justify-center rounded-md border border-white/15 bg-black/20 text-white/50">
              <Layers3 className="h-5 w-5" />
            </div>
          )}
          <div className="mb-1 ml-auto flex flex-col items-end gap-1">
            <Badge className="border-white/10 bg-black/25 text-white/90 backdrop-blur">
              {items.length}{" "}
              {plural(items.length, "тайтл", "тайтла", "тайтлов")}
            </Badge>
            <div className="flex -space-x-1.5">
              {members.slice(0, 3).map((user) => (
                <Avatar key={user.id} user={user} size={18} ring />
              ))}
            </div>
          </div>
        </div>
      </button>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 text-left"
          >
            <h3 className="flex items-center gap-1.5 truncate font-display text-[13px] font-medium tracking-[-0.01em] text-ink transition group-hover:text-accent">
              <span className="truncate">{list.title}</span>
              {list.ownerId !== currentUser.id && (
                <span
                  className="flex h-4 shrink-0 items-center gap-0.5 rounded-full px-1 text-[8px] font-bold text-black/70"
                  style={{ background: owner.color }}
                  title={`Список ${owner.name}`}
                >
                  {owner.initials}
                </span>
              )}
            </h3>
            <p className="mt-1 line-clamp-2 text-[10.5px] leading-relaxed text-muted">
              {list.description || "Без описания"}
            </p>
          </button>
          <Popover
            width={210}
            align="end"
            trigger={
              <button
                type="button"
                aria-label={`Действия со списком «${list.title}»`}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint opacity-100 transition hover:bg-surface-3 hover:text-ink md:opacity-0 md:group-hover:opacity-100"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            }
          >
            {(close) => (
              <div className="space-y-0.5">
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    close();
                    onOpen();
                  }}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  Открыть таблицу
                </button>
                {canAddItems && (
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onAddItems();
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Добавить из моего листа
                  </button>
                )}
                {manageable && (
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onEdit();
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Изменить список
                  </button>
                )}
                {manageable && (
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onShare();
                    }}
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Доступ к списку
                  </button>
                )}
                {manageable && (
                  <button
                    type="button"
                    className="menu-item"
                    data-danger="true"
                    onClick={() => {
                      close();
                      onDelete();
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Удалить список
                  </button>
                )}
              </div>
            )}
          </Popover>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
          <span className="flex min-w-0 items-center gap-1 text-[9.5px] text-faint">
            {list.shared ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-accent">
                <UsersRound className="h-3 w-3" />
                совместный
                {editorCount > 0 && ` · ${editorCount}`}
              </span>
            ) : list.emoji ? (
              <span className="text-[11px] leading-none">{list.emoji}</span>
            ) : (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: list.color }}
              />
            )}
            <span className="truncate">
              {list.ownerId !== currentUser.id
                ? `список ${owner.name}`
                : items.length > 0
                  ? items
                      .slice(0, 2)
                      .map((movie) => movie.title)
                      .join(", ")
                  : "добавьте первый тайтл"}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {canAddItems && (
              <button
                type="button"
                onClick={onAddItems}
                title="Добавить тайтлы из листа"
                aria-label={`Добавить тайтлы в список «${list.title}»`}
                className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition hover:bg-accent-soft hover:text-accent"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpen}
              className="flex items-center gap-0.5 text-[10px] font-semibold text-accent transition hover:gap-1"
            >
              Открыть
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ListSection({
  title,
  hint,
  lists,
  movies,
  users,
  currentUser,
  onCreate,
  onOpenList,
  onEditList,
  onDeleteList,
  onShareList,
  onAddItems,
}: {
  title: string;
  hint: string;
  lists: ListDef[];
  movies: Movie[];
  users: User[];
  currentUser: User;
  onCreate?: () => void;
  onOpenList: (listId: string) => void;
  onEditList: (list: ListDef) => void;
  onDeleteList: (list: ListDef) => void;
  onShareList: (list: ListDef) => void;
  onAddItems: (list: ListDef) => void;
}) {
  if (lists.length === 0) return null;
  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
          {title}
        </h3>
        <Badge tone="neutral">{lists.length}</Badge>
        <span className="text-[10px] text-faint">{hint}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {lists.map((list) => (
          <ListCard
            key={list.id}
            list={list}
            movies={movies}
            users={users}
            currentUser={currentUser}
            onOpen={() => onOpenList(list.id)}
            onEdit={() => onEditList(list)}
            onDelete={() => onDeleteList(list)}
            onShare={() => onShareList(list)}
            onAddItems={() => onAddItems(list)}
          />
        ))}
        {onCreate && (
          <button
            type="button"
            onClick={onCreate}
            className="group flex min-h-[248px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line-strong bg-surface/40 p-6 text-center transition hover:border-accent/50 hover:bg-accent-soft/30"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/20 bg-accent-soft text-accent transition group-hover:scale-105">
              <Plus className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-[12px] font-medium text-ink">
                Новый список
              </span>
              <span className="mt-1 block max-w-[220px] text-[10.5px] leading-relaxed text-faint">
                Личный или совместный — с цветом и смайликом на выбор
              </span>
            </span>
          </button>
        )}
      </div>
    </section>
  );
}

export function ListsView({
  lists,
  movies,
  users,
  currentUser,
  statuses = [],
  onOpenList,
  onCreateList,
  onEditList,
  onDeleteList,
  onShareList,
  onAddItems,
  onCreateCollection,
  onOpenCollection,
  onCopyCollection,
  onEditCollection,
  onDeleteCollection,
  onOpenSheet,
  onOpenSheetShare,
}: {
  lists: ListDef[];
  movies: Movie[];
  users: User[];
  currentUser: User;
  statuses?: StatusDef[];
  onOpenList: (listId: string) => void;
  onCreateList: () => void;
  onEditList: (list: ListDef) => void;
  onDeleteList: (list: ListDef) => void;
  onShareList: (list: ListDef) => void;
  onAddItems: (list: ListDef) => void;
  onCreateCollection: () => void;
  onOpenCollection: (name: string, ownerId: string) => void;
  onCopyCollection?: (name: string, ownerId: string) => void;
  onEditCollection: (name: string, ownerId: string) => void;
  onDeleteCollection: (name: string, ownerId: string) => void;
  onOpenSheet: (sheet: WatchStatus) => void;
  onOpenSheetShare: () => void;
}) {
  const canCreate = currentUser.role !== "reader";
  const [query, setQuery] = useState("");
  const [ownOpen, setOwnOpen] = useState(true);
  const [friendsOpen, setFriendsOpen] = useState(true);
  const ownerStatuses = useMemo(
    () => statusesForOwner(statuses, statuses[0]?.ownerId ?? ""),
    [statuses],
  );
  const searchQuery = query.trim();
  const listMatches = (list: ListDef) =>
    !searchQuery ||
    matchesSmartQuery(
      `${list.title} ${list.description} ${list.emoji ?? ""}`,
      searchQuery,
    );
  const statusCounts = useMemo(
    () =>
      ownerStatuses.reduce(
        (acc, status) => {
          acc[status.id] = movies.filter(
            (movie) => movie.status === status.id,
          ).length;
          return acc;
        },
        {} as Record<WatchStatus, number>,
      ),
    [movies, ownerStatuses],
  );
  // Группировка коллекций — самая тяжёлая часть этого экрана. Считаем её
  // только при изменении тайтлов или поискового запроса, а не на каждый рендер.
  const collections = useMemo(() => {
    const q = query.trim();
    return groupCollectionsByOwner(movies).filter(
      (group) =>
        !q ||
        matchesSmartQuery(
          `${group.name} ${
            users.find((user) => user.id === group.ownerId)?.name ?? ""
          }`,
          q,
        ),
    );
  }, [movies, query, users]);
  const ownLists = lists
    .filter((list) => list.ownerId === currentUser.id)
    .filter(listMatches);
  const personalLists = ownLists.filter((list) => !list.shared);
  const jointLists = ownLists.filter((list) => list.shared);
  const friendLists = lists
    .filter((list) => list.ownerId !== currentUser.id)
    .filter(listMatches);
  const ownCollections = collections.filter(
    (group) => group.ownerId === currentUser.id,
  );
  const friendCollections = collections.filter(
    (group) => group.ownerId !== currentUser.id,
  );
  const nothingFound =
    Boolean(searchQuery) &&
    ownLists.length === 0 &&
    friendLists.length === 0 &&
    collections.length === 0;

  const collectionCard = (
    collection: (typeof collections)[number],
    mine: boolean,
  ) => {
    const owner =
      users.find((user) => user.id === collection.ownerId) ?? currentUser;
    return (
      <div
        key={`${collection.ownerId}:${collection.name}`}
        className="group flex items-center gap-2 rounded-xl border border-line bg-surface p-3 transition hover:border-accent/40 hover:bg-surface-2"
      >
        <button
          type="button"
          onClick={() => onOpenCollection(collection.name, collection.ownerId)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <div className="flex shrink-0 items-center">
            {collection.movies.slice(0, 2).map((movie, index) => (
              <Poster
                key={movie.id}
                movie={movie}
                variant="sm"
                className={cn(
                  "shadow-soft",
                  index === 1 && "-ml-4 mt-2 rotate-[3deg]",
                )}
              />
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-[12px] font-semibold text-ink group-hover:text-accent">
              <Layers3 className="h-3.5 w-3.5 shrink-0 text-accent" />
              {collection.name}
            </p>
            <p className="mt-0.5 text-[9.5px] text-faint">
              {collection.movies.length}{" "}
              {plural(
                collection.movies.length,
                "часть",
                "части",
                "частей",
              )}
              {!mine && ` · коллекция ${owner.name}`}
            </p>
          </div>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-faint transition group-hover:text-accent" />
        </button>
        {mine && canCreate && (
          <div className="flex shrink-0 flex-col gap-1 border-l border-line/70 pl-1.5">
            <IconButton
              label={`Переименовать и изменить «${collection.name}»`}
              size="sm"
              onClick={() =>
                onEditCollection(collection.name, collection.ownerId)
              }
            >
              <Pencil className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton
              label={`Удалить коллекцию «${collection.name}»`}
              size="sm"
              className="hover:bg-negative/10 hover:text-negative"
              onClick={() =>
                onDeleteCollection(collection.name, collection.ownerId)
              }
            >
              <Trash2 className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        )}
        {!mine && onCopyCollection && (
          <div className="shrink-0 border-l border-line/70 pl-1.5">
            <IconButton
              label={`Добавить коллекцию «${collection.name}» себе`}
              size="sm"
              className="hover:bg-accent-soft hover:text-accent"
              onClick={() =>
                onCopyCollection(collection.name, collection.ownerId)
              }
            >
              <Copy className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-accent/20 bg-accent-soft/40 p-4">
        <p className="font-display text-[12px] font-medium text-ink">
          Чем список отличается от коллекции
        </p>
        <ul className="mt-2 grid gap-1.5 text-[10.5px] leading-relaxed text-muted sm:grid-cols-2">
          <li>
            <strong className="text-ink">Список</strong> — это подборка тайтлов
            «под задачу»: «На выходные», «С девушкой». Тайтл может лежать сразу
            в нескольких списках, а список бывает личным или совместным.
          </li>
          <li>
            <strong className="text-ink">Коллекция</strong> — это объединение
            частей одной франшизы: «Гарри Поттер», «Три богатыря». У тайтла
            только одна коллекция, она задаётся в его карточке.
          </li>
        </ul>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Найти список или коллекцию — по названию или описанию"
          className="field pl-9 pr-9"
          aria-label="Поиск по спискам и коллекциям"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-faint transition hover:text-ink"
            aria-label="Очистить поиск"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {nothingFound && (
        <div className="rounded-xl border border-dashed border-line bg-surface/40 px-4 py-6 text-center">
          <p className="text-[11px] text-muted">
            По запросу «{searchQuery}» ничего не нашлось.
          </p>
          <p className="mt-1 text-[10px] text-faint">
            Поиск понимает опечатки и русские/английские буквы — попробуйте
            другое слово.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-[14px] font-medium text-ink">
            Списки
          </h2>
          <p className="mt-0.5 max-w-xl text-[10.5px] leading-relaxed text-faint">
            Свои личные и совместные списки — отдельно, списки друзей — только
            те, куда вас пригласили.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-faint">
          <span className="inline-flex items-center gap-1">
            <UsersRound className="h-3.5 w-3.5" />
            {ownLists.length} своих · {friendLists.length} от друзей
          </span>
        </div>
      </div>

      {(!searchQuery || personalLists.length > 0) && (
        <ListSection
          title="Мои личные списки"
          hint="видны только тем, кому вы открыли доступ"
          lists={personalLists}
          movies={movies}
          users={users}
          currentUser={currentUser}
          onCreate={canCreate ? onCreateList : undefined}
          onOpenList={onOpenList}
          onEditList={onEditList}
          onDeleteList={onDeleteList}
          onShareList={onShareList}
          onAddItems={onAddItems}
        />
      )}

      {jointLists.length > 0 && (
        <ListSection
          title="Совместные списки"
          hint="наполнять могут вы и приглашённые редакторы — каждый своими тайтлами"
          lists={jointLists}
          movies={movies}
          users={users}
          currentUser={currentUser}
          onOpenList={onOpenList}
          onEditList={onEditList}
          onDeleteList={onDeleteList}
          onShareList={onShareList}
          onAddItems={onAddItems}
        />
      )}

      {friendLists.length > 0 && (
        <ListSection
          title="Списки друзей"
          hint="вы в них участник — менять их может владелец"
          lists={friendLists}
          movies={movies}
          users={users}
          currentUser={currentUser}
          onOpenList={onOpenList}
          onEditList={onEditList}
          onDeleteList={onDeleteList}
          onShareList={onShareList}
          onAddItems={onAddItems}
        />
      )}

      {ownLists.length === 0 && !canCreate && (
        <div className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface/40 p-6 text-center">
          <LockKeyhole className="h-5 w-5 text-faint" />
          <p className="text-[11px] text-faint">
            Своих списков пока нет. Читатель не может создавать списки — это
            делает владелец листа.
          </p>
        </div>
      )}

      <section className="space-y-2.5">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-[13px] font-medium text-ink">
              Коллекции и франшизы
            </h2>
            <p className="mt-0.5 text-[10.5px] text-faint">
              Коллекции собираются из тайтлов вашего листа. Удаление коллекции
              оставляет сами тайтлы на полке.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="accent">
              {collections.length}{" "}
              {plural(collections.length, "коллекция", "коллекции", "коллекций")}
            </Badge>
            {canCreate && (
              <Button
                variant="outline"
                size="sm"
                onClick={onCreateCollection}
              >
                <Layers3 className="h-3.5 w-3.5" />
                Создать коллекцию
              </Button>
            )}
          </div>
        </div>

        {ownCollections.length > 0 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setOwnOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-left transition hover:text-ink"
            >
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Мои коллекции
                <span className="ml-1.5 normal-case tracking-normal text-faint">
                  {ownCollections.length}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 shrink-0 text-faint transition",
                  ownOpen && "rotate-180",
                )}
              />
            </button>
            {ownOpen && (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {ownCollections.map((collection) =>
                  collectionCard(collection, true),
                )}
              </div>
            )}
          </div>
        )}

        {ownCollections.length === 0 && canCreate && !searchQuery && (
          <button
            type="button"
            onClick={onCreateCollection}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface/40 px-4 py-6 text-[11px] text-faint transition hover:border-accent/50 hover:text-accent"
          >
            <Plus className="h-4 w-4" />
            Собрать первую коллекцию из своих тайтлов
          </button>
        )}

        {friendCollections.length > 0 && (
          <div className="space-y-2 pt-2">
            <button
              type="button"
              onClick={() => setFriendsOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-left transition hover:text-ink"
            >
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Коллекции друзей
                <span className="ml-1.5 normal-case tracking-normal text-faint">
                  {friendCollections.length}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 shrink-0 text-faint transition",
                  friendsOpen && "rotate-180",
                )}
              />
            </button>
            {friendsOpen && (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {friendCollections.map((collection) =>
                  collectionCard(collection, false),
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <div>
        <div className="mb-2 flex items-end justify-between">
          <div>
            <h2 className="font-display text-[13px] font-medium text-ink">
              Подборки по статусам
            </h2>
            <p className="mt-0.5 text-[10.5px] text-faint">
              Автоматические листы внутри выбранного листа
            </p>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {ownerStatuses.map((status) => (
            <button
              key={status.id}
              type="button"
              onClick={() => onOpenSheet(status.id)}
              className="group flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-3 text-left transition hover:border-line-strong hover:bg-surface-2"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: status.color }}
                />
                <span className="truncate text-[11px] font-medium text-muted group-hover:text-ink">
                  {status.label}
                </span>
              </span>
              <span className="font-display text-[16px] font-medium tabular-nums text-ink">
                {statusCounts[status.id]}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-accent/20 bg-accent-soft/40 p-4 sm:flex-row sm:items-center">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-surface text-accent">
          <UsersRound className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[12px] font-medium text-ink">
            Тайтлы общие, списки — по приглашению
          </p>
          <p className="mt-1 max-w-2xl text-[10.5px] leading-relaxed text-muted">
            Все участники видят тайтлы друг друга. А вот список открывается
            только тем, кого владелец списка добавил в «Доступ к списку».
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden -space-x-1.5 sm:flex">
            {users.map((user) => (
              <Avatar key={user.id} user={user} size={22} ring />
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenSheetShare}>
            <Share2 className="h-3.5 w-3.5" />
            Люди и приглашения
          </Button>
        </div>
      </div>

      <p className="flex items-center gap-1.5 text-[9.5px] text-faint">
        <Check className="h-3 w-3" />
        Список можно открыть в таблице, отфильтровать и экспортировать вместе со
        всей доступной полкой.
        <IconButton
          label="Подсказка"
          size="sm"
          className="ml-auto sm:hidden"
          onClick={onOpenSheetShare}
        >
          <Share2 className="h-3.5 w-3.5" />
        </IconButton>
      </p>
    </div>
  );
}
