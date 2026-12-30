"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Clapperboard,
  Layers3,
  Loader2,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
} from "lucide-react";
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  DEFAULT_TYPES,
} from "@/lib/constants";
import { filterMovies, sortMovies } from "@/lib/filtering";
import {
  canAddToListItems,
  canEditMovie,
  canEditSheet,
  canManageList,
  canSeeSheetIndex,
  canViewList,
  canViewMovie,
  canViewSheet,
  exportStateFor,
  getSheetAccessLevel,
  isUserHiddenFrom,
  visibleListsFor,
  visibleSheetsFor,
} from "@/lib/permissions";
import {
  isListSheet,
  isUserSheet,
  listIdOfSheet,
  sheetOwnerId,
  type SheetId,
} from "@/lib/sheets";
import type {
  Filters,
  HistoryEntry,
  ListDef,
  Movie,
  MovieDraft,
  Recommendation,
  SheetGrant,
  SortState,
  ViewMode,
} from "@/lib/types";
import {
  statusLabelOf,
  statusesForOwner,
} from "@/lib/statuses";
import {
  downloadTextFile,
  hashString,
  moviesToCsv,
  normalizeTitle,
  plural,
  relativeTime,
  roleLabel,
  sameMovieTitle,
} from "@/lib/utils";
import { useSettings } from "@/lib/store";
import { requestPush } from "@/lib/push-client";
import type { AppStore, DbUsage } from "@/lib/store-types";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { FilterBar, countActiveFilters } from "./filter-bar";
import { MovieTable } from "./movie-table";
import { catalogItemToDraft, type CatalogItem } from "@/lib/catalog";
import { recommendedToDraft } from "@/lib/recommendations";
import {
  collectMatchesForTitles,
  collectOverlaps,
  type OverlapGroup,
} from "@/lib/overlaps";
import type { MovieFormMode, MovieSubmitOptions } from "./movie-modal";
import type { ListFormValues } from "./list-modal";
import type { TmdbPatch } from "./tmdb-refresh-modal";
import { ConfirmDialog } from "./dialogs";
import { PosterSettingsContext } from "./poster";
import { Badge, Button, ToastProvider, useToast } from "./ui";

// Тяжёлые разделы и окна грузим отдельными кусками: при первом открытии сайта
// нужны только таблица, шапка и боковая панель. Остальное подгружается по
// требованию — так первый экран появляется заметно быстрее.
function SectionFallback() {
  return (
    <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 py-10 text-[11px] text-faint">
      <Loader2 className="h-4 w-4 animate-spin" />
      Загрузка…
    </div>
  );
}

const MovieDrawer = dynamic(
  () => import("./movie-drawer").then((mod) => mod.MovieDrawer),
  { ssr: false, loading: () => <SectionFallback /> },
);
const MovieModal = dynamic(
  () => import("./movie-modal").then((mod) => mod.MovieModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const StatsView = dynamic(
  () => import("./stats-view").then((mod) => mod.StatsView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ListsView = dynamic(
  () => import("./lists-view").then((mod) => mod.ListsView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ActivityView = dynamic(
  () => import("./activity-view").then((mod) => mod.ActivityView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const GuideView = dynamic(
  () => import("./guide-view").then((mod) => mod.GuideView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const NotesView = dynamic(
  () => import("./notes-view").then((mod) => mod.NotesView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const OverlapsView = dynamic(
  () => import("./overlaps-view").then((mod) => mod.OverlapsView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ContinueView = dynamic(
  () => import("./continue-view").then((mod) => mod.ContinueView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const WatchTheater = dynamic(
  () => import("./watch-theater").then((mod) => mod.WatchTheater),
  { ssr: false, loading: () => <SectionFallback /> },
);
const CatalogView = dynamic(
  () => import("./catalog-view").then((mod) => mod.CatalogView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const RecommendationsView = dynamic(
  () => import("./recommendations-view").then((mod) => mod.RecommendationsView),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ExcelImportModal = dynamic(
  () => import("./excel-import-modal").then((mod) => mod.ExcelImportModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const AnimeImportModal = dynamic(
  () => import("./anime-import-modal").then((mod) => mod.AnimeImportModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const CollectionAddModal = dynamic(
  () => import("./collection-add-modal").then((mod) => mod.CollectionAddModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const CustomizePanel = dynamic(
  () => import("./customize-panel").then((mod) => mod.CustomizePanel),
  { ssr: false, loading: () => <SectionFallback /> },
);
const TmdbRefreshModal = dynamic(
  () => import("./tmdb-refresh-modal").then((mod) => mod.TmdbRefreshModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const CopyMovieModal = dynamic(
  () => import("./copy-movie-modal").then((mod) => mod.CopyMovieModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const SyncModal = dynamic(
  () => import("./sync-modal").then((mod) => mod.SyncModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const OverlapsModal = dynamic(
  () => import("./overlaps-modal").then((mod) => mod.OverlapsModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const RecommendModal = dynamic(
  () => import("./recommend-modal").then((mod) => mod.RecommendModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const RecommendationsInbox = dynamic(
  () =>
    import("./recommendations-inbox").then((mod) => mod.RecommendationsInbox),
  { ssr: false, loading: () => <SectionFallback /> },
);
const LoginCodeModal = dynamic(
  () => import("./login-code-modal").then((mod) => mod.LoginCodeModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ShareModal = dynamic(
  () => import("./share-modal").then((mod) => mod.ShareModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const TeamModal = dynamic(
  () => import("./team-modal").then((mod) => mod.TeamModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ListShareModal = dynamic(
  () => import("./list-share-modal").then((mod) => mod.ListShareModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ListModal = dynamic(
  () => import("./list-modal").then((mod) => mod.ListModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const ListPickerModal = dynamic(
  () => import("./list-picker-modal").then((mod) => mod.ListPickerModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const CollectionPickerModal = dynamic(
  () =>
    import("./collection-picker-modal").then((mod) => mod.CollectionPickerModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const AccessModal = dynamic(
  () => import("./access-modal").then((mod) => mod.AccessModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const EmailModal = dynamic(
  () => import("./email-modal").then((mod) => mod.EmailModal),
  { ssr: false, loading: () => <SectionFallback /> },
);
const UsernameModal = dynamic(
  () => import("./username-modal").then((mod) => mod.UsernameModal),
  { ssr: false, loading: () => <SectionFallback /> },
);

type FormState = { mode: MovieFormMode; movie?: Movie } | null;
type ListFormState = { mode: "create" } | { mode: "edit"; list: ListDef } | null;
type ConfirmState =
  | { kind: "movie"; movie: Movie }
  | { kind: "bulk"; ids: string[] }
  | { kind: "list"; list: ListDef }
  | { kind: "collection"; name: string }
  | { kind: "account" }
  | { kind: "reset" }
  | null;

const FILTERS_KEY = "kinopolka.filters.v1";

function normalizeFilters(value: unknown): Filters {
  if (!value || typeof value !== "object") return DEFAULT_FILTERS;
  const candidate = value as Partial<Filters> & {
    type?: unknown;
    status?: unknown;
    country?: unknown;
    collection?: unknown;
  };
  // Старые сохранённые фильтры хранили один тип, один статус, одну страну и
  // одну коллекцию. Переносим их в новые списки, чтобы после обновления
  // фильтр не потерялся.
  const legacyType =
    typeof candidate.type === "string" && candidate.type !== "all"
      ? [candidate.type]
      : [];
  const legacyStatus =
    typeof candidate.status === "string" && candidate.status !== "all"
      ? [candidate.status]
      : [];
  const legacyCountry =
    typeof candidate.country === "string" && candidate.country !== "all"
      ? [candidate.country]
      : [];
  const legacyCollection =
    typeof candidate.collection === "string" && candidate.collection !== "all"
      ? [candidate.collection]
      : [];
  const strings = (input: unknown) =>
    Array.isArray(input)
      ? input.filter((item): item is string => typeof item === "string")
      : [];
  return {
    ...DEFAULT_FILTERS,
    ...candidate,
    types: Array.isArray(candidate.types)
      ? candidate.types.filter(
          (type): type is string => typeof type === "string",
        )
      : legacyType,
    statuses: Array.isArray(candidate.statuses)
      ? candidate.statuses.filter(
          (status): status is Filters["statuses"][number] =>
            typeof status === "string",
        )
      : (legacyStatus as Filters["statuses"]),
    genres: strings(candidate.genres),
    tags: strings(candidate.tags),
    countries: Array.isArray(candidate.countries)
      ? strings(candidate.countries)
      : legacyCountry,
    companies: strings(candidate.companies),
    collections: Array.isArray(candidate.collections)
      ? strings(candidate.collections)
      : legacyCollection,
    directors: strings(candidate.directors),
    actors: strings(candidate.actors),
    missingFields: strings(candidate.missingFields) as Filters["missingFields"],
    ratingFrom:
      typeof candidate.ratingFrom === "number" ? candidate.ratingFrom : null,
    ratingTo:
      typeof candidate.ratingTo === "number" ? candidate.ratingTo : null,
  };
}

export function AppShell({ store }: { store: AppStore }) {
  return (
    <ToastProvider>
      <AppShellContent store={store} />
    </ToastProvider>
  );
}

function AppShellContent({ store }: { store: AppStore }) {
  const settingsApi = useSettings();
  const toast = useToast();

  const { state, hydrated, currentUser, users } = store;
  const [view, setView] = useState<ViewMode>("table");
  const [sheet, setSheet] = useState<SheetId>(`sheet:${currentUser.id}`);
  const [statusOwnerId, setStatusOwnerId] = useState(currentUser.id);
  const [filtersBySheet, setFiltersBySheet] = useState<
    Record<string, Filters>
  >({});
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [formState, setFormState] = useState<FormState>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  // Страница просмотра: тайтл, адрес комнаты wparty и старт в мини-режиме.
  const [theater, setTheater] = useState<{
    movieId: string;
    wpartyUrl?: string | null;
    autoplayTab?: "player" | "wparty";
    startMini?: boolean;
  } | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [shareOwnerId, setShareOwnerId] = useState<string | null>(null);
  const [shareListId, setShareListId] = useState<string | null>(null);
  const [listForm, setListForm] = useState<ListFormState>(null);
  const [listPickerId, setListPickerId] = useState<string | null>(null);
  const [pendingListId, setPendingListId] = useState<string | null>(null);
  const [excelOpen, setExcelOpen] = useState(false);
  const [animeOpen, setAnimeOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [emailTarget, setEmailTarget] = useState<{
    id: string;
    name: string;
    email?: string;
  } | null>(null);
  const [usernameTarget, setUsernameTarget] = useState<{
    id: string;
    name: string;
    username?: string;
  } | null>(null);
  const [copyMovieId, setCopyMovieId] = useState<string | null>(null);
  const [overlapsOpen, setOverlapsOpen] = useState(false);
  const [overlapFocus, setOverlapFocus] = useState(false);
  const [overlapGroups, setOverlapGroups] = useState<OverlapGroup[]>([]);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [collectionEditor, setCollectionEditor] = useState<
    { mode: "create" } | { mode: "edit"; name: string } | null
  >(null);
  const [collectionAddOpen, setCollectionAddOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [tmdbRefreshOpen, setTmdbRefreshOpen] = useState(false);
  const [dbUsage, setDbUsage] = useState<DbUsage | null>(null);
  const [dbUsageBusy, setDbUsageBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [recommendIds, setRecommendIds] = useState<string[]>([]);

  // Личный код входа: подгружаем после входа и показываем один раз, чтобы
  // человек успел сохранить код. В демо-режиме этой функции нет.
  const ensureLoginCode = store.ensureLoginCode;
  useEffect(() => {
    if (store.mode !== "cloud" || !ensureLoginCode) return;
    void ensureLoginCode();
  }, [store.mode, ensureLoginCode, currentUser.id]);

  useEffect(() => {
    if (!store.loginCode) return;
    const key = `kinopolka.logincode.seen.v1:${currentUser.id}`;
    try {
      if (window.localStorage.getItem(key)) return;
    } catch {
      // localStorage недоступен — покажем код в этот раз.
    }
    // Открываем в следующем тике, чтобы не менять состояние прямо в эффекте.
    const timer = window.setTimeout(() => setCodeModalOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [store.loginCode, currentUser.id]);

  const closeCodeModal = () => {
    setCodeModalOpen(false);
    try {
      window.localStorage.setItem(
        `kinopolka.logincode.seen.v1:${currentUser.id}`,
        "1",
      );
    } catch {
      // Ничего страшного: в следующий раз просто покажем снова.
    }
  };

  // Если функцию совпадений выключили, пока открыта её вкладка, возвращаемся
  // к таблице. Через таймер, чтобы не менять состояние прямо в эффекте.
  useEffect(() => {
    if (view !== "overlaps" || settingsApi.settings.showOverlaps) return;
    const timer = window.setTimeout(() => setView("table"), 0);
    return () => window.clearTimeout(timer);
  }, [view, settingsApi.settings.showOverlaps]);

  const filtersKey = `${currentUser.id}:${sheet}`;
  const filters = filtersBySheet[filtersKey] ?? DEFAULT_FILTERS;

  const setFiltersFor = useCallback(
    (
      key: string,
      next: Filters | ((previous: Filters) => Filters),
    ) => {
      setFiltersBySheet((previous) => {
        const current = previous[key] ?? DEFAULT_FILTERS;
        const value = typeof next === "function" ? next(current) : next;
        return { ...previous, [key]: value };
      });
    },
    [],
  );

  const setFilters = useCallback(
    (next: Filters | ((previous: Filters) => Filters)) => {
      setFiltersFor(filtersKey, next);
    },
    [filtersKey, setFiltersFor],
  );

  const dbUsageLoadingRef = useRef(false);
  const fetchDbUsage = store.dbUsage;
  const loadDbUsage = useCallback(async () => {
    if (!fetchDbUsage || dbUsageLoadingRef.current) return;
    dbUsageLoadingRef.current = true;
    setDbUsageBusy(true);
    try {
      const usage = await fetchDbUsage();
      if (usage) setDbUsage(usage);
    } catch {
      // Размер базы — вспомогательная информация, ошибку показывать не нужно.
    } finally {
      dbUsageLoadingRef.current = false;
      setDbUsageBusy(false);
    }
  }, [fetchDbUsage]);

  const openCustomize = useCallback(() => {
    setCustomizeOpen(true);
    void loadDbUsage();
  }, [loadDbUsage]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FILTERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object") {
          const next: Record<string, Filters> = {};
          for (const [key, value] of Object.entries(
            parsed as Record<string, unknown>,
          )) {
            next[key] = normalizeFilters(value);
          }
          // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate saved filters after mount
          setFiltersBySheet(next);
        }
      }
    } catch {
      // Saved filters are optional.
    }
    setFiltersHydrated(true);
  }, []);

  useEffect(() => {
    if (!filtersHydrated) return;
    try {
      window.localStorage.setItem(
        FILTERS_KEY,
        JSON.stringify(filtersBySheet),
      );
    } catch {
      // Ignore private-mode quota errors.
    }
  }, [filtersBySheet, filtersHydrated]);

  // Страница просмотра — отдельный адрес /watch/<id тайтла> (и ?mini=1 для
  // мини-плеера), а также старый вариант /?watch=<id>. Адрес можно обновить,
  // сохранить в закладки или переслать: откроется тот же плеер.
  const watchUrlSyncRef = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (watchUrlSyncRef.current) return;
    watchUrlSyncRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const pathMatch = window.location.pathname.match(/^\/watch\/([^/]+)/);
    const watchId = pathMatch
      ? decodeURIComponent(pathMatch[1])
      : params.get("watch")?.trim();
    if (!watchId) return;
    const isMini = params.get("mini") === "1";
    const timer = window.setTimeout(() => {
      setDetailId(null);
      setTheater({
        movieId: watchId,
        autoplayTab: undefined,
        startMini: isMini,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (theater) {
      // Красивый адрес страницы просмотра: /watch/<id>.
      url.pathname = `/watch/${encodeURIComponent(theater.movieId)}`;
      url.searchParams.delete("watch");
      if (theater.startMini) url.searchParams.set("mini", "1");
      else url.searchParams.delete("mini");
    } else {
      if (url.pathname.startsWith("/watch/")) url.pathname = "/";
      url.searchParams.delete("watch");
      url.searchParams.delete("mini");
    }
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, [theater]);

  // Ссылка-приглашение вида /?list=TOKEN: после входа человек сразу
  // получает доступ к списку и попадает в него.
  const joinTokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("list")?.trim();
    if (!token || joinTokenRef.current === token) return;
    joinTokenRef.current = token;
    void (async () => {
      const result = await store.joinListByToken(token);
      if (result.listId) {
        setSheet(`list:${result.listId}`);
        setView("table");
        setMobileOpen(false);
        toast("Доступ к списку открыт — можно добавлять свои тайтлы");
      } else if (result.error) {
        toast(result.error, "error");
      } else {
        // Заявка ушла владельцу — сообщим об этом пушем.
        void requestPush("owner", "join");
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("list");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    })();
  }, [store, toast]);

  const visibleLists = useMemo(
    () => visibleListsFor(state, currentUser),
    [state, currentUser],
  );
  const allTypes = useMemo(
    () => [...DEFAULT_TYPES, ...state.customTypes],
    [state.customTypes],
  );
  const manageableLists = useMemo(
    () => visibleLists.filter((list) => canAddToListItems(currentUser, list)),
    [visibleLists, currentUser],
  );
  const allVisibleMovies = useMemo(
    () => state.movies.filter((movie) => canViewMovie(state, currentUser, movie)),
    [state, currentUser],
  );
  const ownMovies = useMemo(
    () => state.movies.filter((movie) => movie.createdBy === currentUser.id),
    [state.movies, currentUser.id],
  );
  // Набор статусов своего листа: используется в формах и настройках.
  const ownStatuses = useMemo(
    () => statusesForOwner(state.statuses, currentUser.id),
    [state.statuses, currentUser.id],
  );
  // Статус последнего изменённого своего тайтла — для настройки «как у
  // предыдущего».
  const lastOwnStatus = useMemo(() => {
    let latest: Movie | null = null;
    for (const movie of ownMovies) {
      if (!latest || movie.updatedAt > latest.updatedAt) latest = movie;
    }
    return latest?.status ?? "want";
  }, [ownMovies]);
  const addDefaultStatus = (() => {
    const preferred = settingsApi.settings.useLastStatus
      ? lastOwnStatus
      : settingsApi.settings.defaultStatus;
    return ownStatuses.some((status) => status.id === preferred)
      ? preferred
      : (ownStatuses[0]?.id ?? "want");
  })();
  const copyMovie = copyMovieId
    ? (state.movies.find((movie) => movie.id === copyMovieId) ?? null)
    : null;
  const recommendMovies = useMemo(
    () =>
      state.movies.filter(
        (movie) =>
          recommendIds.includes(movie.id) &&
          // Советовать можно только со своего листа: чужой тайтл живёт
          // у другого человека, и совет от нас выглядел бы странно.
          movie.createdBy === currentUser.id &&
          !movie.listOnly,
      ),
    [state.movies, recommendIds, currentUser.id],
  );
  const copyCollectionParts = useMemo(
    () =>
      copyMovie && copyMovie.collection.trim()
        ? allVisibleMovies.filter(
            (movie) =>
              // Коллекция берётся у того же человека: чужие тайтлы с таким
              // же названием коллекции не должны попасть в копию.
              movie.createdBy === copyMovie.createdBy &&
              movie.collection.trim().toLowerCase() ===
                copyMovie.collection.trim().toLowerCase(),
          )
        : copyMovie
          ? [copyMovie]
          : [],
    [copyMovie, allVisibleMovies],
  );
  const visibleUsers = useMemo(
    () =>
      users.filter(
        (user) =>
          user.id === currentUser.id ||
          !isUserHiddenFrom(state, currentUser, user.id),
      ),
    [users, state, currentUser],
  );
  const sheetUsers = useMemo(
    () => visibleSheetsFor(state, currentUser, visibleUsers),
    [state, currentUser, visibleUsers],
  );
  const lockedOwnerIds = useMemo(
    () =>
      sheetUsers
        .filter((user) => !canViewSheet(state, currentUser, user.id))
        .map((user) => user.id),
    [sheetUsers, state, currentUser],
  );
  // В ленту не попадают действия людей, скрытых целиком.
  const feedHistory = useMemo(() => {
    const ids = new Set(visibleUsers.map((user) => user.id));
    return state.history.filter((entry) => ids.has(entry.userId));
  }, [state.history, visibleUsers]);

  const activeList = useMemo(() => {
    if (!isListSheet(sheet)) return null;
    return state.lists.find((list) => list.id === listIdOfSheet(sheet)) ?? null;
  }, [sheet, state.lists]);

  const listPickerList = useMemo(
    () => state.lists.find((list) => list.id === listPickerId) ?? null,
    [state.lists, listPickerId],
  );

  // В список попадают тайтлы с полки владельца списка, которые пользователь
  // может править. Для своего списка это ровно его лист.
  const listPickerMovies = useMemo(() => {
    if (!listPickerList) return [];
    return allVisibleMovies.filter(
      (movie) =>
        movie.createdBy === currentUser.id &&
        !movie.listIds.includes(listPickerList.id),
    );
  }, [allVisibleMovies, listPickerList, currentUser.id]);

  const activeOwnerId = isUserSheet(sheet)
    ? (sheetOwnerId(sheet) ?? currentUser.id)
    : isListSheet(sheet)
      ? (activeList?.ownerId ?? currentUser.id)
      : statusOwnerId;
  // Советовать можно только со своего листа: на чужой полке кнопки нет.
  const onOwnSheet = activeOwnerId === currentUser.id;

  const activeOwner =
    users.find((user) => user.id === activeOwnerId) ?? currentUser;
  const activeStatuses = useMemo(
    () => statusesForOwner(state.statuses, activeOwner.id),
    [state.statuses, activeOwner.id],
  );
  const incomingRecommendations = useMemo(
    () =>
      (store.recommendations ?? []).filter(
        (item) =>
          item.toUserId === currentUser.id && item.status !== "added",
      ),
    [store.recommendations, currentUser.id],
  );
  const newRecommendations = useMemo(
    () => incomingRecommendations.filter((item) => item.status === "new"),
    [incomingRecommendations],
  );
  const outgoingRecommendations = useMemo(
    () =>
      (store.recommendations ?? []).filter(
        (item) =>
          item.fromUserId === currentUser.id && item.status !== "added",
      ),
    [store.recommendations, currentUser.id],
  );
  // Советовать можно только тем, чей лист действительно доступен: скрытые
  // люди и листы без разрешения в список получателей не попадают.
  const recommendFriends = useMemo(
    () =>
      visibleUsers.filter(
        (user) =>
          user.id !== currentUser.id &&
          canViewSheet(state, currentUser, user.id),
      ),
    [visibleUsers, state, currentUser],
  );

  // У кого из друзей выбранные тайтлы уже есть — тому совет не нужен:
  // в таком случае человек просто пишет мнение в комментарии к карточке.
  const recommendOwned = useMemo(() => {
    const owned = new Map<string, string[]>();
    for (const friend of recommendFriends) {
      const titles = recommendMovies
        .filter((movie) =>
          state.movies.some(
            (item) =>
              item.createdBy === friend.id &&
              !item.listOnly &&
              sameMovieTitle(item, movie),
          ),
        )
        .map((movie) => movie.title);
      if (titles.length > 0) owned.set(friend.id, titles);
    }
    return owned;
  }, [recommendFriends, recommendMovies, state.movies]);

  // Новые советы: при входе показываем окно один раз на каждый новый совет.
  // Список уже прочитанных хранится в localStorage, чтобы окно не всплывало
  // при каждом обновлении страницы.
  useEffect(() => {
    if (!hydrated || newRecommendations.length === 0) return;
    const key = `kinopolka.recommendations.seen.v1:${currentUser.id}`;
    let seen: string[] = [];
    try {
      const raw = window.localStorage.getItem(key);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      if (Array.isArray(parsed)) {
        seen = parsed.filter((id): id is string => typeof id === "string");
      }
    } catch {
      // Приватный режим — просто покажем окно.
    }
    if (newRecommendations.every((item) => seen.includes(item.id))) return;
    const timer = window.setTimeout(() => setInboxOpen(true), 500);
    return () => window.clearTimeout(timer);
  }, [hydrated, newRecommendations, currentUser.id]);
  const activeAccess = getSheetAccessLevel(state, currentUser, activeOwner.id);
  const sheetLocked = isListSheet(sheet)
    ? !activeList || !canViewList(state, currentUser, activeList)
    : !canViewSheet(state, currentUser, activeOwner.id);
  const canEditActiveSheet =
    !sheetLocked && canEditSheet(state, currentUser, activeOwner.id);
  // Чужой доступный лист или совместный список: можно только смотреть, но не
  // править. Из него разрешаем выделять тайтлы и копировать их пачкой к себе.
  const canCopyActiveSheet =
    !sheetLocked &&
    activeOwner.id !== currentUser.id &&
    currentUser.role !== "reader" &&
    (isListSheet(sheet)
      ? activeList !== null && canViewList(state, currentUser, activeList)
      : canViewSheet(state, currentUser, activeOwner.id) &&
        !canEditSheet(state, currentUser, activeOwner.id));
  const canAddToActive =
    !sheetLocked &&
    currentUser.role !== "reader" &&
    (isListSheet(sheet)
      ? Boolean(activeList && canAddToListItems(currentUser, activeList))
      : canEditSheet(state, currentUser, activeOwner.id));
  const canAdd =
    currentUser.role !== "reader" &&
    view !== "guide" &&
    view !== "activity" &&
    view !== "continue" &&
    (view !== "table" || canAddToActive);

  // Полная картина совпадений: используется и окном, и отдельной вкладкой.
  const allOverlaps = useMemo(
    () =>
      collectOverlaps(ownMovies, allVisibleMovies, visibleUsers, currentUser.id),
    [ownMovies, allVisibleMovies, visibleUsers, currentUser.id],
  );

  // Кнопка «Совпадения»: свои тайтлы против доступных чужих листов.
  const openOverlaps = useCallback(() => {
    setOverlapGroups(allOverlaps);
    setOverlapFocus(false);
    setOverlapsOpen(true);
  }, [allOverlaps]);

  // После ручного добавления или коллекции показываем, у кого из доступных
  // людей уже есть эти тайтлы и с каким статусом. Функцию можно выключить.
  const showOverlapNotice = useCallback(
    (
      titles: {
        tmdbId?: number | null;
        title: string;
        year: number;
        type?: string;
      }[],
    ) => {
      if (!settingsApi.settings.showOverlaps || titles.length === 0) return;
      const groups = collectMatchesForTitles(
        titles,
        allVisibleMovies,
        visibleUsers,
        currentUser.id,
      );
      if (groups.length === 0) return;
      setOverlapGroups(groups);
      setOverlapFocus(true);
      setOverlapsOpen(true);
    },
    [
      settingsApi.settings.showOverlaps,
      allVisibleMovies,
      visibleUsers,
      currentUser.id,
    ],
  );

  const ownerMovies = useMemo(() => {
    if (!canViewSheet(state, currentUser, activeOwner.id)) return [];
    return allVisibleMovies.filter(
      (movie) =>
        movie.createdBy === activeOwner.id &&
        // В личном листе не показываем тайтлы, которые участник добавил
        // только в чужой совместный список.
        !movie.listOnly,
    );
  }, [allVisibleMovies, activeOwner.id, state, currentUser]);

  const sheetMovies = useMemo(() => {
    if (sheetLocked) return [];
    if (isListSheet(sheet)) {
      if (!activeList) return [];
      return allVisibleMovies.filter((movie) =>
        movie.listIds.includes(activeList.id),
      );
    }
    if (isUserSheet(sheet)) return ownerMovies;
    return ownerMovies.filter((movie) => movie.status === sheet);
  }, [sheetLocked, sheet, activeList, allVisibleMovies, ownerMovies]);

  // На своём листе можно выбирать только свои типы; на чужом — типы владельца
  // листа и те, что реально встречаются в показанных тайтлах. Это нужно для
  // фильтра и подписей, но не даёт «присвоить» чужой тип своему тайтлу.
  const sheetTypes = useMemo(() => {
    const used = new Set(sheetMovies.map((movie) => movie.type));
    return [
      ...DEFAULT_TYPES,
      ...state.customTypes.filter(
        (type) => type.createdBy === activeOwner.id || used.has(type.id),
      ),
    ];
  }, [sheetMovies, state.customTypes, activeOwner.id]);

  // Поиск не должен «замораживать» ввод на телефоне: список пересобирается
  // чуть позже, а буквы появляются в поле сразу.
  const deferredQuery = useDeferredValue(filters.query);
  const filterForList = useMemo(
    () =>
      deferredQuery === filters.query
        ? filters
        : { ...filters, query: deferredQuery },
    [filters, deferredQuery],
  );

  const visibleMovies = useMemo(
    () => sortMovies(filterMovies(sheetMovies, filterForList), sort),
    [sheetMovies, filterForList, sort],
  );

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const user of sheetUsers) {
      if (!canViewSheet(state, currentUser, user.id)) continue;
      result[`sheet:${user.id}`] = allVisibleMovies.filter(
        (movie) => movie.createdBy === user.id && !movie.listOnly,
      ).length;
    }
    if (canViewSheet(state, currentUser, activeOwner.id)) {
      for (const status of activeStatuses) {
        result[status.id] = ownerMovies.filter(
          (movie) => movie.status === status.id,
        ).length;
      }
    }
    for (const list of visibleLists) {
      result[`list:${list.id}`] = allVisibleMovies.filter((movie) =>
        movie.listIds.includes(list.id),
      ).length;
    }
    return result;
  }, [
    sheetUsers,
    state,
    currentUser,
    activeOwner.id,
    activeStatuses,
    ownerMovies,
    visibleLists,
    allVisibleMovies,
  ]);

  const historyByMovie = useMemo(() => {
    const map = new Map<string, HistoryEntry[]>();
    for (const entry of state.history) {
      const bucket = map.get(entry.movieId);
      if (bucket) bucket.push(entry);
      else map.set(entry.movieId, [entry]);
    }
    return map;
  }, [state.history]);

  const members = useMemo(() => visibleUsers, [visibleUsers]);

  const detailMovie =
    state.movies.find((movie) => movie.id === detailId) ?? null;
  const detailStatuses = useMemo(
    () =>
      statusesForOwner(
        state.statuses,
        detailMovie?.createdBy ?? currentUser.id,
      ),
    [state.statuses, detailMovie?.createdBy, currentUser.id],
  );
  const detailEditable = detailMovie
    ? canEditMovie(state, currentUser, detailMovie)
    : false;

  const hasActiveFilters = countActiveFilters(filters) > 0;

  const pageMeta = useMemo(() => {
    if (view === "catalog") {
      return {
        title: "Подборки",
        description:
          "Каталог TMDb: топы лучших фильмов и сериалов, новинки, жанры, страны, годы и тематические подборки. У каждого тайтла — рейтинг TMDb, а понравившееся можно сразу добавить в свой лист.",
      };
    }
    if (view === "recommendations") {
      return {
        title: "Рекомендации",
        description:
          "Пять способов найти, что посмотреть: эмбеддинги и нейросети, контентные признаки, коллаборативная фильтрация, гибрид и холодный старт. Каждая карточка объясняет, почему она здесь.",
      };
    }
    if (view === "notes") {
      return {
        title: "Заметки",
        description:
          "Личный блокнот: планы, мысли о фильмах и списки «пересмотреть». Виден только вам; в облаке синхронизируется между устройствами.",
      };
    }
    if (view === "activity") {
      return {
        title: "Лента активности",
        description:
          "Кто что добавил, оценил или отметил. В ленту попадают только листы и люди, к которым у вас есть доступ.",
      };
    }
    if (view === "overlaps") {
      return {
        title: "Совпадения",
        description:
          "Тайтлы, которые есть и у вас, и в доступных чужих листах. Видно, у кого и с каким статусом — можно сравнить вкусы и найти, что посмотреть вместе.",
      };
    }
    if (view === "continue") {
      return {
        title: "Продолжить просмотр",
        description:
          "Тайтлы, которые вы смотрите прямо на сайте: сезон, серия и минута, на которой остановились. Нажмите «Продолжить», чтобы открыть плеер с того же места.",
      };
    }
    if (view === "guide") {
      return {
        title: "Инструкция",
        description:
          "Как добавить тайтл, скрыть колонки, собрать коллекцию, настроить доступы и что делать без интернета.",
      };
    }
    if (view === "stats") {
      return {
        title: "Статистика",
        description: `Цифры листа «${activeOwner.name}»: часы просмотра, любимые жанры, оценки и активность.`,
      };
    }
    if (view === "lists") {
      return {
        title: "Списки и коллекции",
        description:
          "Ваши личные и совместные списки, списки друзей, а также коллекции — свои и чужие. Списки собирают тайтлы по теме, коллекции объединяют части одной франшизы.",
      };
    }
    if (sheetLocked && !isListSheet(sheet)) {
      return {
        title: `Лист · ${activeOwner.name}`,
        description:
          "Владелец открыл только название листа. Сами тайтлы закрыты — доступ к ним настраивает владелец страницы или главный владелец полки.",
      };
    }
    if (isListSheet(sheet)) {
      return {
        title: activeList
          ? `${activeList.emoji ? `${activeList.emoji} ` : ""}${activeList.title}`
          : "Список",
        description:
          activeList?.description ||
          "Подборка тайтлов внутри полки. Доступ к списку выдаёт его владелец.",
      };
    }
    if (isUserSheet(sheet)) {
      if (activeOwner.id === currentUser.id) {
        return {
          title: "Мой лист",
          description:
            "Ваши личные тайтлы, оценки и впечатления. Другие видят их только с разрешения, а менять может только владелец листа.",
        };
      }
      return {
        title: `Лист · ${activeOwner.name}`,
        description:
          activeAccess === "grid-owner"
            ? "Вы главный владелец полки — можете смотреть тайтлы и управлять доступами, но чужие тайтлы и статусы меняет только владелец листа."
            : "Личные тайтлы друга. Вы можете смотреть их, но не редактировать — это лист его владельца.",
      };
    }
    return {
      title: statusLabelOf(state.statuses, activeOwner.id, sheet),
      description: `Автоматическая подборка по статусу «${statusLabelOf(
        state.statuses,
        activeOwner.id,
        sheet,
      )}» внутри листа ${activeOwner.name}.`,
    };
  }, [
    view,
    sheet,
    activeOwner,
    state.statuses,
    activeAccess,
    currentUser.id,
    sheetLocked,
    activeList,
  ]);

  const latestUpdate = useMemo(() => {
    if (sheetMovies.length === 0) return "—";
    const latest = sheetMovies.reduce(
      (max, movie) => (movie.updatedAt > max ? movie.updatedAt : max),
      sheetMovies[0].updatedAt,
    );
    return relativeTime(latest);
  }, [sheetMovies]);

  const inviteLink = useMemo(() => {
    const code = hashString(`${activeOwner.id}:${sheet}`)
      .toString(36)
      .slice(0, 5);
    return `https://kinopolka.vercel.app/invite/${activeOwner.id}-${code}`;
  }, [activeOwner.id, sheet]);

  const shareOwner =
    users.find((user) => user.id === shareOwnerId) ?? null;
  const shareGrants = shareOwner
    ? (state.access[shareOwner.id] ?? {})
    : {};
  const shareList =
    visibleLists.find((list) => list.id === shareListId) ?? null;

  // Resetting navigation and overlays after a demo-user switch is intentional:
  // these values describe the previous user's session, not external state.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setSheet(`sheet:${currentUser.id}`);
    setStatusOwnerId(currentUser.id);
    setView("table");
    setDetailId(null);
    setFormState(null);
    setShareOwnerId(null);
    setShareListId(null);
    setMobileOpen(false);
  }, [currentUser.id]);

  // Когда интернет вернулся и в очереди что-то есть, сразу показываем список
  // на синхронизацию: там можно сверить тайтлы с TMDb и отправить их.
  const wasOnlineRef = useRef(store.isOnline ?? true);
  const queuePromptedRef = useRef(false);
  useEffect(() => {
    const online = store.isOnline ?? true;
    if (!wasOnlineRef.current && online && (store.pendingCount ?? 0) > 0) {
      setSyncOpen(true);
    }
    wasOnlineRef.current = online;
  }, [store.isOnline, store.pendingCount]);

  // Если очередь осталась с прошлого визита и сеть есть — показываем её один
  // раз, чтобы человек не забыл отправить изменения.
  useEffect(() => {
    if (!store.hydrated) return;
    if (queuePromptedRef.current) return;
    if ((store.pendingCount ?? 0) > 0 && (store.isOnline ?? true)) {
      queuePromptedRef.current = true;
      setSyncOpen(true);
    }
  }, [store.hydrated, store.pendingCount, store.isOnline]);

  // If access was revoked while a sheet/list is open, go back to the own sheet.
  useEffect(() => {
    if (!hydrated) return;
    if (
      isUserSheet(sheet) &&
      (!users.some((user) => user.id === sheetOwnerId(sheet)) ||
        !canSeeSheetIndex(
          state,
          currentUser,
          sheetOwnerId(sheet) ?? currentUser.id,
        ))
    ) {
      setSheet(`sheet:${currentUser.id}`);
      setStatusOwnerId(currentUser.id);
      return;
    }
    if (isListSheet(sheet) && !activeList) {
      setSheet(`sheet:${currentUser.id}`);
      setStatusOwnerId(currentUser.id);
      return;
    }
    if (!isUserSheet(sheet) && !isListSheet(sheet)) {
      if (!canSeeSheetIndex(state, currentUser, activeOwnerId)) {
        setSheet(`sheet:${currentUser.id}`);
        setStatusOwnerId(currentUser.id);
      }
    }
  }, [
    hydrated,
    state,
    currentUser,
    users,
    sheet,
    activeList,
    activeOwnerId,
  ]);

  // Close stale overlays after switching users or losing access.
  useEffect(() => {
    if (detailId && !allVisibleMovies.some((movie) => movie.id === detailId)) {
      setDetailId(null);
    }
    if (
      formState?.mode === "edit" &&
      formState.movie &&
      !allVisibleMovies.some((movie) => movie.id === formState.movie?.id)
    ) {
      setFormState(null);
    }
  }, [detailId, allVisibleMovies, formState]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view, sheet]);

  const selectSheet = (next: SheetId) => {
    setSheet(next);
    if (isUserSheet(next)) {
      setStatusOwnerId(sheetOwnerId(next) ?? currentUser.id);
    } else if (isListSheet(next)) {
      const list = state.lists.find((item) => item.id === listIdOfSheet(next));
      if (list) setStatusOwnerId(list.ownerId);
    }
    setView("table");
    setMobileOpen(false);
  };

  const selectView = (next: ViewMode) => {
    setView(next);
    setMobileOpen(false);
  };

  const openMovie = (movie: Movie) => {
    setDetailId(movie.id);
  };

  const markRecommendationsSeen = useCallback(
    (items: Recommendation[]) => {
      try {
        window.localStorage.setItem(
          `kinopolka.recommendations.seen.v1:${currentUser.id}`,
          JSON.stringify(items.map((item) => item.id)),
        );
      } catch {
        // Приватный режим — уведомление просто появится снова.
      }
    },
    [currentUser.id],
  );

  const openRecommendationsInbox = useCallback(() => {
    markRecommendationsSeen(incomingRecommendations);
    setInboxOpen(true);
  }, [incomingRecommendations, markRecommendationsSeen]);

  // Совет: снимок тайтла уходит выбранным друзьям. Получатель сам решает,
  // оставить совет, отклонить его или добавить тайтл к себе.
  const handleSendRecommendation = (
    movies: Movie[],
    userIds: string[],
    comment: string,
  ) => {
    let count = 0;
    for (const movie of movies) {
      const sent = store.sendRecommendation(movie, userIds, comment);
      count += typeof sent === "number" ? sent : 0;
    }
    if (count === 0) {
      toast(
        "Совет не отправлен: выберите хотя бы одного друга и не дублируйте уже отправленное",
        "error",
      );
    } else if (movies.length === 1) {
      toast(
        `Совет отправлен: ${count} ${plural(count, "друг", "друга", "друзей")}`,
      );
    } else {
      toast(
        `Отправлено ${count} ${plural(
          count,
          "совет",
          "совета",
          "советов",
        )} · ${movies.length} ${plural(
          movies.length,
          "тайтл",
          "тайтла",
          "тайтлов",
        )}`,
      );
    }
    // Совет сохранён — просим сервер отправить push получателям.
    if (count > 0) void requestPush("recommendation");
    setRecommendIds([]);
  };

  const handleAddRecommendation = (item: Recommendation) => {
    if (currentUser.role === "reader") {
      toast("Читатель не может добавлять тайтлы", "error");
      return;
    }
    const draft: MovieDraft = {
      tmdbId: item.tmdbId,
      tmdbKind: item.tmdbKind ?? null,
      title: item.title,
      originalTitle: item.originalTitle,
      type: item.type,
      status: addDefaultStatus,
      year: item.year,
      genres: [...item.genres],
      country: item.country,
      companies: [],
      tags: [],
      description: item.overview,
      posterUrl: item.posterUrl,
      directors: [],
      actors: [],
      cast: [],
      ageRating: "",
      recommended: false,
      durationMin: item.durationMin,
      seasonsTotal: null,
      seasonCurrent: 1,
      episodesTotal: null,
      episodeDurationMin: null,
      episodeCurrent: 0,
      trackEpisodes: false,
      seasonEpisodes: [],
      rating: null,
      comment: "",
      startDate: "",
      endDate: "",
      collection: "",
      collectionTmdbId: null,
      trailerKey: null,
      listOnly: false,
      listIds: [],
    };
    const duplicate = findOwnDuplicate(draft);
    if (duplicate) {
      toast(
        `«${duplicate.title}» уже есть в вашем листе — дубликат не добавлен`,
        "error",
      );
      void store.respondRecommendation(item.id, "added");
      void store.deleteRecommendation(item.id);
      return;
    }
    const id = store.addMovie(draft, currentUser.id);
    if (!id) {
      toast("Не удалось добавить тайтл — попробуйте ещё раз", "error");
      return;
    }
    void store.respondRecommendation(item.id, "added");
    void store.deleteRecommendation(item.id);
    toast(`«${item.title}» добавлен в ваш лист`);
  };

  const editMovie = (movie: Movie) => {
    if (!canEditMovie(state, currentUser, movie)) {
      toast("Это чужой тайтл — редактировать может только владелец листа", "error");
      return;
    }
    setDetailId(null);
    setFormState({ mode: "edit", movie });
  };

  const requestDeleteMovie = (movie: Movie) => {
    if (!canEditMovie(state, currentUser, movie)) return;
    setConfirm({ kind: "movie", movie });
  };

  const handleBulkUpdate = (ids: string[], patch: Partial<Movie>) => {
    const count = store.bulkUpdateMovies(ids, patch);
    if (count === 0) {
      toast("Нечего обновлять — тайтлы уже изменились", "error");
      return;
    }
    toast(
      patch.status
        ? `Статус «${statusLabelOf(
            state.statuses,
            activeOwner.id,
            patch.status,
          )}» выставлен: ${count} ${plural(
            count,
            "тайтл",
            "тайтла",
            "тайтлов",
          )}`
        : `Обновлено ${count} ${plural(count, "тайтл", "тайтла", "тайтлов")}`,
    );
  };

  const handleBulkAddToList = (ids: string[], listId: string) => {
    const list = state.lists.find((item) => item.id === listId);
    if (!list) return;
    if (!canAddToListItems(currentUser, list)) {
      toast("Добавлять в этот список может только его владелец или редактор", "error");
      return;
    }
    const count = store.bulkAddToList(ids, listId);
    toast(
      count > 0
        ? `${count} ${plural(count, "тайтл", "тайтла", "тайтлов")} ${
            count === 1 ? "добавлен" : "добавлено"
          } в «${list.title}»`
        : "Эти тайтлы уже есть в списке",
    );
  };

  const handleBulkRecommend = (ids: string[]) => {
    const picked = state.movies.filter((movie) => ids.includes(movie.id));
    if (picked.length === 0) {
      toast("Выберите хотя бы один тайтл", "error");
      return;
    }
    // Только свои тайтлы: в таблице видны и чужие листы.
    const own = picked.filter(
      (movie) => movie.createdBy === currentUser.id && !movie.listOnly,
    );
    if (own.length === 0) {
      toast(
        "Советовать можно только тайтлы со своего листа: откройте свой лист и выберите их там",
        "error",
      );
      return;
    }
    if (own.length < picked.length) {
      toast(
        `Чужие тайтлы пропущены: в совет попадёт ${own.length} ${plural(own.length, "тайтл", "тайтла", "тайтлов")}`, 
        "info",
      );
    }
    if (recommendFriends.length === 0) {
      toast(
        "Советовать пока некому: нет участников с доступным вам листом",
        "error",
      );
      return;
    }
    setRecommendIds(own.map((movie) => movie.id));
  };

  const requestBulkDelete = (ids: string[]) => {
    if (ids.length === 0) return;
    setConfirm({ kind: "bulk", ids });
  };

  const openAddToList = (list: ListDef) => {
    if (!canAddToListItems(currentUser, list)) {
      toast(
        "Добавлять тайтлы может только владелец списка",
        "error",
      );
      return;
    }
    setListPickerId(list.id);
    setMobileOpen(false);
  };

  const openAddForm = () => {
    // Внутри списка «Добавить» сначала предлагает тайтлы из своего листа,
    // а не создаёт новый тайтл в обход полки.
    if (view === "table" && isListSheet(sheet) && activeList) {
      openAddToList(activeList);
      return;
    }
    if (!canAdd) {
      toast(
        sheetLocked
          ? "Названия этого листа скрыты — добавление недоступно"
          : "Недостаточно прав для добавления тайтла",
        "error",
      );
      return;
    }
    setFormState({ mode: "add" });
    setMobileOpen(false);
  };

  const handleAddPickedMovies = (ids: string[]) => {
    if (!listPickerList) return;
    for (const id of ids) {
      store.toggleMovieInList(id, listPickerList.id);
    }
    toast(
      `${ids.length} ${plural(ids.length, "тайтл", "тайтла", "тайтлов")} ${
        ids.length === 1 ? "добавлен" : "добавлено"
      } в «${listPickerList.title}»`,
    );
    setListPickerId(null);
  };

  // Заимствование тайтла или коллекции у другого пользователя. Копируем только
  // описание тайтла, а статус, оценку, прогресс и комментарии оставляем свои.
  const handleCopyMovie = async (options: {
    includeCollection: boolean;
    collectionName: string;
  }) => {
    if (!copyMovie) return 0;
    const parts = options.includeCollection
      ? copyCollectionParts
      : [copyMovie];
    // Название коллекции можно поменять при заимствовании — оно будет только
    // у получателя.
    const collectionName = options.collectionName.trim();
    const seenTmdb = new Set(
      ownMovies
        .map((movie) => movie.tmdbId)
        .filter((id): id is number => typeof id === "number"),
    );
    const seenKeys = new Set(
      ownMovies.map(
        (movie) => `${normalizeTitle(movie.title)}:${movie.year}`,
      ),
    );
    let added = 0;
    for (const part of [...parts].sort((a, b) => a.year - b.year)) {
      if (part.tmdbId && seenTmdb.has(part.tmdbId)) continue;
      const key = `${normalizeTitle(part.title)}:${part.year}`;
      if (seenKeys.has(key)) continue;
      const draft: MovieDraft = {
        tmdbId: part.tmdbId,
        tmdbKind: part.tmdbKind ?? null,
        title: part.title,
        originalTitle: part.originalTitle,
        type: part.type,
        status: addDefaultStatus,
        year: part.year,
        genres: [...part.genres],
        country: part.country,
        companies: [...part.companies],
        description: part.description,
        posterUrl: part.posterUrl,
        directors: [...part.directors],
        actors: [...part.actors],
        cast: [...(part.cast ?? [])],
        ageRating: part.ageRating,
        recommended: false,
        durationMin: part.durationMin,
        seasonsTotal: part.seasonsTotal,
        seasonCurrent: 1,
        episodesTotal: part.episodesTotal,
        episodeDurationMin: part.episodeDurationMin,
        episodeCurrent: 0,
        trackEpisodes: false,
        seasonEpisodes: part.seasonEpisodes ?? [],
        rating: null,
        comment: "",
        startDate: "",
        endDate: "",
        collection: collectionName,
        collectionTmdbId: part.collectionTmdbId ?? null,
        trailerKey: part.trailerKey ?? null,
        listOnly: false,
        listIds: [],
      };
      const id = store.addMovie(draft, currentUser.id);
      if (!id) continue;
      added += 1;
      seenKeys.add(key);
      if (part.tmdbId) seenTmdb.add(part.tmdbId);
      if (
        isListSheet(sheet) &&
        view === "table" &&
        activeList &&
        canAddToListItems(currentUser, activeList)
      ) {
        store.toggleMovieInList(id, activeList.id);
      }
    }
    if (added > 0) {
      toast(
        added === 1
          ? `«${copyMovie.title}» добавлен в ваш лист`
          : `Добавлено себе: ${added} ${plural(added, "тайтл", "тайтла", "тайтлов")}`,
      );
      setCopyMovieId(null);
    }
    return added;
  };

  // Пачечное копирование из чужого доступного листа. Берём только описание
  // тайтла, а статус/оценку/прогресс человек проставит себе сам.
  const handleBulkCopy = (ids: string[]) => {
    if (currentUser.role === "reader") {
      toast("Читатель не может добавлять тайтлы", "error");
      return;
    }
    const chosen = ids
      .map((id) => allVisibleMovies.find((movie) => movie.id === id))
      .filter((movie): movie is Movie => Boolean(movie));
    if (chosen.length === 0) return;
    const seenTmdb = new Set(
      ownMovies
        .map((movie) => movie.tmdbId)
        .filter((id): id is number => typeof id === "number"),
    );
    const seenKeys = new Set(
      ownMovies.map((movie) => `${normalizeTitle(movie.title)}:${movie.year}`),
    );
    let added = 0;
    for (const part of chosen) {
      if (part.tmdbId && seenTmdb.has(part.tmdbId)) continue;
      const key = `${normalizeTitle(part.title)}:${part.year}`;
      if (seenKeys.has(key)) continue;
      const draft: MovieDraft = {
        tmdbId: part.tmdbId,
        tmdbKind: part.tmdbKind ?? null,
        title: part.title,
        originalTitle: part.originalTitle,
        type: part.type,
        status: addDefaultStatus,
        year: part.year,
        genres: [...part.genres],
        country: part.country,
        companies: [...part.companies],
        description: part.description,
        posterUrl: part.posterUrl,
        directors: [...part.directors],
        actors: [...part.actors],
        cast: [...(part.cast ?? [])],
        ageRating: part.ageRating,
        recommended: false,
        durationMin: part.durationMin,
        seasonsTotal: part.seasonsTotal,
        seasonCurrent: 1,
        episodesTotal: part.episodesTotal,
        episodeDurationMin: part.episodeDurationMin,
        episodeCurrent: 0,
        trackEpisodes: false,
        seasonEpisodes: part.seasonEpisodes ?? [],
        rating: null,
        comment: "",
        startDate: "",
        endDate: "",
        collection: part.collection,
        collectionTmdbId: part.collectionTmdbId ?? null,
        trailerKey: part.trailerKey ?? null,
        listOnly: false,
        listIds: [],
      };
      const id = store.addMovie(draft, currentUser.id);
      if (!id) continue;
      added += 1;
      seenKeys.add(key);
      if (part.tmdbId) seenTmdb.add(part.tmdbId);
    }
    if (added === 0) {
      toast("Эти тайтлы уже есть в вашем листе", "error");
      return;
    }
    toast(
      `Скопировано к вам: ${added} ${plural(added, "тайтл", "тайтла", "тайтлов")}`,
    );
  };

  const handleSubmitMovie = (
    draft: MovieDraft,
    options?: MovieSubmitOptions,
  ) => {
    // Новый тайтл всегда попадает только в лист того, кто его добавляет.
    const targetOwnerId = currentUser.id;
    let targetId: string | null = null;

    if (formState?.mode === "edit" && formState.movie) {
      const duplicate = findOwnDuplicate(draft);
      if (duplicate && duplicate.id !== formState.movie.id) {
        toast(
          `«${duplicate.title}» уже есть в вашем листе — второй раз добавлять не нужно`,
          "error",
        );
        return;
      }
      store.updateMovie(formState.movie.id, draft);
      targetId = formState.movie.id;
      toast("Изменения сохранены. Всё записано в историю.");
    } else {
      const duplicate = findOwnDuplicate(draft);
      if (duplicate) {
        toast(
          `«${duplicate.title}» уже есть в вашем листе — дубликат не добавлен`,
          "error",
        );
        return;
      }
      // Новый тайтл из TMDb внутри списка сразу создаём с нужным listIds.
      // Раньше после addMovie вызывался toggleMovieInList, но тот искал тайтл
      // в ещё не обновлённом состоянии стора и молча ничего не делал.
      const targetListId =
        pendingListId ??
        (isListSheet(sheet) &&
        view === "table" &&
        activeList &&
        canAddToListItems(currentUser, activeList)
          ? activeList.id
          : null);
      const targetList = targetListId
        ? (state.lists.find((list) => list.id === targetListId) ?? null)
        : null;
      const attachToList =
        targetList !== null && canAddToListItems(currentUser, targetList);
      const draftWithList: MovieDraft =
        attachToList && targetList
          ? {
              ...draft,
              listIds: [...new Set([...draft.listIds, targetList.id])],
            }
          : draft;
      targetId = store.addMovie(draftWithList, targetOwnerId);
      if (targetId && attachToList && targetList) {
        toast(`Тайтл добавлен на вашу полку и в «${targetList.title}»`);
      } else {
        toast("Тайтл добавлен на вашу полку");
      }
      if (targetId) {
        showOverlapNotice([
          { tmdbId: draft.tmdbId, title: draft.title, year: draft.year },
        ]);
      }
    }

    if (options?.watchedPartIds?.length) {
      for (const partId of options.watchedPartIds) {
        const part = state.movies.find((movie) => movie.id === partId);
        if (part && canEditMovie(state, currentUser, part)) {
          store.updateMovie(partId, { status: "watched" });
        }
      }
    }

    void targetId;
    setPendingListId(null);
    setFormState(null);
  };

  const handleRevert = (entryId: string) => {
    store.revertHistory(entryId);
    toast("Значение возвращено. Откат тоже записан в историю.");
  };

  const handleCreateList = () => {
    if (currentUser.role === "reader") {
      toast("Читатель не может создавать списки", "error");
      return;
    }
    setListForm({ mode: "create" });
  };

  const handleSubmitList = (values: ListFormValues) => {
    if (listForm?.mode === "edit") {
      store.updateList(listForm.list.id, {
        title: values.title,
        description: values.description,
        color: values.color,
        emoji: values.emoji,
        shared: values.shared,
        editors: values.editors,
      });
      toast("Список обновлён");
    } else {
      store.addList({ ...values });
      setView("lists");
      toast(
        values.shared
          ? "Совместный список создан — редакторы могут добавлять свои тайтлы"
          : "Новый личный список создан",
      );
    }
    setListForm(null);
  };

  const handleExport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `kinopolka-${stamp}.json`,
      JSON.stringify(exportStateFor(state, currentUser), null, 2),
    );
    toast("Экспортировано только то, что доступно текущему пользователю");
  };

  // CSV открывается в Excel и Google Таблицах. Выгружаем текущий видимый
  // список — с учётом выбранного листа и фильтров.
  const handleExportCsv = () => {
    if (sheetLocked) {
      toast("Тайтлы этого листа скрыты — выгружать нечего", "error");
      return;
    }
    const rows = visibleMovies;
    if (rows.length === 0) {
      toast("В текущем списке нет тайтлов для выгрузки", "error");
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `kinopolka-${stamp}.csv`,
      moviesToCsv(rows, allTypes),
      "text/csv;charset=utf-8",
    );
    toast(
      `Выгружено ${rows.length} ${plural(
        rows.length,
        "тайтл",
        "тайтла",
        "тайтлов",
      )} в CSV`,
    );
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (await store.importState(parsed)) {
        setSheet(`sheet:${currentUser.id}`);
        setStatusOwnerId(currentUser.id);
        setFiltersFor(`${currentUser.id}:sheet:${currentUser.id}`, DEFAULT_FILTERS);
        setView("table");
        toast(
          currentUser.role === "owner"
            ? "Данные импортированы"
            : "Импортированы только ваши тайтлы и списки",
        );
      } else {
        toast("Не похоже на файл КиноПолки — проверьте JSON", "error");
      }
    } catch {
      toast("Не удалось прочитать файл. Нужен корректный JSON.", "error");
    }
  };

  // Доступ к листам настраивает только главный владелец: и «скрыт целиком»,
  // и «только лист», и «лист с тайтлами».
  const handleChangeGrant = (
    sheetOwner: string,
    userId: string,
    patch: Partial<SheetGrant>,
  ) => {
    store.setGrant(sheetOwner, userId, patch);
  };

  // Импорт из Excel всегда пишет в лист текущего пользователя: чужие листы
  // и списки не затрагиваются. В выбранный список добавляем после создания.
  const handleExcelImport = (drafts: MovieDraft[], listId: string | null) => {
    let count = 0;
    const seenTmdb = new Set(
      ownMovies
        .map((movie) => movie.tmdbId)
        .filter((id): id is number => typeof id === "number"),
    );
    const seenTitles = new Set(
      ownMovies.map((movie) => `${normalizeTitle(movie.title)}:${movie.year}`),
    );
    // Если год в файле не указан, сверяем только название. Иначе строка без
    // года добавлялась бы как новый тайтл рядом с уже существующим.
    const seenTitleOnly = new Set(
      ownMovies.map((movie) => normalizeTitle(movie.title)),
    );
    const targetList = listId
      ? (state.lists.find((list) => list.id === listId) ?? null)
      : null;
    const attachToList =
      targetList !== null && canAddToListItems(currentUser, targetList);
    for (const draft of drafts) {
      const titleKey = `${normalizeTitle(draft.title)}:${draft.year}`;
      const titleOnly = normalizeTitle(draft.title);
      if (draft.tmdbId && seenTmdb.has(draft.tmdbId)) continue;
      if (draft.year > 0 ? seenTitles.has(titleKey) : seenTitleOnly.has(titleOnly))
        continue;
      // Список записываем сразу в тайтл: после addMovie стор ещё не знает
      // новый id, и toggleMovieInList не находит его.
      const id = store.addMovie(
        {
          ...draft,
          listIds:
            attachToList && targetList
              ? [...new Set([...draft.listIds, targetList.id])]
              : [],
        },
        currentUser.id,
      );
      if (!id) continue;
      count += 1;
      if (draft.tmdbId) seenTmdb.add(draft.tmdbId);
      seenTitles.add(titleKey);
      seenTitleOnly.add(titleOnly);
    }
    if (count > 0) {
      setSheet(`sheet:${currentUser.id}`);
      setStatusOwnerId(currentUser.id);
      setView("table");
      toast(
        `Из Excel добавлено ${count} ${plural(
          count,
          "тайтл",
          "тайтла",
          "тайтлов",
        )} в ваш лист${targetList && attachToList ? ` и в «${targetList.title}»` : ""}`,
      );
    }
    return count;
  };

  const handleToggleListMember = (listId: string, userId: string) => {
    store.toggleListMember(listId, userId);
  };

  const handleToggleMovieList = (movieId: string, listId: string) => {
    const list = state.lists.find((item) => item.id === listId);
    if (!list) return;
    if (!canAddToListItems(currentUser, list)) {
      toast(
        "Это чужой список — добавлять и убирать тайтлы может только его владелец",
        "error",
      );
      return;
    }
    store.toggleMovieInList(movieId, listId);
  };

  // Коллекция — это поле collection у тайтлов. Добавляем и убираем только
  // свои тайтлы, чтобы не менять чужие листы.
  const findOwnDuplicate = (draft: MovieDraft): Movie | null => {
    const tmdbId = draft.tmdbId ?? null;
    const norm = normalizeTitle(draft.title);
    return (
      ownMovies.find((movie) => {
        if (tmdbId && movie.tmdbId) return movie.tmdbId === tmdbId;
        return (
          normalizeTitle(movie.title) === norm &&
          Number(movie.year) === Number(draft.year)
        );
      }) ?? null
    );
  };

  const isCatalogItemOnShelf = useCallback(
    (item: CatalogItem) =>
      ownMovies.some((movie) => {
        if (item.tmdbId && movie.tmdbId) return movie.tmdbId === item.tmdbId;
        return (
          normalizeTitle(movie.title) === normalizeTitle(item.title) &&
          Number(movie.year) === Number(item.year)
        );
      }),
    [ownMovies],
  );

  const handleAddCatalogMovie = (item: CatalogItem) => {
    if (currentUser.role === "reader") {
      toast("Читатель не может добавлять тайтлы", "error");
      return;
    }
    const draft = catalogItemToDraft(item);
    const duplicate = findOwnDuplicate(draft);
    if (duplicate) {
      toast(
        `«${duplicate.title}» уже есть в вашем листе — дубликат не добавлен`,
        "error",
      );
      return;
    }
    const id = store.addMovie(draft, currentUser.id);
    if (!id) {
      toast("Не удалось добавить тайтл — попробуйте ещё раз", "error");
      return;
    }
    toast(
      `«${item.title}» добавлен в «Хочу посмотреть». Полные данные подтянет «Обновить из TMDb» в карточке.`,
    );
    showOverlapNotice([
      { tmdbId: item.tmdbId, title: item.title, year: item.year },
    ]);
  };

  const handleAddRecommended = (movie: Movie) => {
    if (currentUser.role === "reader") {
      toast("Читатель не может добавлять тайтлы", "error");
      return;
    }
    const draft = recommendedToDraft(movie);
    const duplicate = findOwnDuplicate(draft);
    if (duplicate) {
      toast(
        `«${duplicate.title}» уже есть в вашем листе — дубликат не добавлен`,
        "error",
      );
      return;
    }
    const id = store.addMovie(draft, currentUser.id);
    if (!id) {
      toast("Не удалось добавить тайтл — попробуйте ещё раз", "error");
      return;
    }
    toast(
      `«${movie.title}» добавлен в «Хочу посмотреть» вместе с тегами и описанием.`,
    );
    showOverlapNotice([
      { tmdbId: movie.tmdbId, title: movie.title, year: movie.year },
    ]);
  };

  const handleApplyCollection = (
    name: string,
    ids: string[],
    originalName: string,
  ) => {
    const target = name.trim();
    const source = originalName.trim();
    if (!target) return;
    if (source && source.toLowerCase() !== target.toLowerCase()) {
      const clash = new Set(
        state.movies
          .filter((movie) => movie.createdBy === currentUser.id)
          .map((movie) => movie.collection.trim().toLowerCase())
          .filter(Boolean),
      );
      if (clash.has(target.toLowerCase())) {
        toast("Коллекция с таким названием уже есть у вас", "error");
        return;
      }
    }
    const picked = new Set(ids);
    const wasInTarget = new Set(
      state.movies
        .filter(
          (movie) =>
            movie.createdBy === currentUser.id &&
            movie.collection.trim().toLowerCase() === target.toLowerCase(),
        )
        .map((movie) => movie.id),
    );
    let removed = 0;
    let added = 0;
    for (const movie of ownMovies) {
      if (!canEditMovie(state, currentUser, movie)) continue;
      const current = movie.collection.trim();
      const wasInSource =
        source.length > 0 && current.toLowerCase() === source.toLowerCase();
      if (picked.has(movie.id)) {
        if (!wasInTarget.has(movie.id)) {
          store.updateMovie(movie.id, { collection: target });
          added += 1;
        }
      } else if (wasInSource) {
        store.updateMovie(movie.id, { collection: "" });
        removed += 1;
      }
    }
    setCollectionEditor(null);
    const renamed =
      source.length > 0 && source.toLowerCase() !== target.toLowerCase();
    if (renamed) {
      toast(`Коллекция «${source}» теперь называется «${target}»`);
      return;
    }
    if (added === 0 && removed === 0) {
      toast("Состав коллекции не изменился");
      return;
    }
    const parts: string[] = [];
    if (added > 0) parts.push(`добавлено ${added}`);
    if (removed > 0) parts.push(`убрано ${removed}`);
    toast(`Коллекция «${target}»: ${parts.join(", ")}`);
  };

  // Добавление всей коллекции TMDb: каждый черновик идёт в свой лист, статус
  // остаётся «Хочу посмотреть» — его человек меняет сам. Если часть уже есть
  // на полке, она не дублируется: к ней применяется коллекция.
  const handleAddCollection = (
    drafts: MovieDraft[],
    collectionName: string,
  ) => {
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const addedDrafts: MovieDraft[] = [];
    const seenTmdb = new Set(
      ownMovies
        .map((movie) => movie.tmdbId)
        .filter((id): id is number => typeof id === "number"),
    );
    const seenTitles = new Set(
      ownMovies.map((movie) => `${normalizeTitle(movie.title)}:${movie.year}`),
    );
    for (const draft of drafts) {
      const titleKey = `${normalizeTitle(draft.title)}:${draft.year}`;
      const existing = ownMovies.find((movie) => {
        if (draft.tmdbId && movie.tmdbId === draft.tmdbId) {
          if (draft.tmdbKind && movie.tmdbKind) {
            return movie.tmdbKind === draft.tmdbKind;
          }
          return true;
        }
        return (
          normalizeTitle(movie.title) === normalizeTitle(draft.title) &&
          (!movie.year || !draft.year || movie.year === draft.year)
        );
      });

      if (existing) {
        if (!canEditMovie(state, currentUser, existing)) {
          skipped += 1;
          continue;
        }
        const sameCollection =
          existing.collection.trim().toLowerCase() ===
          collectionName.trim().toLowerCase();
        if (!sameCollection) {
          store.updateMovie(
            existing.id,
            {
              collection: collectionName,
              collectionTmdbId: draft.collectionTmdbId ?? null,
            },
            { history: false },
          );
          updated += 1;
        } else {
          skipped += 1;
        }
        continue;
      }

      if (draft.tmdbId && seenTmdb.has(draft.tmdbId)) {
        skipped += 1;
        continue;
      }
      if (seenTitles.has(titleKey)) {
        skipped += 1;
        continue;
      }
      const id = store.addMovie(draft, currentUser.id);
      if (id) {
        added += 1;
        addedDrafts.push(draft);
        if (draft.tmdbId) seenTmdb.add(draft.tmdbId);
        seenTitles.add(titleKey);
      }
    }
    if (added === 0 && updated === 0) {
      toast(
        skipped > 0
          ? "Все тайтлы этой коллекции уже есть в вашем листе"
          : "Не удалось добавить тайтлы — проверьте права",
        "error",
      );
      return;
    }
    setSheet(`sheet:${currentUser.id}`);
    setView("table");
    setFiltersFor(`${currentUser.id}:sheet:${currentUser.id}`, {
      ...DEFAULT_FILTERS,
      collections: [collectionName],
    });
    const parts: string[] = [];
    if (added > 0) parts.push(`добавлено ${added}`);
    if (updated > 0) parts.push(`коллекция применена к ${updated}`);
    toast(
      `«${collectionName}»: ${parts.join(", ")}. Статус, оценку и заметки проставьте вручную.`,
    );
    if (addedDrafts.length > 0) showOverlapNotice(addedDrafts);
  };

  // «Обновить из TMDb»: сначала показываем предпросмотр «было → стало».
  // Обновляем только тайтлы текущего пользователя — чужие листы не трогаем.
  const openTmdbRefresh = () => {
    const targets = ownMovies.filter((movie) =>
      canEditMovie(state, currentUser, movie),
    );
    if (targets.length === 0) {
      toast("Нет своих тайтлов — обновлять нечего", "error");
      return;
    }
    setTmdbRefreshOpen(true);
  };

  const handleTmdbApply = (patches: TmdbPatch[]) => {
    // Один и тот же номер TMDb нельзя привязать к двум своим тайтлам.
    // Если такое всё же пришло, сохраняем остальные поля, а привязку
    // пропускаем и честно говорим об этом — вместо ошибки базы.
    const used = new Map<number, string>();
    for (const movie of ownMovies) {
      if (typeof movie.tmdbId === "number") used.set(movie.tmdbId, movie.id);
    }
    let conflicts = 0;
    for (const { movieId, patch } of patches) {
      let next = patch;
      if (typeof patch.tmdbId === "number") {
        const owner = used.get(patch.tmdbId);
        if (owner && owner !== movieId) {
          next = { ...patch };
          delete next.tmdbId;
          delete next.tmdbKind;
          conflicts += 1;
        } else {
          used.set(patch.tmdbId, movieId);
        }
      }
      if (Object.keys(next).length > 0) store.updateMovie(movieId, next);
    }
    if (conflicts > 0) {
      toast(
        "Часть привязок к TMDb пропущена: этот номер уже занят другим тайтлом на полке",
        "error",
      );
    }
  };

  const handleTmdbAddParts = (drafts: MovieDraft[]) => {
    for (const draft of drafts) {
      store.addMovie(draft, currentUser.id);
    }
  };

  const handleDeleteAccount = async () => {
    setConfirm(null);
    if (!store.deleteMyAccount) {
      toast("Удаление аккаунта доступно только в облачном режиме", "error");
      return;
    }
    const result = await store.deleteMyAccount();
    toast(
      result.error
        ? `Не удалось удалить аккаунт: ${result.error}`
        : "Аккаунт удалён. Все ваши тайтлы и доступы тоже удалены",
      result.error ? "error" : "success",
    );
  };

  const handleDeleteCollection = (name: string, ownerId: string) => {
    if (ownerId !== currentUser.id) {
      toast("Удалять можно только свои коллекции", "error");
      setConfirm(null);
      return;
    }
    const target = name.trim().toLowerCase();
    let count = 0;
    for (const movie of ownMovies) {
      if (!canEditMovie(state, currentUser, movie)) continue;
      if (movie.collection.trim().toLowerCase() !== target) continue;
      store.updateMovie(movie.id, { collection: "" });
      count += 1;
    }
    setConfirm(null);
    toast(
      count > 0
        ? `Коллекция «${name}» удалена, тайтлы остались на полке`
        : "В этой коллекции нет тайтлов, которые можно изменить",
    );
  };

  const openSheetShare = () => {
    setShareOwnerId(activeOwner.id);
  };

  const confirmCopy = (() => {
    if (!confirm) return null;
    if (confirm.kind === "movie") {
      return {
        title: "Удалить тайтл?",
        description: (
          <>
            «
            <strong className="font-semibold text-ink">
              {confirm.movie.title}
            </strong>
            » и вся история изменений этого тайтла исчезнут. Это действие
            нельзя отменить — в отличие от правок полей.
          </>
        ),
        confirmLabel: "Удалить тайтл",
        onConfirm: () => {
          store.deleteMovie(confirm.movie.id);
          if (detailId === confirm.movie.id) setDetailId(null);
          toast("Тайтл удалён");
        },
      };
    }
    if (confirm.kind === "bulk") {
      const count = confirm.ids.length;
      return {
        title: `Удалить ${count} ${plural(
          count,
          "тайтл",
          "тайтла",
          "тайтлов",
        )}?`,
        description:
          "Выбранные тайтлы и вся их история изменений исчезнут. Остальные тайтлы и списки останутся на полке. Это действие нельзя отменить.",
        confirmLabel: `Удалить ${count} ${plural(
          count,
          "тайтл",
          "тайтла",
          "тайтлов",
        )}`,
        onConfirm: () => {
          const removed = store.bulkDeleteMovies(confirm.ids);
          setDetailId(null);
          toast(
            removed > 0
              ? `Удалено ${removed} ${plural(
                  removed,
                  "тайтл",
                  "тайтла",
                  "тайтлов",
                )}`
              : "Эти тайтлы уже нельзя удалить",
          );
        },
      };
    }
    if (confirm.kind === "list") {
      return {
        title: "Удалить список?",
        description: (
          <>
            «
            <strong className="font-semibold text-ink">
              {confirm.list.title}
            </strong>
            » исчезнет из боковой панели. Сами тайтлы останутся на полке —
            только без этого списка.
          </>
        ),
        confirmLabel: "Удалить список",
        onConfirm: () => {
          store.deleteList(confirm.list.id);
          if (sheet === `list:${confirm.list.id}`) {
            setSheet(`sheet:${currentUser.id}`);
            setStatusOwnerId(currentUser.id);
          }
          toast("Список удалён");
        },
      };
    }
    if (confirm.kind === "collection") {
      return {
        title: "Удалить коллекцию?",
        description: (
          <>
            Название «
            <strong className="font-semibold text-ink">{confirm.name}</strong>»
            исчезнет у всех ваших тайтлов. Сами фильмы и сериалы останутся на
            полке — удаляется только объединение в коллекцию.
          </>
        ),
        confirmLabel: "Удалить коллекцию",
        onConfirm: () => handleDeleteCollection(confirm.name, currentUser.id),
      };
    }
    if (confirm.kind === "account") {
      return {
        title: "Удалить аккаунт навсегда?",
        description: (
          <>
            Аккаунт{" "}
            <strong className="font-semibold text-ink">{currentUser.name}</strong>{" "}
            и все ваши тайтлы, списки и доступы будут удалены из облака. Вернуться
            можно только по новому приглашению. Это действие нельзя отменить.
          </>
        ),
        confirmLabel: "Удалить аккаунт",
        onConfirm: () => void handleDeleteAccount(),
      };
    }
    return {
      title:
        store.mode === "demo" ? "Сбросить демо-данные?" : "Удалить свои данные?",
      description:
        store.mode === "demo"
          ? "Все изменения, добавленные тайтлы и списки будут заменены исходными демо-данными. Экспортировать текущую версию можно в настройках."
          : "Все ваши тайтлы, списки и свои типы будут удалены из облака. Листы и данные друзей останутся на месте. Экспортировать копию можно в настройках.",
      confirmLabel: "Сбросить всё",
      onConfirm: () => {
        void store.resetDemo();
        setSheet(`sheet:${currentUser.id}`);
        setStatusOwnerId(currentUser.id);
        setFiltersFor(`${currentUser.id}:sheet:${currentUser.id}`, DEFAULT_FILTERS);
        setSort(DEFAULT_SORT);
        setView("table");
        toast(
          store.mode === "demo"
            ? "Демо-данные восстановлены"
            : "Ваши данные удалены",
        );
      },
    };
  })();

  const sidebar = (onClose?: () => void) => (
    <Sidebar
      currentUser={currentUser}
      activeOwnerId={activeOwner.id}
      sheetUsers={sheetUsers}
      lists={visibleLists}
      counts={counts}
      statuses={activeStatuses}
      recommendationCount={newRecommendations.length}
      currentSheet={sheet}
      view={view}
      members={members}
      lockedOwnerIds={lockedOwnerIds}
      onSelectSheet={selectSheet}
      onSelectView={selectView}
      onAddList={handleCreateList}
      onOpenShare={openSheetShare}
      onOpenAccess={() => setAccessOpen(true)}
      onOpenCustomize={openCustomize}
      onOpenRecommendations={openRecommendationsInbox}
      onSwitchUser={store.switchUser}
      onClose={onClose}
      mode={store.mode}
      showOverlaps={settingsApi.settings.showOverlaps}
      overlapPeople={allOverlaps.length}
      onSignOut={store.signOut ? () => void store.signOut?.() : undefined}
    />
  );

  const accessBadge =
    !isUserSheet(sheet) || activeOwner.id === currentUser.id
      ? null
      : activeAccess === "grid-owner"
        ? "главный владелец"
        : activeAccess === "view"
          ? "тайтлы открыты"
          : activeAccess === "index"
            ? "только лист"
            : "нет доступа";

  return (
    <PosterSettingsContext.Provider value={settingsApi.settings.showPosters}>
      <div className="min-h-dvh">
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
        {sidebar()}
      </div>

      <div className="lg:pl-[276px]">
        <Topbar
          title={pageMeta.title}
          query={filters.query}
          currentUser={currentUser}
          users={users}
          canAdd={canAdd}
          addHint={
            currentUser.role === "reader"
              ? "Читатель не может добавлять тайтлы"
              : sheetLocked
                ? "Доступ к тайтлам этого листа не выдан"
                : "Добавлять можно только в свои листы и списки"
          }
          addLabel={view === "table" && isListSheet(sheet) ? "В список" : undefined}
          onQueryChange={(query) => setFilters((prev) => ({ ...prev, query }))}
          onAddMovie={openAddForm}
          onOpenMenu={() => setMobileOpen(true)}
          onOpenCustomize={openCustomize}
          onOpenShare={openSheetShare}
          onOpenTeam={() => {
            setCustomizeOpen(false);
            setShareOwnerId(null);
            setTeamOpen(true);
          }}
          onSwitchUser={(userId) => store.switchUser(userId)}
          mode={store.mode}
          onSignOut={store.signOut ? () => void store.signOut?.() : undefined}
          onDeleteAccount={
            store.deleteMyAccount ? () => setConfirm({ kind: "account" }) : undefined
          }
          onOpenEmail={
            store.changeEmail
              ? () =>
                  setEmailTarget({
                    id: currentUser.id,
                    name: currentUser.name,
                    email: currentUser.email,
                  })
              : undefined
          }
          onOpenUsername={
            store.changeUsername
              ? () =>
                  setUsernameTarget({
                    id: currentUser.id,
                    name: currentUser.name,
                    username: currentUser.username,
                  })
              : undefined
          }
          onRefreshTmdb={openTmdbRefresh}
          isOnline={store.isOnline ?? true}
          pendingCount={store.pendingCount ?? 0}
          syncing={store.syncing ?? false}
          onOpenQueue={() => setSyncOpen(true)}
          onSync={
            store.syncPending ? () => void store.syncPending?.() : undefined
          }
        />

        <main className="mx-auto w-full max-w-[1560px] px-3 pb-14 pt-5 sm:px-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-faint">
                <span className="rounded-full border border-accent/20 bg-accent-soft px-1.5 py-0.5 text-accent">
                  {store.mode === "demo" ? "демо" : "облако"}
                </span>
                <span>
                  {view === "table"
                    ? "Лист"
                    : view === "stats"
                      ? "Аналитика"
                      : view === "activity"
                        ? "Лента"
                        : view === "guide"
                          ? "Инструкция"
                          : view === "catalog"
                            ? "Каталог"
                            : view === "recommendations"
                                ? "Рекомендации"
                                : view === "notes"
                                  ? "Заметки"
                                  : view === "overlaps"
                                    ? "Совпадения"
                                    : view === "continue"
                                      ? "Продолжить"
                                      : "Списки и коллекции"}
                </span>
                <span className="text-line-strong">·</span>
                <span className="normal-case tracking-normal">
                  {roleLabel(currentUser.role)}
                </span>
                {accessBadge && (
                  <Badge tone="neutral" className="normal-case tracking-normal">
                    {accessBadge}
                  </Badge>
                )}
              </div>
              <h1 className="mt-1.5 font-display text-[24px] font-medium leading-tight tracking-[-0.035em] text-ink sm:text-[30px]">
                {pageMeta.title}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {!sheetLocked &&
                  view !== "catalog" &&
                  view !== "recommendations" && (
                  <Badge tone="neutral">
                    {sheetMovies.length}{" "}
                    {plural(
                      sheetMovies.length,
                      "тайтл",
                      "тайтла",
                      "тайтлов",
                    )}
                  </Badge>
                )}
                {view === "table" && !sheetLocked && hasActiveFilters && (
                  <Badge tone="accent">
                    показано {visibleMovies.length}
                  </Badge>
                )}
                {view === "table" && !sheetLocked && !isListSheet(sheet) && (
                  <Badge tone="neutral">
                    {activeOwner.id === currentUser.id
                      ? "мой лист"
                      : `лист ${activeOwner.name}`}
                  </Badge>
                )}
                {view === "table" && !sheetLocked && (
                  <span className="text-[10px] text-faint">
                    обновлено {latestUpdate}
                  </span>
                )}
                {view === "lists" && (
                  <Badge tone="neutral">
                    {visibleLists.length}{" "}
                    {plural(visibleLists.length, "список", "списка", "списков")}
                  </Badge>
                )}
              </div>
              <p className="mt-1.5 max-w-2xl text-[11.5px] leading-relaxed text-muted sm:text-[12px]">
                {pageMeta.description}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {settingsApi.settings.showOverlaps &&
                view !== "guide" &&
                view !== "activity" &&
                view !== "notes" &&
                view !== "continue" &&
                view !== "catalog" &&
                view !== "recommendations" && (
                  <Button variant="secondary" size="sm" onClick={openOverlaps}>
                    <Sparkles className="h-3.5 w-3.5" />
                    Совпадения
                  </Button>
                )}
              {view === "lists" ? (
                currentUser.role === "reader" ? (
                  <Badge tone="neutral">только просмотр</Badge>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCollectionAddOpen(true)}
                    >
                      <Layers3 className="h-3.5 w-3.5" />
                      Добавить коллекцию
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleCreateList}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Создать список
                    </Button>
                  </>
                )
              ) : view === "activity" ||
                view === "guide" ||
                view === "continue" ||
                view === "catalog" ||
                view === "recommendations" ? null : (
                <Button variant="outline" size="sm" onClick={openSheetShare}>
                  <UsersRound className="h-3.5 w-3.5" />
                  Доступ к листу
                </Button>
              )}
            </div>
          </div>

          <div key={`${view}-${sheet}-${currentUser.id}`} className="animate-fade-in">
            {store.creditsWarning && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#e8b45a]/40 bg-[#e8b45a]/10 px-3 py-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#e8b45a]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-ink">
                    В базе не хватает новых полей
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                    Часть новых полей — общие списки, права на коллекции, ссылки
                    TMDb, почта участников и удаление непринятых аккаунтов —
                    сохраняются только в этом браузере. Откройте Supabase → SQL
                    Editor и выполните файл{" "}
                    <code className="rounded bg-surface px-1">
                      supabase/migration-v3.sql
                    </code>
                    , затем обновите страницу.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={store.dismissCreditsWarning}
                  className="shrink-0 rounded-md p-1 text-faint transition hover:bg-surface hover:text-ink"
                  aria-label="Скрыть предупреждение"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {store.dataError && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-negative/40 bg-negative/5 px-3 py-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-negative" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-ink">
                    Операция не сохранилась в базе
                  </p>
                  <p className="mt-0.5 break-words text-[10.5px] leading-relaxed text-muted">
                    {store.dataError}
                  </p>
                </div>
              </div>
            )}
            {view === "table" && sheetLocked && (
              <div className="overflow-hidden rounded-2xl border border-line bg-surface p-8 text-center shadow-soft sm:p-12">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/20 bg-accent-soft text-accent">
                  <LockKeyhole className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-[18px] font-medium tracking-[-0.02em] text-ink">
                  Названия тайтлов скрыты
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-[11.5px] leading-relaxed text-muted">
                  {isListSheet(sheet)
                    ? "Этот список закрыт. Попросите владельца добавить вас в список — доступ к списку и доступ к названиям тайтлов настраиваются отдельно."
                    : `Вы видите, что у ${activeOwner.name} есть личный лист, но владелец открыл только его название. Тайтлы закрыты — доступ к ним выдаёт главный владелец полки.`}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="primary"
                    onClick={() => selectSheet(`sheet:${currentUser.id}`)}
                  >
                    Мой лист
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      toast(
                        `Доступ к чужим тайтлам выдаёт главный владелец полки. В демо переключитесь на него и откройте «Доступ к листу».`,
                      )
                    }
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Попросить доступ
                  </Button>
                </div>
              </div>
            )}

            {view === "table" && !sheetLocked && (
              <>
                <FilterBar
                  filters={filters}
                  movies={sheetMovies}
                  shownCount={visibleMovies.length}
                  types={sheetTypes}
                  statuses={activeStatuses}
                  sort={sort}
                  onChange={(patch) =>
                    setFilters((prev) => ({ ...prev, ...patch }))
                  }
                  onSortChange={setSort}
                  onReset={() => setFilters(DEFAULT_FILTERS)}
                />
                <MovieTable
                  movies={visibleMovies}
                  lists={visibleLists}
                  historyByMovie={historyByMovie}
                  settings={settingsApi.settings}
                  sort={sort}
                  types={sheetTypes}
                  users={users}
                  statuses={activeStatuses}
                  hasActiveFilters={hasActiveFilters}
                  canEdit={canEditActiveSheet}
                  canEditMovie={(movie) =>
                    canEditMovie(state, currentUser, movie)
                  }
                  canCopy={canCopyActiveSheet}
                  onBulkCopy={handleBulkCopy}
                  listKey={`${sheet}|${sort.key}|${sort.dir}|${JSON.stringify(filters)}`}
                  onSortChange={setSort}
                  onOpenMovie={openMovie}
                  onEditMovie={editMovie}
                  onDeleteMovie={requestDeleteMovie}
                  onUpdateMovie={(id, patch) => store.updateMovie(id, patch)}
                  onRevertHistory={handleRevert}
                  onBulkUpdate={handleBulkUpdate}
                  onBulkDelete={requestBulkDelete}
                  onBulkAddToList={handleBulkAddToList}
                  onBulkRecommend={onOwnSheet ? handleBulkRecommend : undefined}
                  onAddMovie={openAddForm}
                  addLabel={
                    isListSheet(sheet) ? "Добавить из моего листа" : undefined
                  }
                  onColumnResize={settingsApi.setColumnWidth}
                  onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                  onLayoutChange={(layout) =>
                    settingsApi.updateSettings({ layout })
                  }
                />
              </>
            )}

            {view === "stats" && (
              <StatsView
                movies={sheetLocked ? [] : sheetMovies}
                history={state.history}
                types={allTypes}
                statuses={activeStatuses}
                ownerName={activeOwner.name}
                canAdd={canAdd}
                onOpenMovie={openMovie}
                onAddMovie={openAddForm}
              />
            )}

            {view === "lists" && (
              <ListsView
                lists={visibleLists}
                movies={allVisibleMovies}
                users={visibleUsers}
                currentUser={currentUser}
                statuses={activeStatuses}
                onOpenList={(listId) => selectSheet(`list:${listId}`)}
                onCreateList={handleCreateList}
                onEditList={(list) => setListForm({ mode: "edit", list })}
                onDeleteList={(list) => setConfirm({ kind: "list", list })}
                onShareList={(list) => setShareListId(list.id)}
                onAddItems={openAddToList}
                onCreateCollection={() =>
                  setCollectionEditor({ mode: "create" })
                }
                onOpenCollection={(name, ownerId) => {
                  selectSheet(`sheet:${ownerId}`);
                  setFiltersFor(`${currentUser.id}:sheet:${ownerId}`, {
                    ...DEFAULT_FILTERS,
                    collections: [name],
                  });
                  setView("table");
                }}
                onCopyCollection={(name, ownerId) => {
                  if (currentUser.role === "reader") {
                    toast("Читатель не может добавлять тайтлы", "error");
                    return;
                  }
                  const parts = allVisibleMovies.filter(
                    (movie) =>
                      movie.createdBy === ownerId &&
                      movie.collection.trim().toLowerCase() ===
                        name.trim().toLowerCase(),
                  );
                  if (parts.length === 0) {
                    toast("В этой коллекции нет доступных тайтлов", "error");
                    return;
                  }
                  const first = [...parts].sort((a, b) => a.year - b.year)[0];
                  setCopyMovieId(first.id);
                }}
                onEditCollection={(name, ownerId) => {
                  if (ownerId !== currentUser.id) {
                    toast("Менять можно только свои коллекции", "error");
                    return;
                  }
                  setCollectionEditor({ mode: "edit", name });
                }}
                onDeleteCollection={(name, ownerId) => {
                  if (ownerId !== currentUser.id) {
                    toast("Удалять можно только свои коллекции", "error");
                    return;
                  }
                  setConfirm({ kind: "collection", name });
                }}
                onOpenSheet={(status) => selectSheet(status)}
                onOpenSheetShare={openSheetShare}
              />
            )}

            {view === "activity" && (
              <ActivityView
                movies={allVisibleMovies}
                history={feedHistory}
                users={visibleUsers}
                types={allTypes}
                currentUserId={currentUser.id}
                canDeleteHistory={currentUser.role === "owner"}
                onDeleteHistoryRange={store.deleteHistoryRange}
                onOpenMovie={openMovie}
              />
            )}

            {view === "guide" && <GuideView mode={store.mode} />}

            {view === "catalog" && (
              <CatalogView
                canAdd={currentUser.role !== "reader"}
                isOnShelf={isCatalogItemOnShelf}
                onAdd={handleAddCatalogMovie}
              />
            )}

            {view === "recommendations" && (
              <RecommendationsView
                movies={allVisibleMovies}
                users={visibleUsers}
                currentUserId={currentUser.id}
                canAdd={currentUser.role !== "reader"}
                onAdd={handleAddRecommended}
              />
            )}

            {view === "notes" && (
              <NotesView
                userId={currentUser.id}
                cloud={store.mode === "cloud"}
                loadNote={store.loadNote}
                saveNote={store.saveNote}
              />
            )}

            {view === "overlaps" && (
              <OverlapsView groups={allOverlaps} types={allTypes} />
            )}

            {view === "continue" && (
              <ContinueView
                movies={ownMovies}
                statuses={ownStatuses}
                editable={(movie) => canEditMovie(state, currentUser, movie)}
                onOpenMovie={openMovie}
                onPlay={(movie) => {
                  setDetailId(null);
                  // Возвращаемся туда, где смотрели: в обычный плеер или в
                  // ту же комнату wparty, а не всегда в Rutube.
                  setTheater({
                    movieId: movie.id,
                    wpartyUrl: movie.wpartyUrl ?? null,
                    autoplayTab:
                      movie.watchMode === "wparty" ? "wparty" : "player",
                  });
                }}
                onStopTracking={(movie) =>
                  // Убираем из «Продолжить просмотр» только отметку места;
                  // сохранённая комната wparty и ссылка на видео остаются.
                  store.updateMovie(movie.id, {
                    watchSeason: null,
                    watchEpisode: null,
                    watchMinute: null,
                    watchedAt: null,
                  })
                }
              />
            )}
          </div>

          <footer className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-line pt-4 text-[9.5px] text-faint sm:flex-row sm:items-center">
            <span className="flex items-center gap-1.5">
              <Clapperboard className="h-3 w-3 text-accent" />
              {store.mode === "demo"
                ? `КиноПолка · демо-версия · ${state.movies.length} тайтлов в локальной базе`
                : `КиноПолка · облако Supabase · ${state.movies.length} тайтлов`}
            </span>
            <span className="flex items-center gap-3">
              <button
                type="button"
                onClick={openCustomize}
                className="font-medium transition hover:text-ink"
              >
                Настройки
              </button>
              <span className="text-line-strong">·</span>
              <span>данные в браузере</span>
            </span>
          </footer>
        </main>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-[55] lg:hidden">
          <div
            className="animate-fade-in absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="animate-slide-left relative h-full w-[276px] shadow-pop">
            {sidebar(() => setMobileOpen(false))}
          </div>
        </div>
      )}

      {detailMovie && (
        <MovieDrawer
          movie={detailMovie}
          lists={manageableLists}
          history={state.history}
          users={users}
          customTypes={sheetTypes}
          statuses={detailStatuses}
          collectionMovies={allVisibleMovies}
          editable={detailEditable}
          onClose={() => setDetailId(null)}
          onEdit={editMovie}
          onDelete={requestDeleteMovie}
          onCopy={
            currentUser.role !== "reader" &&
            detailMovie.createdBy !== currentUser.id
              ? (movie) => setCopyMovieId(movie.id)
              : undefined
          }
          onRecommend={
            onOwnSheet
              ? (movie) => {
                  if (movie.createdBy !== currentUser.id || movie.listOnly) {
                    toast(
                      "Советовать можно только тайтлы со своего листа",
                      "error",
                    );
                    return;
                  }
                  setRecommendIds([movie.id]);
                }
              : undefined
          }
          onOpenTheater={(options) => {
          setDetailId(null);
          setTheater({
            movieId: detailMovie.id,
            wpartyUrl: options?.wpartyUrl ?? null,
            // Если режим не задан явно — театр сам решит по watchMode
            // (после сохранения в wparty «Продолжить» откроет ту же вкладку).
            autoplayTab:
              options?.autoplayTab ??
              (options?.wpartyUrl ? "wparty" : undefined),
          });
        }}
        onUpdate={(id, patch) => store.updateMovie(id, patch)}
          onRevert={handleRevert}
          onToggleList={handleToggleMovieList}
        />
      )}

      {theater && (
        <WatchTheater
          target={{
            movie: state.movies.find((item) => item.id === theater.movieId) ?? null!,
            wpartyUrl: theater.wpartyUrl ?? null,
            autoplayTab: theater.autoplayTab,
            startMini: theater.startMini,
          }}
          statuses={ownStatuses}
          editable={Boolean(
            state.movies.find((item) => item.id === theater.movieId) &&
              canEditMovie(
                state,
                currentUser,
                state.movies.find((item) => item.id === theater.movieId)!,
              ),
          )}
          onClose={() => setTheater(null)}
          onUpdate={(id, patch) => store.updateMovie(id, patch)}
          onProgress={(id, patch) =>
            store.updateMovie(id, patch, { history: false })
          }
          onMiniChange={(mini) =>
            setTheater((prev) => (prev ? { ...prev, startMini: mini } : prev))
          }
          history={state.history.filter(
            (entry) => entry.movieId === theater.movieId,
          )}
          onRevert={handleRevert}
        />
      )}

      {formState && (
        <MovieModal
          key={
            formState.mode === "edit" && formState.movie
              ? `edit-${formState.movie.id}`
              : "create"
          }
          open
          mode={formState.mode}
          movie={formState.movie}
          lists={manageableLists}
          allMovies={allVisibleMovies}
          editablePartIds={allVisibleMovies
            .filter((movie) => canEditMovie(state, currentUser, movie))
            .map((movie) => movie.id)}
          customTypes={state.customTypes}
          statuses={ownStatuses}
          existingTitles={ownMovies
            .filter((movie) => movie.id !== formState.movie?.id)
            .map((movie) => movie.title)}
          existingMovieKeys={ownMovies
            .filter((movie) => movie.id !== formState.movie?.id)
            .map((movie) => `${normalizeTitle(movie.title)}:${movie.year}`)}
          existingTmdbIds={ownMovies
            .filter((movie) => movie.id !== formState.movie?.id)
            .map((movie) => movie.tmdbId)
            .filter((id): id is number => typeof id === "number")}
          defaultStatus={addDefaultStatus}
          currentUserId={currentUser.id}
          onClose={() => {
            setPendingListId(null);
            setFormState(null);
          }}
          onSubmit={handleSubmitMovie}
          onCreateType={store.addCustomType}
          onDeleteType={store.deleteCustomType}
          onQuickSave={
            formState.mode === "edit" && formState.movie
              ? (patch) => store.updateMovie(formState.movie!.id, patch)
              : undefined
          }
          onOpenTheater={
            formState.mode === "edit" && formState.movie
              ? (options) => {
                  setFormState(null);
                  setTheater({
                    movieId: formState.movie!.id,
                    wpartyUrl: options?.wpartyUrl ?? null,
                    autoplayTab: options?.autoplayTab,
                  });
                }
              : undefined
          }
          onDelete={
            formState.mode === "edit" && formState.movie
              ? () => {
                  const movie = formState.movie;
                  setFormState(null);
                  if (movie) setConfirm({ kind: "movie", movie });
                }
              : undefined
          }
        />
      )}

      {listForm && (
        <ListModal
          open
          list={listForm.mode === "edit" ? listForm.list : null}
          users={users}
          currentUserId={currentUser.id}
          onClose={() => setListForm(null)}
          onSubmit={handleSubmitList}
        />
      )}

      {listPickerList && (
        <ListPickerModal
          key={listPickerList.id}
          open
          list={listPickerList}
          movies={listPickerMovies}
          customTypes={state.customTypes}
          onClose={() => setListPickerId(null)}
          onAdd={handleAddPickedMovies}
          onCreateNew={() => {
            const list = listPickerList;
            setListPickerId(null);
            if (list) setPendingListId(list.id);
            setFormState({ mode: "add" });
            setView("table");
          }}
        />
      )}

      {excelOpen && (
        <ExcelImportModal
          open
          onClose={() => setExcelOpen(false)}
          customTypes={state.customTypes}
          existingTitles={allVisibleMovies.map((movie) => movie.title)}
          existingMovieKeys={allVisibleMovies.map(
            (movie) => `${normalizeTitle(movie.title)}:${movie.year}`,
          )}
          lists={manageableLists.filter(
            (list) => list.ownerId === currentUser.id,
          )}
          onImport={handleExcelImport}
        />
      )}

      {animeOpen && (
        <AnimeImportModal
          open
          onClose={() => setAnimeOpen(false)}
          existingTmdbIds={allVisibleMovies
            .map((movie) => movie.tmdbId)
            .filter((id): id is number => typeof id === "number")}
          onImport={handleExcelImport}
        />
      )}

      {collectionEditor && (
        <CollectionPickerModal
          key={
            collectionEditor.mode === "edit"
              ? `edit-${collectionEditor.name}`
              : "create"
          }
          open
          initialName={
            collectionEditor.mode === "edit" ? collectionEditor.name : ""
          }
          movies={ownMovies}
          customTypes={state.customTypes}
          existingNames={Array.from(
            new Set(
              ownMovies
                .map((movie) => movie.collection.trim())
                .filter(Boolean),
            ),
          )}
          onClose={() => setCollectionEditor(null)}
          onApply={(name, ids, originalName) =>
            handleApplyCollection(name, ids, originalName)
          }
        />
      )}

      {collectionAddOpen && (
        <CollectionAddModal
          open
          onClose={() => setCollectionAddOpen(false)}
          onAdd={handleAddCollection}
          existingTitles={ownMovies.map((movie) => movie.title)}
          existingMovieKeys={ownMovies.map(
            (movie) => `${normalizeTitle(movie.title)}:${movie.year}`,
          )}
          existingTmdbKeys={ownMovies
            .filter(
              (movie): movie is typeof movie & { tmdbId: number } =>
                typeof movie.tmdbId === "number",
            )
            .map((movie) => {
              const kind =
                movie.tmdbKind === "movie" || movie.tmdbKind === "tv"
                  ? movie.tmdbKind
                  : movie.seasonsTotal || movie.episodesTotal
                    ? "tv"
                    : "movie";
              return `${kind}-${movie.tmdbId}`;
            })}
        />
      )}

      {syncOpen && (
        <SyncModal
          open
          onClose={() => setSyncOpen(false)}
          items={store.pendingItems ?? []}
          syncing={store.syncing ?? false}
          isOnline={store.isOnline ?? true}
          onSyncAll={() => {
            void store.syncPending?.();
          }}
          onDiscard={(id) => store.discardPending?.(id)}
          onApplyDraft={(id, draft) => store.updatePendingDraft?.(id, draft)}
        />
      )}

      <CustomizePanel
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        settings={settingsApi.settings}
        onUpdate={settingsApi.updateSettings}
        onToggleColumn={settingsApi.toggleColumn}
        onMoveColumn={settingsApi.moveColumn}
        onResetColumnOrder={() => {
          settingsApi.resetColumnOrder();
          toast("Порядок столбцов возвращён к исходному");
        }}
        onResetSettings={() => {
          settingsApi.resetSettings();
          toast("Оформление сброшено к исходному");
        }}
        onExport={handleExport}
        onExportCsv={handleExportCsv}
        onImport={handleImport}
        onOpenExcel={() => {
          setCustomizeOpen(false);
          setExcelOpen(true);
        }}
        onOpenAnimeImport={() => {
          setCustomizeOpen(false);
          setAnimeOpen(true);
        }}
        onShowLoginCode={() => setCodeModalOpen(true)}
        onRequestResetDemo={() => setConfirm({ kind: "reset" })}
        onResetColumnWidths={() => {
          settingsApi.resetColumnWidths();
          toast("Ширина столбцов возвращена к исходной");
        }}
        dbUsage={dbUsage}
        dbUsageBusy={dbUsageBusy}
        onRefreshDbUsage={() => void loadDbUsage()}
        loginCode={store.loginCode ?? null}
        loginCodeBusy={store.loginCodeBusy}
        onRegenerateLoginCode={
          store.regenerateLoginCode
            ? () => {
                void store.regenerateLoginCode?.().then((result) => {
                  if (result?.error) toast(result.error, "error");
                  else if (result?.code) toast("Новый код входа создан");
                });
              }
            : undefined
        }
        mode={store.mode}
        statuses={ownStatuses}
        canManageStatuses={currentUser.role !== "reader"}
        onAddStatus={store.addStatus}
        onUpdateStatus={store.updateStatus}
        onDeleteStatus={store.deleteStatus}
        onMoveStatus={store.moveStatus}
      />

      <RecommendModal
        open={recommendMovies.length > 0}
        movies={recommendMovies}
        friends={recommendFriends}
        alreadyHad={recommendOwned}
        onClose={() => setRecommendIds([])}
        onSend={(userIds, comment) => {
          if (recommendMovies.length > 0) {
            handleSendRecommendation(recommendMovies, userIds, comment);
          }
        }}
      />

      <RecommendationsInbox
        open={inboxOpen}
        items={incomingRecommendations}
        outgoing={outgoingRecommendations}
        users={visibleUsers}
        canAdd={currentUser.role !== "reader"}
        isOnShelf={(item) =>
          state.movies.some(
            (movie) =>
              movie.createdBy === currentUser.id &&
              ((item.tmdbId && movie.tmdbId === item.tmdbId) ||
                sameMovieTitle(movie, item)),
          )
        }
        currentUserId={currentUser.id}
        onClose={() => {
          markRecommendationsSeen(incomingRecommendations);
          setInboxOpen(false);
        }}
        onRespond={(id, status) => {
          void store.respondRecommendation(id, status);
        }}
        onAdd={handleAddRecommendation}
        onDelete={(id) => void store.deleteRecommendation(id)}
        onCancel={(id) => {
          if (
            window.confirm(
              "Отменить совет? Он исчезнет у вас и у получателя.",
            )
          ) {
            void store.deleteRecommendation(id);
          }
        }}
      />

      {shareOwner && (
        <ShareModal
          open
          onClose={() => setShareOwnerId(null)}
          sheetOwner={shareOwner}
          sheetTitle={`Лист · ${shareOwner.name}`}
          inviteLink={inviteLink}
          viewer={currentUser}
          grants={shareGrants}
          canManage={
            currentUser.role === "owner" || shareOwner.id === currentUser.id
          }
          onChangeGrant={(userId, patch) =>
            handleChangeGrant(shareOwner.id, userId, patch)
          }
          users={users}
          mode={store.mode}
          canInvite={currentUser.role === "owner"}
          invites={store.invites}
          createInvite={store.createInvite}
          removeInvite={store.removeInvite}
        />
      )}

      {teamOpen && (
        <TeamModal
          open
          onClose={() => setTeamOpen(false)}
          users={users}
          pendingUsers={store.pendingUsers ?? []}
          currentUser={currentUser}
          mode={store.mode}
          lastError={store.dataError}
          onSetRole={(userId, role) => store.setUserRole(userId, role)}
          onRename={(userId, name) => store.renameUser(userId, name)}
          onDelete={(userId) => store.deleteUser(userId)}
          onChangeEmail={
            store.changeEmail
              ? (user) =>
                  setEmailTarget({
                    id: user.id,
                    name: user.name,
                    email: user.email,
                  })
              : undefined
          }
          joinRequests={store.joinRequests ?? []}
          onCleanupPending={
            store.cleanupPendingUsers
              ? () => store.cleanupPendingUsers?.() ?? Promise.resolve(0)
              : undefined
          }
        />
      )}

      {copyMovie && (
        <CopyMovieModal
          open
          onClose={() => setCopyMovieId(null)}
          movie={copyMovie}
          types={allTypes}
          collectionParts={copyCollectionParts}
          onCopy={handleCopyMovie}
        />
      )}

      <OverlapsModal
        open={overlapsOpen}
        onClose={() => setOverlapsOpen(false)}
        groups={overlapGroups}
        types={allTypes}
        focus={overlapFocus}
      />

      <LoginCodeModal
        open={codeModalOpen}
        onClose={closeCodeModal}
        code={store.loginCode ?? null}
        busy={store.loginCodeBusy}
        onRegenerate={
          store.regenerateLoginCode
            ? () => {
                void store.regenerateLoginCode?.().then((result) => {
                  if (result?.error) toast(result.error, "error");
                  else if (result?.code) toast("Новый код входа создан");
                });
              }
            : undefined
        }
      />

      {emailTarget && store.changeEmail && (
        <EmailModal
          open
          onClose={() => setEmailTarget(null)}
          currentEmail={emailTarget.email}
          targetName={
            emailTarget.id === currentUser.id ? undefined : emailTarget.name
          }
          onSubmit={(email) => store.changeEmail!(emailTarget.id, email)}
        />
      )}

      {usernameTarget && store.changeUsername && (
        <UsernameModal
          open
          onClose={() => setUsernameTarget(null)}
          currentUsername={usernameTarget.username}
          targetName={
            usernameTarget.id === currentUser.id
              ? undefined
              : usernameTarget.name
          }
          onSubmit={(username) =>
            store.changeUsername!(usernameTarget.id, username)
          }
        />
      )}

      <ListShareModal
        open={Boolean(shareList)}
        onClose={() => setShareListId(null)}
        list={shareList}
        owner={
          visibleUsers.find((user) => user.id === shareList?.ownerId) ??
          currentUser
        }
        users={visibleUsers}
        currentUser={currentUser}
        canManage={Boolean(
          shareList && canManageList(currentUser, shareList),
        )}
        onToggleMember={(userId) => {
          if (shareList) handleToggleListMember(shareList.id, userId);
        }}
        onSetEditor={(userId, canEdit) => {
          if (shareList) store.setListEditor(shareList.id, userId, canEdit);
        }}
        onShare={store.shareList}
        onMakePrivate={store.makeListPrivate}
      />

      {accessOpen && (
        <AccessModal
          open
          onClose={() => setAccessOpen(false)}
          state={state}
          users={visibleUsers}
          currentUser={currentUser}
          onChangeGrant={handleChangeGrant}
        />
      )}

      <TmdbRefreshModal
        open={tmdbRefreshOpen}
        onClose={() => setTmdbRefreshOpen(false)}
        movies={ownMovies.filter((movie) =>
          canEditMovie(state, currentUser, movie),
        )}
        allOwnMovies={ownMovies}
        blacklist={store.blacklist}
        currentUserId={currentUser.id}
        ownerName={currentUser.name}
        onApply={handleTmdbApply}
        onAddParts={handleTmdbAddParts}
        onBlacklist={store.blacklistTmdb}
        onUnblacklist={store.unblacklistTmdb}
        onToast={toast}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirmCopy?.title ?? ""}
        description={confirmCopy?.description ?? ""}
        confirmLabel={confirmCopy?.confirmLabel}
        onConfirm={() => confirmCopy?.onConfirm()}
        onClose={() => setConfirm(null)}
      />
      </div>
    </PosterSettingsContext.Provider>
  );
}
