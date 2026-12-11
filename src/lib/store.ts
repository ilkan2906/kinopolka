"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CURRENT_USER_ID,
  DEFAULT_COLUMN_ORDER,
  DEFAULT_SETTINGS,
  LIST_COLORS,
  USERS,
} from "./constants";
import { createInitialState } from "./demo-data";
import { allEpisodesPatch, normalizeColumnOrder } from "./utils";
import {
  canAddToListItems,
  canEditMovie,
  canManageList,
  canManageSheetAccess,
  updateGrant,
} from "./permissions";
import type {
  ColumnSettings,
  DemoState,
  HistoryEntry,
  ListDef,
  Movie,
  MovieDraft,
  Recommendation,
  RecommendationStatus,
  SheetGrant,
  Settings,
  StatusDef,
  TableColumnKey,
  TagDef,
  TypeDef,
  UserRole,
} from "./types";
import { uid } from "./utils";
import { normalizeTagName, tagKey } from "./tags";
import {
  STATUS_COLOR_CHOICES,
  defaultStatusesFor,
  statusesForOwner,
} from "./statuses";

const STATE_KEY = "kinopolka.demo.v3";
const SETTINGS_KEY = "kinopolka.settings.v1";
const USER_KEY = "kinopolka.demo.user.v3";

function cloneValue(value: unknown) {
  if (Array.isArray(value)) return [...value];
  return value;
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const raw =
    parts.length > 1
      ? `${parts[0].charAt(0)}${parts[1].charAt(0)}`
      : name.trim().slice(0, 2);
  return raw.toUpperCase() || "?";
}

function sameValue(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Локальная дата в формате YYYY-MM-DD. Журнал хранит ISO-время в UTC, а
// диапазон в интерфейсе выбирают по своим локальным дням.
function localDayKey(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const NOTES_KEY = "kinopolka.notes.v1";

function noteStorageKey(userId: string) {
  return `${NOTES_KEY}:${userId}`;
}

// Если у владельца ещё нет сохранённого набора, при первой правке
// материализуем стартовые статусы в состоянии — иначе свои статусы
// «вытеснили» бы встроенные.
function seedOwnerStatuses(
  existing: StatusDef[] | undefined,
  ownerId: string,
): StatusDef[] {
  const all = existing ?? [];
  if (all.some((status) => status.ownerId === ownerId)) return all;
  return [...all, ...defaultStatusesFor(ownerId)];
}

function replaceOwnerStatuses(
  existing: StatusDef[] | undefined,
  ownerId: string,
  next: StatusDef[],
): StatusDef[] {
  return [
    ...(existing ?? []).filter((status) => status.ownerId !== ownerId),
    ...next,
  ];
}

function normalizeStatuses(value: unknown): StatusDef[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const cleaned = value
    .filter(
      (item): item is StatusDef =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.ownerId === "string" &&
        typeof item.label === "string",
    )
    .map((item, index) => ({
      id: item.id,
      ownerId: item.ownerId,
      label: item.label,
      color:
        typeof item.color === "string" && item.color
          ? item.color
          : STATUS_COLOR_CHOICES[index % STATUS_COLOR_CHOICES.length],
      order: typeof item.order === "number" ? item.order : index,
      builtIn: Boolean(item.builtIn),
    }));
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeRecommendations(value: unknown): Recommendation[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const statuses: RecommendationStatus[] = ["new", "kept", "declined", "added"];
  const cleaned = value
    .filter(
      (item): item is Recommendation =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.fromUserId === "string" &&
        typeof item.toUserId === "string" &&
        typeof item.title === "string",
    )
    .map((item) => ({
      ...item,
      originalTitle: item.originalTitle ?? "",
      type: item.type ?? "movie",
      year: item.year ?? 0,
      genres: Array.isArray(item.genres) ? item.genres : [],
      country: item.country ?? "",
      overview: item.overview ?? "",
      posterUrl: item.posterUrl ?? "",
      durationMin: item.durationMin ?? null,
      tmdbId: item.tmdbId ?? null,
      tmdbKind: item.tmdbKind ?? null,
      movieId: item.movieId ?? null,
      comment: item.comment ?? "",
      status: statuses.includes(item.status) ? item.status : "new",
      createdAt: item.createdAt ?? new Date().toISOString(),
      respondedAt: item.respondedAt ?? null,
    }));
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeState(value: unknown): DemoState | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<DemoState>;
  if (
    !Array.isArray(candidate.movies) ||
    !Array.isArray(candidate.lists) ||
    !Array.isArray(candidate.history)
  ) {
    return null;
  }
  return {
    movies: candidate.movies.map((movie) => ({
      ...movie,
      type: movie.type === "other" ? "movie" : movie.type,
      tmdbId:
        typeof movie.tmdbId === "number" && Number.isFinite(movie.tmdbId)
          ? movie.tmdbId
          : null,
      genres: Array.isArray(movie.genres) ? movie.genres : [],
      tags: Array.isArray(movie.tags) ? movie.tags : [],
      companies: Array.isArray(movie.companies) ? movie.companies : [],
      directors: Array.isArray(movie.directors) ? movie.directors : [],
      actors: Array.isArray(movie.actors) ? movie.actors : [],
      cast: Array.isArray(movie.cast) ? movie.cast : [],
      ageRating: typeof movie.ageRating === "string" ? movie.ageRating : "",
      recommended: Boolean(movie.recommended),
      listIds: Array.isArray(movie.listIds) ? movie.listIds : [],
      seasonsTotal: movie.seasonsTotal ?? null,
      seasonCurrent: movie.seasonCurrent ?? 1,
      episodesTotal: movie.episodesTotal ?? null,
      episodeCurrent: movie.episodeCurrent ?? 0,
      collection: movie.collection ?? "",
    })) as Movie[],
    lists: candidate.lists.map((list) => ({
      ...list,
      emoji: list.emoji ?? "",
      shared: Boolean(list.shared),
      sharedWith: Array.isArray(list.sharedWith) ? list.sharedWith : [],
      editors: Array.isArray(list.editors) ? list.editors : [],
      ownerId: list.ownerId ?? CURRENT_USER_ID,
    })),
    history: candidate.history as HistoryEntry[],
    customTypes: Array.isArray(candidate.customTypes)
      ? candidate.customTypes.filter(
          (type): type is TypeDef =>
            Boolean(type) &&
            typeof type.id === "string" &&
            typeof type.label === "string",
        )
      : [],
    access:
      candidate.access && typeof candidate.access === "object"
        ? candidate.access
        : {},
    tags: Array.isArray(candidate.tags)
      ? candidate.tags.filter(
          (tag): tag is TagDef =>
            Boolean(tag) &&
            typeof tag.id === "string" &&
            typeof tag.name === "string",
        )
      : [],
    statuses: normalizeStatuses(candidate.statuses),
    recommendations: normalizeRecommendations(candidate.recommendations),
  };
}

export function useDemoStore() {
  const [state, setState] = useState<DemoState>(() => createInitialState());
  const [currentUserId, setCurrentUserId] = useState(CURRENT_USER_ID);
  const [hydrated, setHydrated] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = normalizeState(JSON.parse(raw));
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate demo state from localStorage after mount
        if (parsed) setState(parsed);
      }
      const savedUser = window.localStorage.getItem(USER_KEY);
      if (savedUser && USERS.some((user) => user.id === savedUser)) {
        setCurrentUserId(savedUser);
      }
    } catch {
      // Demo state is optional; corrupt storage should not break the app.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // Ignore private-mode quota errors.
    }
  }, [state, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(USER_KEY, currentUserId);
    } catch {
      // Ignore quota errors.
    }
  }, [currentUserId, hydrated]);

  const currentUser =
    USERS.find((user) => user.id === currentUserId) ?? USERS[0];

  const switchUser = useCallback((userId: string) => {
    if (!USERS.some((user) => user.id === userId)) return;
    setCurrentUserId(userId);
  }, []);

  // В демо список пользователей хранится в модуле (USERS), поэтому после
  // смены роли обновляем его и вручную перерисовываем интерфейс.
  const [, setUsersVersion] = useState(0);
  const setUserRole = useCallback(
    (userId: string, role: Exclude<UserRole, "owner">) => {
      const target = USERS.find((user) => user.id === userId);
      if (!target || target.role === "owner") return false;
      USERS.splice(
        0,
        USERS.length,
        ...USERS.map((user) =>
          user.id === userId ? { ...user, role } : user,
        ),
      );
      setUsersVersion((version) => version + 1);
      return true;
    },
    [],
  );

  const renameUser = useCallback(
    (userId: string, name: string) => {
      const clean = name.trim().slice(0, 40);
      if (!clean) return false;
      const target = USERS.find((user) => user.id === userId);
      if (!target) return false;
      USERS.splice(
        0,
        USERS.length,
        ...USERS.map((user) =>
          user.id === userId
            ? { ...user, name: clean, initials: initialsFromName(clean) }
            : user,
        ),
      );
      setUsersVersion((version) => version + 1);
      return true;
    },
    [],
  );

  const deleteUser = useCallback(
    (userId: string) => {
      const target = USERS.find((user) => user.id === userId);
      if (!target || target.role === "owner" || userId === currentUser.id) {
        return false;
      }
      USERS.splice(
        0,
        USERS.length,
        ...USERS.filter((user) => user.id !== userId),
      );
      setUsersVersion((version) => version + 1);
      setState((prev) => {
        const removedMovieIds = new Set(
          prev.movies
            .filter((movie) => movie.createdBy === userId)
            .map((movie) => movie.id),
        );
        const access = Object.fromEntries(
          Object.entries(prev.access)
            .filter(([ownerId]) => ownerId !== userId)
            .map(([ownerId, grants]) => {
              const next = { ...grants };
              delete next[userId];
              return [ownerId, next];
            }),
        );
        return {
          ...prev,
          movies: prev.movies.filter((movie) => movie.createdBy !== userId),
          lists: prev.lists
            .filter((list) => list.ownerId !== userId)
            .map((list) => ({
              ...list,
              sharedWith: list.sharedWith.filter((id) => id !== userId),
              editors: list.editors.filter((id) => id !== userId),
            })),
          history: prev.history.filter(
            (entry) => !removedMovieIds.has(entry.movieId),
          ),
          access,
          statuses: (prev.statuses ?? []).filter(
            (status) => status.ownerId !== userId,
          ),
          recommendations: (prev.recommendations ?? []).filter(
            (item) =>
              item.fromUserId !== userId && item.toUserId !== userId,
          ),
        };
      });
      return true;
    },
    [currentUser.id],
  );

  const addMovie = useCallback(
    (draft: MovieDraft, sheetOwnerId = currentUser.id) => {
      void sheetOwnerId;
      // Тайтл всегда попадает только в лист того, кто его добавляет: чужие
      // листы не пополняются даже главным владельцем полки.
      const ownerId = currentUser.id;
      const id = uid("m");
      const now = new Date().toISOString();
      const movie: Movie = {
        ...draft,
        tags: Array.isArray(draft.tags) ? draft.tags : [],
        tmdbId: draft.tmdbId ?? null,
        id,
        createdBy: ownerId,
        createdAt: now,
        updatedAt: now,
        updatedBy: currentUser.id,
      };
      const entry: HistoryEntry = {
        id: uid("h"),
        movieId: id,
        field: "created",
        oldValue: null,
        newValue: draft.title,
        userId: currentUser.id,
        at: now,
      };
      setState((prev) => {
        if (currentUser.role === "reader") return prev;
        return {
          ...prev,
          movies: [movie, ...prev.movies],
          history: [...prev.history, entry],
        };
      });
      return id;
    },
    [currentUser],
  );

  const updateMovie = useCallback(
    (id: string, patch: Partial<Movie>, options?: { history?: boolean }) => {
      setState((prev) => {
        const movie = prev.movies.find((item) => item.id === id);
        if (!movie) return prev;
        if (!canEditMovie(prev, currentUser, movie)) return prev;

        const now = new Date().toISOString();
        const entries: HistoryEntry[] = [];
        const ignored = new Set([
          "id",
          "createdAt",
          "createdBy",
          "updatedAt",
          "updatedBy",
        ]);

        if (options?.history !== false) {
          for (const [field, nextValue] of Object.entries(patch)) {
            if (ignored.has(field)) continue;
            const oldValue = (movie as unknown as Record<string, unknown>)[field];
            if (sameValue(oldValue, nextValue)) continue;
            entries.push({
              id: uid("h"),
              movieId: id,
              field,
              oldValue: cloneValue(oldValue),
              newValue: cloneValue(nextValue),
              userId: currentUser.id,
              at: now,
            });
          }
        }

        if (entries.length === 0 && Object.keys(patch).length === 0) {
          return prev;
        }

        const updated: Movie = {
          ...movie,
          ...patch,
          updatedAt: now,
          updatedBy: currentUser.id,
        };

        return {
          ...prev,
          movies: prev.movies.map((item) => (item.id === id ? updated : item)),
          history: [...prev.history, ...entries],
        };
      });
    },
    [currentUser],
  );

  const deleteMovie = useCallback(
    (id: string) => {
      setState((prev) => {
        const movie = prev.movies.find((item) => item.id === id);
        if (!movie || !canEditMovie(prev, currentUser, movie)) return prev;
        return {
          ...prev,
          movies: prev.movies.filter((item) => item.id !== id),
          history: prev.history.filter((entry) => entry.movieId !== id),
        };
      });
    },
    [currentUser],
  );

  const bulkUpdateMovies = useCallback(
    (ids: string[], patch: Partial<Movie>) => {
      const wanted = new Set(ids);
      const targets = state.movies.filter(
        (movie) => wanted.has(movie.id) && canEditMovie(state, currentUser, movie),
      );
      const watched =
        patch.status === "watched" ||
        patch.status === "watched_continue" ||
        patch.status === "rewatch";
      for (const movie of targets) {
        const series =
          movie.episodesTotal !== null || movie.seasonsTotal !== null;
        updateMovie(
          movie.id,
          watched && series
            ? { ...patch, ...allEpisodesPatch(movie) }
            : patch,
        );
      }
      return targets.length;
    },
    [state, currentUser, updateMovie],
  );

  const bulkDeleteMovies = useCallback(
    (ids: string[]) => {
      const wanted = new Set(ids);
      const targets = state.movies.filter(
        (movie) => wanted.has(movie.id) && canEditMovie(state, currentUser, movie),
      );
      for (const movie of targets) deleteMovie(movie.id);
      return targets.length;
    },
    [state, currentUser, deleteMovie],
  );

  // Создание тега в демо-режиме: реестр живёт в localStorage и виден всем
  // пользователям демо. Повторяющиеся названия не плодим.
  const createTag = useCallback(
    (
      rawName: string,
      source: "tmdb" | "user" = "user",
      tmdbId?: number | null,
    ): TagDef | null => {
      const name = normalizeTagName(rawName);
      if (!name) return null;
      const existing = (state.tags ?? []).find(
        (tag) => tagKey(tag.name) === tagKey(name),
      );
      if (existing) return existing;
      const tag: TagDef = {
        id: `tag:${uid("t")}`,
        name,
        source,
        tmdbId: tmdbId ?? null,
        createdBy: currentUser.id,
      };
      setState((prev) => {
        if (
          (prev.tags ?? []).some(
            (item) => tagKey(item.name) === tagKey(name),
          )
        ) {
          return prev;
        }
        return { ...prev, tags: [...(prev.tags ?? []), tag] };
      });
      return tag;
    },
    [currentUser.id, state.tags],
  );

  const addCustomType = useCallback(
    (label: string, episodic: boolean) => {
      const clean = label.trim();
      if (!clean || currentUser.role === "reader") return null;
      const existing = state.customTypes.find(
        (type) =>
          type.createdBy === currentUser.id &&
          type.label.toLowerCase() === clean.toLowerCase(),
      );
      if (existing) return existing.id;
      const id = `custom:${uid("type")}`;
      setState((prev) => {
        if (currentUser.role === "reader") return prev;
        return {
          ...prev,
          customTypes: [
            ...prev.customTypes,
            {
              id,
              label: clean,
              episodic,
              custom: true,
              createdBy: currentUser.id,
            },
          ],
        };
      });
      return id;
    },
    [currentUser, state.customTypes],
  );

  const deleteCustomType = useCallback(
    (id: string) => {
      if (currentUser.role === "reader") return false;
      if (!id.startsWith("custom:")) return false;
      setState((prev) => {
        if (currentUser.role === "reader") return prev;
        const type = prev.customTypes.find((item) => item.id === id);
        if (!type || type.createdBy !== currentUser.id) return prev;
        return {
          ...prev,
          customTypes: prev.customTypes.filter((type) => type.id !== id),
          movies: prev.movies.map((movie) =>
            movie.type === id ? { ...movie, type: "movie" } : movie,
          ),
        };
      });
      return true;
    },
    [currentUser],
  );

  // Свои статусы: менять можно только набор текущего пользователя. Чужие
  // наборы остаются нетронутыми даже у главного владельца полки.
  const addStatus = useCallback(
    (label: string, color: string): StatusDef | null => {
      const clean = label.trim().slice(0, 40);
      if (!clean) return null;
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const status: StatusDef = {
        id: `status:${uid("s")}`,
        ownerId: currentUser.id,
        label: clean,
        color: color || STATUS_COLOR_CHOICES[effective.length % STATUS_COLOR_CHOICES.length],
        order: effective.length,
        builtIn: false,
      };
      setState((prev) => {
        const seeded = seedOwnerStatuses(prev.statuses, currentUser.id);
        return { ...prev, statuses: [...seeded, status] };
      });
      return status;
    },
    [currentUser.id, state.statuses],
  );

  const updateStatus = useCallback(
    (id: string, patch: { label?: string; color?: string }) => {
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const target = effective.find((status) => status.id === id);
      if (!target || target.ownerId !== currentUser.id) return false;
      const label =
        patch.label === undefined ? target.label : patch.label.trim().slice(0, 40);
      if (!label) return false;
      setState((prev) => {
        const seeded = seedOwnerStatuses(prev.statuses, currentUser.id);
        return {
          ...prev,
          statuses: seeded.map((status) =>
            status.id === id && status.ownerId === currentUser.id
              ? {
                  ...status,
                  label,
                  color: patch.color ?? status.color,
                }
              : status,
          ),
        };
      });
      return true;
    },
    [currentUser.id, state.statuses],
  );

  const deleteStatus = useCallback(
    (id: string) => {
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const target = effective.find((status) => status.id === id);
      if (!target || target.ownerId !== currentUser.id) return false;
      // Последний статус удалять нельзя: тайтлу нужен хотя бы один.
      if (effective.length <= 1) return false;
      const remaining = effective
        .filter((status) => status.id !== id)
        .map((status, order) => ({ ...status, order }));
      const fallback = remaining[0].id;
      setState((prev) => {
        const seeded = seedOwnerStatuses(prev.statuses, currentUser.id);
        return {
          ...prev,
          statuses: replaceOwnerStatuses(seeded, currentUser.id, remaining),
          movies: prev.movies.map((movie) =>
            movie.createdBy === currentUser.id && movie.status === id
              ? { ...movie, status: fallback }
              : movie,
          ),
        };
      });
      return true;
    },
    [currentUser.id, state.statuses],
  );

  const moveStatus = useCallback(
    (id: string, direction: "up" | "down") => {
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const index = effective.findIndex((status) => status.id === id);
      if (index < 0) return false;
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= effective.length) return false;
      const next = [...effective];
      [next[index], next[target]] = [next[target], next[index]];
      const reordered = next.map((status, order) => ({ ...status, order }));
      setState((prev) => {
        const seeded = seedOwnerStatuses(prev.statuses, currentUser.id);
        return {
          ...prev,
          statuses: replaceOwnerStatuses(seeded, currentUser.id, reordered),
        };
      });
      return true;
    },
    [currentUser.id, state.statuses],
  );

  // Совет другу. Получателю уходит снимок тайтла: совет не исчезнет, если
  // отправитель удалит тайтл из своей полки.
  const sendRecommendation = useCallback(
    (movie: Movie, toUserIds: string[], comment: string) => {
      const recipients = [...new Set(toUserIds)].filter(
        (userId) => userId !== currentUser.id,
      );
      if (recipients.length === 0) return 0;
      const now = new Date().toISOString();
      const clean = comment.trim().slice(0, 2000);
      setState((prev) => {
        const existing = prev.recommendations ?? [];
        const fresh: Recommendation[] = [];
        for (const toUserId of recipients) {
          const duplicate = existing.some(
            (item) =>
              item.status === "new" &&
              item.fromUserId === currentUser.id &&
              item.toUserId === toUserId &&
              item.movieId === movie.id,
          );
          if (duplicate) continue;
          fresh.push({
            id: uid("rec"),
            fromUserId: currentUser.id,
            toUserId,
            movieId: movie.id,
            title: movie.title,
            originalTitle: movie.originalTitle,
            type: movie.type,
            year: movie.year,
            genres: [...movie.genres],
            country: movie.country,
            overview: movie.description,
            posterUrl: movie.posterUrl,
            durationMin: movie.durationMin,
            tmdbId: movie.tmdbId,
            tmdbKind: movie.tmdbKind ?? null,
            comment: clean,
            status: "new",
            createdAt: now,
            respondedAt: null,
          });
        }
        if (fresh.length === 0) return prev;
        return { ...prev, recommendations: [...existing, ...fresh] };
      });
      return recipients.length;
    },
    [currentUser.id],
  );

  const respondRecommendation = useCallback(
    (id: string, status: Exclude<RecommendationStatus, "new">) => {
      setState((prev) => ({
        ...prev,
        recommendations: (prev.recommendations ?? []).map((item) =>
          item.id === id && item.toUserId === currentUser.id
            ? { ...item, status, respondedAt: new Date().toISOString() }
            : item,
        ),
      }));
    },
    [currentUser.id],
  );

  const deleteRecommendation = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        recommendations: (prev.recommendations ?? []).filter(
          (item) =>
            item.id !== id ||
            (item.fromUserId !== currentUser.id &&
              item.toUserId !== currentUser.id),
        ),
      }));
    },
    [currentUser.id],
  );

  const addList = useCallback(
    (input: {
      title: string;
      description: string;
      color?: string;
      emoji?: string;
      shared?: boolean;
      editors?: string[];
    }) => {
      if (currentUser.role === "reader") return null;
      const id = uid("list");
      const editors = (input.editors ?? []).filter(
        (userId) => userId !== currentUser.id,
      );
      setState((prev) => {
        if (currentUser.role === "reader") return prev;
        return {
          ...prev,
          lists: [
            ...prev.lists,
            {
              id,
              title: input.title,
              description: input.description,
              color:
                input.color ??
                LIST_COLORS[prev.lists.length % LIST_COLORS.length],
              emoji: input.emoji ?? "",
              ownerId: currentUser.id,
              shared: Boolean(input.shared),
              sharedWith: editors,
              editors,
              createdAt: new Date().toISOString(),
            },
          ],
        };
      });
      return id;
    },
    [currentUser],
  );

  const updateList = useCallback(
    (id: string, patch: Partial<Pick<ListDef, "title" | "description" | "color" | "emoji" | "shared" | "editors">>) => {
      setState((prev) => {
        const list = prev.lists.find((item) => item.id === id);
        if (!list || !canManageList(currentUser, list)) return prev;
        const editors =
          patch.editors === undefined
            ? list.editors
            : patch.editors.filter((userId) => userId !== list.ownerId);
        const shared = patch.shared ?? list.shared;
        const sharedWith = shared
          ? [...new Set([...list.sharedWith, ...editors])]
          : list.sharedWith;
        return {
          ...prev,
          lists: prev.lists.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...patch,
                  shared,
                  editors: shared ? editors : [],
                  sharedWith,
                }
              : item,
          ),
        };
      });
    },
    [currentUser],
  );

  const deleteList = useCallback(
    (id: string) => {
      setState((prev) => {
        const list = prev.lists.find((item) => item.id === id);
        if (!list || !canManageList(currentUser, list)) return prev;
        return {
          ...prev,
          lists: prev.lists.filter((item) => item.id !== id),
          movies: prev.movies.map((movie) => ({
            ...movie,
            listIds: movie.listIds.filter((listId) => listId !== id),
          })),
        };
      });
    },
    [currentUser],
  );

  const toggleMovieInList = useCallback(
    (movieId: string, listId: string) => {
      setState((prev) => {
        const movie = prev.movies.find((item) => item.id === movieId);
        const list = prev.lists.find((item) => item.id === listId);
        if (!movie || !list) return prev;
        if (!canEditMovie(prev, currentUser, movie)) return prev;
        if (!canAddToListItems(currentUser, list)) return prev;
        const hasList = movie.listIds.includes(listId);
        const nextListIds = hasList
          ? movie.listIds.filter((id) => id !== listId)
          : [...movie.listIds, listId];
        // Тайтл, добавленный участником в чужой совместный список, живёт
        // только в этом списке. У владельца списка такого ограничения нет.
        const listOnly = nextListIds.some((id) => {
          const item = prev.lists.find((candidate) => candidate.id === id);
          return Boolean(
            item && item.shared && item.ownerId !== currentUser.id,
          );
        });
        const now = new Date().toISOString();
        return {
          ...prev,
          movies: prev.movies.map((item) =>
            item.id === movieId
              ? {
                  ...item,
                  listIds: nextListIds,
                  listOnly,
                  updatedAt: now,
                  updatedBy: currentUser.id,
                }
              : item,
          ),
          history: [
            ...prev.history,
            {
              id: uid("h"),
              movieId,
              field: "listIds",
              oldValue: [...movie.listIds],
              newValue: nextListIds,
              userId: currentUser.id,
              at: now,
            },
          ],
        };
      });
    },
    [currentUser],
  );

  const bulkAddToList = useCallback(
    (ids: string[], listId: string) => {
      const list = state.lists.find((item) => item.id === listId);
      if (!list || !canAddToListItems(currentUser, list)) return 0;
      const wanted = new Set(ids);
      const targets = state.movies.filter(
        (movie) =>
          wanted.has(movie.id) &&
          !movie.listIds.includes(listId) &&
          canEditMovie(state, currentUser, movie),
      );
      for (const movie of targets) toggleMovieInList(movie.id, listId);
      return targets.length;
    },
    [state, currentUser, toggleMovieInList],
  );

  const toggleListMember = useCallback(
    (listId: string, userId: string) => {
      setState((prev) => {
        const list = prev.lists.find((item) => item.id === listId);
        if (!list) return prev;
        if (!canManageList(currentUser, list)) return prev;
        if (userId === list.ownerId) return prev;
        const sharedWith = list.sharedWith.includes(userId)
          ? list.sharedWith.filter((id) => id !== userId)
          : [...list.sharedWith, userId];
        return {
          ...prev,
          lists: prev.lists.map((item) =>
            item.id === listId
              ? {
                  ...item,
                  sharedWith,
                  editors: sharedWith.includes(userId)
                    ? item.editors
                    : item.editors.filter((id) => id !== userId),
                }
              : item,
          ),
        };
      });
    },
    [currentUser],
  );

  // Разрешить участнику совместного списка добавлять свои тайтлы.
  const setListEditor = useCallback(
    (listId: string, userId: string, canEdit: boolean) => {
      setState((prev) => {
        const list = prev.lists.find((item) => item.id === listId);
        if (!list || !canManageList(currentUser, list)) return prev;
        if (userId === list.ownerId) return prev;
        const editors = canEdit
          ? [...new Set([...list.editors, userId])]
          : list.editors.filter((id) => id !== userId);
        const sharedWith =
          canEdit && !list.sharedWith.includes(userId)
            ? [...list.sharedWith, userId]
            : list.sharedWith;
        return {
          ...prev,
          lists: prev.lists.map((item) =>
            item.id === listId
              ? { ...item, shared: true, editors, sharedWith }
              : item,
          ),
        };
      });
    },
    [currentUser],
  );

  const setGrant = useCallback(
    (sheetOwnerId: string, viewerId: string, patch: Partial<SheetGrant>) => {
      setState((prev) => {
        if (!canManageSheetAccess(prev, currentUser, sheetOwnerId)) return prev;
        if (viewerId === sheetOwnerId || viewerId === currentUser.id) return prev;
        return updateGrant(prev, sheetOwnerId, viewerId, patch);
      });
    },
    [currentUser],
  );

  const blacklistTmdb = useCallback(
    (input: { tmdbId: number; kind: "movie" | "tv"; title: string }) => {
      setState((prev) => {
        const current = prev.blacklist ?? [];
        const exists = current.some(
          (entry) =>
            entry.ownerId === currentUser.id &&
            entry.tmdbId === input.tmdbId &&
            entry.kind === input.kind,
        );
        if (exists) return prev;
        return {
          ...prev,
          blacklist: [
            ...current,
            {
              id: uid("bl"),
              ownerId: currentUser.id,
              tmdbId: input.tmdbId,
              kind: input.kind,
              title: input.title,
              createdAt: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [currentUser.id],
  );

  const unblacklistTmdb = useCallback(
    (tmdbId: number, kind: "movie" | "tv") => {
      setState((prev) => ({
        ...prev,
        blacklist: (prev.blacklist ?? []).filter(
          (entry) =>
            !(
              entry.ownerId === currentUser.id &&
              entry.tmdbId === tmdbId &&
              entry.kind === kind
            ),
        ),
      }));
    },
    [currentUser.id],
  );

  const shareList = useCallback(
    async (listId: string) => {
      const list = state.lists.find((item) => item.id === listId);
      if (!list || !canManageList(currentUser, list)) return null;
      if (list.shareToken) return list.shareToken;
      const token =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID().replace(/-/g, "")
          : uid("share").replace(/[^a-z0-9]/gi, "");
      setState((prev) => ({
        ...prev,
        lists: prev.lists.map((item) =>
          item.id === listId
            ? { ...item, shareToken: token, shared: true }
            : item,
        ),
      }));
      return token;
    },
    [currentUser, state.lists],
  );

  const joinListByToken = useCallback(
    async (token: string) => {
      const list = state.lists.find((item) => item.shareToken === token);
      if (!list) {
        return {
          listId: null,
          error: "Ссылка не найдена или устарела",
        };
      }
      if (list.ownerId !== currentUser.id) {
        setState((prev) => ({
          ...prev,
          lists: prev.lists.map((item) =>
            item.id === list.id
              ? {
                  ...item,
                  shared: true,
                  sharedWith: [
                    ...new Set([...item.sharedWith, currentUser.id]),
                  ],
                  editors: [...new Set([...item.editors, currentUser.id])],
                }
              : item,
          ),
        }));
      }
      return { listId: list.id, error: null };
    },
    [currentUser.id, state.lists],
  );

  const revertHistory = useCallback(
    (entryId: string) => {
      setState((prev) => {
        const entry = prev.history.find((item) => item.id === entryId);
        if (!entry || entry.field === "created" || entry.oldValue === null) {
          return prev;
        }
        const movie = prev.movies.find((item) => item.id === entry.movieId);
        if (!movie || !canEditMovie(prev, currentUser, movie)) return prev;

        const now = new Date().toISOString();
        const patch = { [entry.field]: entry.oldValue } as Partial<Movie>;
        const updated: Movie = {
          ...movie,
          ...patch,
          updatedAt: now,
          updatedBy: currentUser.id,
        };
        return {
          ...prev,
          movies: prev.movies.map((item) =>
            item.id === entry.movieId ? updated : item,
          ),
          history: [
            ...prev.history,
            {
              id: uid("h"),
              movieId: entry.movieId,
              field: entry.field,
              oldValue: cloneValue(
                (movie as unknown as Record<string, unknown>)[entry.field],
              ),
              newValue: cloneValue(entry.oldValue),
              userId: currentUser.id,
              at: now,
            },
          ],
        };
      });
    },
    [currentUser],
  );

  // Очистка журнала за диапазон дат. Владелец полки видит историю всех
  // доступных листов, поэтому и чистить её может только он.
  const deleteHistoryRange = useCallback(
    (from: string, to: string) => {
      if (currentUser.role !== "owner") return 0;
      if (!from || !to || from > to) return 0;
      const ids = new Set(
        state.history
          .filter((entry) => {
            const day = localDayKey(entry.at);
            return day >= from && day <= to;
          })
          .map((entry) => entry.id),
      );
      if (ids.size === 0) return 0;
      setState((prev) => ({
        ...prev,
        history: prev.history.filter((entry) => !ids.has(entry.id)),
      }));
      return ids.size;
    },
    [currentUser.role, state.history],
  );

  const loadNote = useCallback(async (userId: string) => {
    if (typeof window === "undefined") return null;
    try {
      return (
        window.localStorage.getItem(noteStorageKey(userId)) ??
        window.localStorage.getItem(NOTES_KEY)
      );
    } catch {
      return null;
    }
  }, []);

  const saveNote = useCallback(async (userId: string, html: string) => {
    if (typeof window === "undefined") return false;
    try {
      window.localStorage.setItem(noteStorageKey(userId), html);
      return true;
    } catch {
      return false;
    }
  }, []);

  const importState = useCallback(
    (next: unknown) => {
      if (currentUser.role === "reader") return false;
      const imported = normalizeState(next);
      if (!imported) return false;
      if (currentUser.role === "owner") {
        setState(imported);
        return true;
      }
      setState((prev) => {
        const ownMovies = imported.movies.filter(
          (movie) => movie.createdBy === currentUser.id,
        );
        const ownMovieIds = new Set(ownMovies.map((movie) => movie.id));
        const ownLists = imported.lists.filter(
          (list) => list.ownerId === currentUser.id,
        );
        const customTypes = [...prev.customTypes];
        for (const type of imported.customTypes) {
          if (!customTypes.some((item) => item.id === type.id)) {
            customTypes.push(type);
          }
        }
        return {
          ...prev,
          movies: [
            ...prev.movies.filter(
              (movie) => movie.createdBy !== currentUser.id,
            ),
            ...ownMovies,
          ],
          lists: [
            ...prev.lists.filter((list) => list.ownerId !== currentUser.id),
            ...ownLists,
          ],
          history: [
            ...prev.history.filter(
              (entry) => !ownMovieIds.has(entry.movieId),
            ),
            ...imported.history.filter((entry) =>
              ownMovieIds.has(entry.movieId),
            ),
          ],
          customTypes,
          access: {
            ...prev.access,
            [currentUser.id]:
              imported.access[currentUser.id] ??
              prev.access[currentUser.id] ??
              {},
          },
          // Свой набор статусов при импорте заменяется, но чужие остаются.
          statuses: replaceOwnerStatuses(
            prev.statuses,
            currentUser.id,
            statusesForOwner(imported.statuses, currentUser.id),
          ),
        };
      });
      return true;
    },
    [currentUser],
  );

  const resetDemo = useCallback(() => {
    setState(createInitialState());
  }, []);

  return {
    state,
    hydrated,
    currentUser,
    currentUserId,
    users: USERS,
    mode: "demo" as const,
    switchUser,
    setUserRole,
    renameUser,
    deleteUser,
    addMovie,
    updateMovie,
    deleteMovie,
    bulkUpdateMovies,
    bulkDeleteMovies,
    bulkAddToList,
    createTag,
    addCustomType,
    deleteCustomType,
    addStatus,
    updateStatus,
    deleteStatus,
    moveStatus,
    sendRecommendation,
    respondRecommendation,
    deleteRecommendation,
    recommendations: state.recommendations ?? [],
    addList,
    updateList,
    deleteList,
    toggleMovieInList,
    toggleListMember,
    setListEditor,
    setGrant,
    revertHistory,
    deleteHistoryRange,
    loadNote,
    saveNote,
    importState,
    resetDemo,
    blacklist: state.blacklist ?? [],
    blacklistTmdb,
    unblacklistTmdb,
    shareList,
    joinListByToken,
    isOnline,
    pendingCount: 0,
    syncing: false,
    syncPending: () => {},
  };
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Settings>;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate settings from localStorage after mount
        setSettings({
          ...DEFAULT_SETTINGS,
          ...parsed,
          columns: {
            ...DEFAULT_SETTINGS.columns,
            ...(parsed.columns ?? {}),
          },
          columnOrder: normalizeColumnOrder(parsed.columnOrder),
        });
      }
    } catch {
      // Keep defaults.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.accent = settings.accent;
    root.dataset.density = settings.density;
    root.dataset.poster = settings.poster;
    root.dataset.posters = settings.showPosters ? "on" : "off";
  }, [settings]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore quota errors.
    }
  }, [settings, hydrated]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      columns: patch.columns
        ? { ...prev.columns, ...patch.columns }
        : prev.columns,
    }));
  }, []);

  const toggleColumn = useCallback((key: keyof ColumnSettings) => {
    setSettings((prev) => ({
      ...prev,
      columns: {
        ...prev.columns,
        [key]: !prev.columns[key],
      },
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  // Ширина столбца, вытянутая мышью, живёт в localStorage этого браузера.
  const setColumnWidth = useCallback((key: TableColumnKey, width: number) => {
    setSettings((prev) => ({
      ...prev,
      columnWidths: {
        ...(prev.columnWidths ?? {}),
        [key]: Math.max(40, Math.round(width)),
      },
    }));
  }, []);

  const resetColumnWidths = useCallback(() => {
    setSettings((prev) => ({ ...prev, columnWidths: {} }));
  }, []);

  // Переставить столбец на одну позицию влево/вправо. Полный порядок хранится
  // в настройках, поэтому новые ключи из будущих версий не теряются.
  const moveColumn = useCallback(
    (key: TableColumnKey, direction: "up" | "down") => {
      setSettings((prev) => {
        const order = normalizeColumnOrder(prev.columnOrder);
        const index = order.indexOf(key);
        const target = direction === "up" ? index - 1 : index + 1;
        if (index < 0 || target < 0 || target >= order.length) return prev;
        const next = [...order];
        [next[index], next[target]] = [next[target], next[index]];
        return { ...prev, columnOrder: next };
      });
    },
    [],
  );

  const resetColumnOrder = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      columnOrder: [...DEFAULT_COLUMN_ORDER],
    }));
  }, []);

  return {
    settings,
    hydrated,
    updateSettings,
    toggleColumn,
    setColumnWidth,
    resetColumnWidths,
    moveColumn,
    resetColumnOrder,
    resetSettings,
  };
}
