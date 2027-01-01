"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Check,
  ChevronDown,
  Film,
  Layers3,
  Link2,
  ListPlus,
  Loader2,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import {
  EMPTY_TMDB_FILTERS,
  countTmdbFilters,
  hasTmdbFilters,
  tmdbDiscoverUrl,
  type TmdbFilterState,
} from "@/lib/tmdb-filters";
import { TmdbFilters } from "./tmdb-filters";
import { normalizeWatchUrl } from "@/lib/watch-source";
import { WatchPlayer } from "./watch-player";
import {
  DEFAULT_TYPES,
  GENRES,
  STATUS_OPTIONS,
} from "@/lib/constants";
import { optionsFromDefs, isWatchedStatus } from "@/lib/statuses";
import { DEMO_CATALOG } from "@/lib/demo-data";
import type { TmdbSearchItem } from "@/lib/tmdb";
import { pickBestTmdbMatch } from "@/lib/tmdb-match";
import {
  addRewatch,
  normalizeRewatches,
  removeRewatch,
  updateRewatch,
} from "@/lib/rewatches";
import type {
  CastMember,
  ListDef,
  MediaType,
  Movie,
  MovieDraft,
  SeasonInfo,
  StatusDef,
  TypeDef,
  WatchStatus,
} from "@/lib/types";
import {
  cn,
  episodesInSeason,
  formatRuntime,
  isVoiceCast,
  matchesSmartQuery,
  normalizeTitle,
  parseTrailerKey,
  plural,
  trailerEmbedUrl,
  typeLabel,
} from "@/lib/utils";
import { Poster, type PosterData } from "./poster";
import { CastLightbox } from "./cast-lightbox";
import { PosterLightbox } from "./poster-lightbox";
import { Badge, Button, Modal, ProgressBar, Switch } from "./ui";

export type MovieFormMode = "add" | "edit";

export interface MovieSubmitOptions {
  watchedPartIds?: string[];
}

function draftFromMovie(
  movie?: Movie,
  defaultStatus: WatchStatus = "want",
): MovieDraft {
  if (movie) {
    // Старые записи могли сохранить статус «Просмотрено» с частичным
    // прогрессом. Показываем шкалу заполненной: статус главнее, и тогда
    // «Отменить сезон» работает от конца сериала.
    const watched =
      movie.status === "watched" ||
      movie.status === "watched_continue" ||
      movie.status === "rewatch";
    const totalSeasons = Math.max(
      1,
      (movie.seasonEpisodes?.length ?? 0) || movie.seasonsTotal || 1,
    );
    const lastEpisodes = episodesInSeason(movie, totalSeasons);
    const keepProgress =
      !watched ||
      !movie.trackEpisodes ||
      ((movie.seasonCurrent ?? 1) >= totalSeasons &&
        (movie.episodeCurrent ?? 0) >= lastEpisodes);
    return {
      tmdbId: movie.tmdbId,
      tmdbKind: movie.tmdbKind ?? null,
      title: movie.title,
      originalTitle: movie.originalTitle,
      type: movie.type,
      status: movie.status,
      year: movie.year,
      genres: [...movie.genres],
      country: movie.country,
      companies: [...movie.companies],
      tags: [...(movie.tags ?? [])],
      description: movie.description,
      posterUrl: movie.posterUrl,
      directors: [...movie.directors],
      actors: [...movie.actors],
      cast: [...(movie.cast ?? [])],
      ageRating: movie.ageRating,
      recommended: movie.recommended,
      durationMin: movie.durationMin,
      seasonsTotal: movie.seasonsTotal,
      seasonCurrent: keepProgress ? movie.seasonCurrent : totalSeasons,
      episodesTotal: movie.episodesTotal,
      episodeDurationMin: movie.episodeDurationMin,
      episodeCurrent: keepProgress ? movie.episodeCurrent : lastEpisodes,
      trackEpisodes: movie.trackEpisodes ?? false,
      seasonEpisodes: movie.seasonEpisodes ?? [],
      rating: movie.rating,
      comment: movie.comment,
      startDate: movie.startDate,
      endDate: movie.endDate,
      rewatches: normalizeRewatches(movie.rewatches),
      collection: movie.collection,
      collectionTmdbId: movie.collectionTmdbId ?? null,
      trailerKey: movie.trailerKey ?? null,
      watchUrl: movie.watchUrl ?? null,
      watchSeason: movie.watchSeason ?? null,
      watchEpisode: movie.watchEpisode ?? null,
      watchMinute: movie.watchMinute ?? null,
      watchedAt: movie.watchedAt ?? null,
      watchMode: movie.watchMode ?? null,
      wpartyUrl: movie.wpartyUrl ?? null,
      listOnly: movie.listOnly ?? false,
      listIds: [...movie.listIds],
    };
  }
  return {
    tmdbId: null,
    tmdbKind: null,
    title: "",
    originalTitle: "",
    type: "movie",
    status: defaultStatus,
    year: new Date().getFullYear(),
    genres: [],
    country: "",
    companies: [],
    tags: [],
    description: "",
    posterUrl: "",
    directors: [],
    actors: [],
    cast: [],
    ageRating: "",
    recommended: false,
    durationMin: null,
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
    rewatches: [],
    collection: "",
    collectionTmdbId: null,
    trailerKey: null,
    watchUrl: null,
    watchSeason: null,
    watchEpisode: null,
    watchMinute: null,
    watchedAt: null,
    watchMode: null,
    wpartyUrl: null,
    listOnly: false,
    listIds: [],
  };
}

// Компании вводятся одной строкой через запятую — так же, как страны.
function splitCompanies(value: string) {
  return value
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function toOptionalNumber(value: string) {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number)) : null;
}

function namesToArray(value: string) {
  return value
    .split(/[,;\n]/)
    .map((name) => name.trim())
    .filter(Boolean);
}

function arrayToNames(value: string[]) {
  return value.join(", ");
}

export function MovieModal({
  open,
  mode,
  movie,
  lists,
  allMovies,
  editablePartIds,
  customTypes,
  statuses,
  existingTitles,
  existingMovieKeys,
  existingTmdbIds = [],
  defaultStatus = "want",
  currentUserId,
  onClose,
  onSubmit,
  onCreateType,
  onDeleteType,
  onDelete,
  onQuickSave,
  onOpenTheater,
}: {
  open: boolean;
  mode: MovieFormMode;
  movie?: Movie;
  lists: ListDef[];
  allMovies: Movie[];
  editablePartIds?: string[];
  customTypes: TypeDef[];
  statuses?: StatusDef[];
  existingTitles: string[];
  existingMovieKeys?: string[];
  existingTmdbIds?: number[];
  defaultStatus?: WatchStatus;
  currentUserId: string;
  onClose: () => void;
  onSubmit: (draft: MovieDraft, options?: MovieSubmitOptions) => void;
  onCreateType: (label: string, episodic: boolean) => string | null;
  onDeleteType?: (id: string) => boolean;
  onDelete?: () => void;
  /** Сохранить одно поле сразу, без нажатия «Сохранить» (плеер, ссылка). */
  onQuickSave?: (patch: Partial<Movie>) => void;
  /** Открыть большое окно просмотра. */
  onOpenTheater?: (options?: {
    wpartyUrl?: string | null;
    autoplayTab?: "player" | "wparty";
  }) => void;
}) {
  const typeOptions = useMemo(
    () =>
      [...DEFAULT_TYPES, ...customTypes].filter(
        (type) =>
          !type.custom ||
          !type.createdBy ||
          type.createdBy === currentUserId ||
          type.id === movie?.type,
      ),
    [customTypes, currentUserId, movie?.type],
  );
  // Статусы берутся из набора владельца листа. Если набор не передали,
  // остаётся стартовый — окно работает и без миграции.
  const statusOptions = useMemo(
    () => (statuses && statuses.length > 0 ? optionsFromDefs(statuses) : STATUS_OPTIONS),
    [statuses],
  );
  const [draft, setDraft] = useState<MovieDraft>(() =>
    draftFromMovie(movie, defaultStatus),
  );
  // Компании держим отдельной строкой, чтобы запятая при наборе не пропадала.
  const [companiesText, setCompaniesText] = useState(() =>
    draft.companies.join(", "),
  );
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [customTypeOpen, setCustomTypeOpen] = useState(false);
  const [customTypeLabel, setCustomTypeLabel] = useState("");
  const [customTypeEpisodic, setCustomTypeEpisodic] = useState(false);
  const [episodic, setEpisodic] = useState(() => {
    if (movie) return movie.episodesTotal !== null;
    const type = typeOptions.find((item) => item.id === draft.type);
    return Boolean(type?.episodic);
  });
  const [watchedParts, setWatchedParts] = useState<Record<string, boolean>>({});
  const [remote, setRemote] = useState<TmdbSearchItem[] | null>(null);
  const [tmdbFilters, setTmdbFilters] =
    useState<TmdbFilterState>(EMPTY_TMDB_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [tmdbReady, setTmdbReady] = useState<boolean | null>(null);
  const [detailsBusy, setDetailsBusy] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [zoomPoster, setZoomPoster] = useState<PosterData | null>(null);
  const [zoomPerson, setZoomPerson] = useState<CastMember | null>(null);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [markAllBackup, setMarkAllBackup] = useState<{
    seasonCurrent: number;
    episodeCurrent: number;
    episodesTotal: number | null;
    status: MovieDraft["status"];
  } | null>(null);
  const seasonAutoRef = useRef<string | null>(null);

  // Загружаем таблицу сезонов из TMDb. Для старых тайтлов без tmdb_id сначала
  // ищем совпадение по названию и году, чтобы таблица появилась и у них.
  const loadSeasons = useCallback(
    async (options?: { silent?: boolean }) => {
      if (seasonLoading) return;
      const title = draft.title.trim();
      if (!title) {
        if (!options?.silent) setSearchError("Сначала введите название.");
        return;
      }
      setSeasonLoading(true);
      if (!options?.silent) setSearchError("");
      try {
        let tmdbId = draft.tmdbId ?? null;
        let kind = (draft.tmdbKind ?? null) as "movie" | "tv" | null;
        if (!tmdbId) {
          const searchResponse = await fetch(
            `/api/tmdb?q=${encodeURIComponent(title)}`,
          );
          if (!searchResponse.ok) return;
          const searchData = (await searchResponse.json()) as {
            items?: TmdbSearchItem[];
          };
          const match = pickBestTmdbMatch(searchData.items ?? [], {
            title,
            originalTitle: draft.originalTitle,
            year: draft.year,
            kind: kind ?? (episodic ? "tv" : null),
          });
          if (!match) {
            if (!options?.silent) {
              setSearchError(
                "Совпадение в TMDb не найдено. Проверьте название и год.",
              );
            }
            return;
          }
          tmdbId = match.tmdbId;
          kind = match.kind;
        }
        const detailResponse = await fetch(
          `/api/tmdb?kind=${kind ?? "tv"}&id=${tmdbId}`,
        );
        if (!detailResponse.ok) return;
        const detailData = (await detailResponse.json()) as {
          item?: {
            seasonEpisodes?: SeasonInfo[];
            seasonsTotal?: number | null;
            episodeDurationMin?: number | null;
            posterUrl?: string;
          };
        };
        const item = detailData.item;
        const list = item?.seasonEpisodes ?? [];
        if (!item || list.length === 0) {
          if (!options?.silent) {
            setSearchError(
              "В TMDb нет таблицы сезонов для этого тайтла. Проверьте, что это сериал.",
            );
          }
          return;
        }
        setDraft((prev) => {
          const current = Math.max(1, prev.seasonCurrent || 1);
          const currentEpisodes =
            list.find((season) => season.season === current)?.episodes ??
            list[0]?.episodes ??
            prev.episodesTotal;
          return {
            ...prev,
            tmdbId,
            tmdbKind: kind,
            posterUrl: prev.posterUrl || item.posterUrl || "",
            seasonEpisodes: list,
            seasonsTotal: list.length,
            episodesTotal: currentEpisodes,
            episodeDurationMin:
              prev.episodeDurationMin ?? item.episodeDurationMin ?? null,
          };
        });
        setEpisodic(true);
      } catch {
        if (!options?.silent) {
          setSearchError("Не удалось загрузить сезоны из TMDb.");
        }
      } finally {
        setSeasonLoading(false);
      }
    },
    [
      draft.title,
      draft.originalTitle,
      draft.year,
      draft.tmdbId,
      draft.tmdbKind,
      episodic,
      seasonLoading,
    ],
  );

  const existing = useMemo(
    () => new Set(existingTitles.map((title) => normalizeTitle(title))),
    [existingTitles],
  );
  // «Уже есть» учитывает не только название, но и год: у одного и того же
  // названия бывают фильм и сериал разных лет, и второй не должен считаться
  // добавленным.
  const existingKeys = useMemo(
    () => new Set(existingMovieKeys ?? []),
    [existingMovieKeys],
  );
  // «Уже есть» относится только к своим тайтлам: у друга такой фильм может
  // быть, но добавить его себе всё равно можно.
  const existingTmdb = useMemo(
    () => new Set(existingTmdbIds),
    [existingTmdbIds],
  );

  const results = useMemo(() => {
    const query = search.trim();
    if (!query) return DEMO_CATALOG.slice(0, 4);
    return DEMO_CATALOG.filter((item) =>
      matchesSmartQuery(
        [item.title, item.originalTitle, ...item.genres].join(" "),
        query,
      ),
    ).slice(0, 6);
  }, [search]);

  useEffect(() => {
    if (mode !== "add") return;
    const query = search.trim();
    const filtersOn = hasTmdbFilters(tmdbFilters);
    // Текстовый поиск и подбор по фильтрам — два разных запроса к TMDb:
    // поиск не умеет фильтры, а discover не умеет текст.
    if (query.length < 2 && !filtersOn) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const url =
            query.length >= 2
              ? `/api/tmdb?q=${encodeURIComponent(query)}`
              : tmdbDiscoverUrl(tmdbFilters, 1);
          const response = await fetch(url, { signal: controller.signal });
          if (response.status === 503) {
            setTmdbReady(false);
            setRemote(null);
            return;
          }
          if (!response.ok) {
            const data = (await response.json().catch(() => null)) as
              | { error?: string }
              | null;
            setSearchError(data?.error ?? "Поиск TMDb недоступен");
            setRemote(null);
            return;
          }
          const data = (await response.json()) as {
            items?: TmdbSearchItem[];
          };
          setTmdbReady(true);
          setSearchError("");
          setRemote(data.items ?? []);
        } catch (error) {
          if ((error as Error).name === "AbortError") return;
          setSearchError("Не удалось связаться с TMDb");
          setRemote(null);
        } finally {
          if (!controller.signal.aborted) setSearching(false);
        }
      })();
    }, 400);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [search, mode, tmdbFilters]);

  useEffect(() => {
    if (mode !== "add") return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/tmdb?ping=1");
        const data = (await response.json()) as { configured?: boolean };
        if (!cancelled) setTmdbReady(Boolean(data.configured));
      } catch {
        if (!cancelled) setTmdbReady(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const pickRemote = async (item: TmdbSearchItem) => {
    setDetailsBusy(true);
    setSearchError("");
    try {
      const response = await fetch(
        `/api/tmdb?kind=${item.kind}&id=${item.tmdbId}`,
      );
      if (!response.ok) throw new Error("details");
      const data = (await response.json()) as {
        item?: {
          title: string;
          originalTitle: string;
          type: string;
          year: number;
          genres: string[];
          country: string;
          companies?: { id: number; name: string }[];
          overview: string;
          posterUrl: string;
          directors?: string[];
          actors?: string[];
          cast?: CastMember[];
          ageRating?: string;
          durationMin: number | null;
          seasonsTotal: number | null;
          episodesTotal: number | null;
          episodeDurationMin: number | null;
          seasonEpisodes?: SeasonInfo[];
          collectionId?: number | null;
          collectionName?: string;
        };
      };
      const details = data.item;
      if (!details) throw new Error("empty");
      const type = typeOptions.some((option) => option.id === details.type)
        ? details.type
        : item.kind === "tv"
          ? "series"
          : "movie";
      setDraft((prev) => ({
        ...prev,
        tmdbId: item.tmdbId,
        tmdbKind: item.kind,
        title: details.title,
        originalTitle: details.originalTitle,
        type,
        year: details.year,
        genres: [...details.genres],
        country: details.country,
        companies: (details.companies ?? []).map((company) => company.name),
        description: details.overview,
        posterUrl: details.posterUrl,
        directors: details.directors ?? [],
        actors: details.actors ?? [],
        cast: details.cast ?? [],
        ageRating: details.ageRating ?? "",
        durationMin: details.durationMin,
        seasonsTotal: details.seasonsTotal,
        seasonCurrent: 1,
        episodesTotal: details.episodesTotal,
        episodeDurationMin: details.episodeDurationMin,
        episodeCurrent: 0,
        // Хронометраж включается вручную: пока человек не нажмёт переключатель,
        // серии не считаются, а таблица сезонов просто показывает факты TMDb.
        trackEpisodes: false,
        seasonEpisodes: details.seasonEpisodes ?? [],
        collection: details.collectionName || prev.collection,
        collectionTmdbId: details.collectionId ?? null,
      }));
      setCompaniesText(
        (details.companies ?? []).map((company) => company.name).join(", "),
      );
      setEpisodic(
        item.kind === "tv" ||
          details.seasonsTotal !== null ||
          details.episodesTotal !== null,
      );
      setRemote(null);
      setSearch("");
      setError("");
    } catch {
      setSearchError("Не удалось загрузить карточку из TMDb");
    } finally {
      setDetailsBusy(false);
    }
  };

  const patch = (value: Partial<MovieDraft>) =>
    setDraft((prev) => ({ ...prev, ...value }));

  const [trailerBusy, setTrailerBusy] = useState(false);
  const [trailerError, setTrailerError] = useState("");

  // Ищем трейлер в TMDb без привязки к конкретному каналу и языку: подойдёт
  // любой официальный ролик или тизер. Если у старого тайтла нет tmdb_id,
  // заодно запоминаем найденное совпадение.
  const findTrailer = useCallback(async () => {
    const title = draft.title.trim();
    if (!title) {
      setTrailerError("Сначала введите название тайтла.");
      return;
    }
    setTrailerBusy(true);
    setTrailerError("");
    try {
      const params = new URLSearchParams({
        trailer: "1",
        title,
        year: String(draft.year || ""),
      });
      if (draft.tmdbId) {
        params.set("id", String(draft.tmdbId));
        if (draft.tmdbKind) params.set("kind", draft.tmdbKind);
      }
      const response = await fetch(`/api/tmdb?${params.toString()}`);
      if (!response.ok) {
        setTrailerError("Поиск трейлера недоступен. Вставьте ссылку вручную.");
        return;
      }
      const data = (await response.json()) as {
        trailerKey?: string | null;
        tmdbId?: number;
        kind?: "movie" | "tv";
      };
      if (!data.trailerKey) {
        setTrailerError("Трейлер не найден. Можно вставить ссылку вручную.");
        return;
      }
      patch({
        trailerKey: data.trailerKey,
        ...(draft.tmdbId
          ? {}
          : {
              tmdbId: data.tmdbId ?? null,
              tmdbKind: data.kind ?? null,
            }),
      });
    } catch {
      setTrailerError("Не удалось найти трейлер. Проверьте интернет.");
    } finally {
      setTrailerBusy(false);
    }
  }, [draft.title, draft.year, draft.tmdbId, draft.tmdbKind]);

  // Если сериал уже был добавлен без таблицы сезонов, при редактировании
  // подтягиваем её из TMDb — иначе «Хронометраж» показывает только числа.
  useEffect(() => {
    if (!open) {
      seasonAutoRef.current = null;
      return;
    }
    if (mode !== "edit" || !movie) return;
    if ((draft.seasonEpisodes?.length ?? 0) > 0) return;
    const looksEpisodic =
      movie.tmdbKind === "tv" ||
      movie.seasonsTotal !== null ||
      movie.episodesTotal !== null;
    if (!looksEpisodic) return;
    if (seasonAutoRef.current === movie.id) return;
    seasonAutoRef.current = movie.id;
    void loadSeasons({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- запускаем один раз при открытии карточки
  }, [open, mode, movie?.id, draft.seasonEpisodes?.length]);

  const collectionNames = useMemo(
    () =>
      [...new Set(allMovies.map((item) => item.collection.trim()).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "ru"),
      ),
    [allMovies],
  );

  const editableParts = useMemo(
    () => new Set(editablePartIds ?? allMovies.map((item) => item.id)),
    [editablePartIds, allMovies],
  );

  const collectionParts = useMemo(() => {
    const name = draft.collection.trim().toLowerCase();
    if (!name) return [];
    // Своя коллекция: у другого человека может быть коллекция с тем же
    // названием, и чужие тайтлы в форме выглядели бы дублями.
    const owner = movie?.createdBy ?? currentUserId;
    return allMovies
      .filter(
        (item) =>
          item.id !== movie?.id &&
          editableParts.has(item.id) &&
          item.collection.trim().toLowerCase() === name &&
          item.createdBy === owner,
      )
      .sort((a, b) => a.year - b.year);
  }, [allMovies, draft.collection, movie?.id, movie?.createdBy, editableParts, currentUserId]);

  const applyCatalog = (item: (typeof DEMO_CATALOG)[number]) => {
    const type = typeOptions.find((value) => value.id === item.type);
    setDraft((prev) => ({
      ...prev,
      tmdbId: null,
      title: item.title,
      originalTitle: item.originalTitle,
      type: item.type,
      year: item.year,
      genres: [...item.genres],
      country: item.country,
      description: item.description,
      durationMin: item.durationMin,
      seasonsTotal: item.seasonsTotal,
      seasonCurrent: item.seasonsTotal ? 1 : 1,
      episodesTotal: item.episodesTotal,
      episodeDurationMin: item.episodeDurationMin,
      episodeCurrent: 0,
      collection: item.collection ?? "",
    }));
    setEpisodic(Boolean(type?.episodic || item.episodesTotal !== null));
    setSearch("");
    setError("");
  };

  const toggleGenre = (genre: string) => {
    setDraft((prev) => ({
      ...prev,
      genres: prev.genres.includes(genre)
        ? prev.genres.filter((item) => item !== genre)
        : [...prev.genres, genre],
    }));
  };

  const toggleList = (listId: string) => {
    setDraft((prev) => ({
      ...prev,
      listIds: prev.listIds.includes(listId)
        ? prev.listIds.filter((id) => id !== listId)
        : [...prev.listIds, listId],
    }));
  };

  const addCustomType = () => {
    const id = onCreateType(customTypeLabel, customTypeEpisodic);
    if (!id) {
      setError("Название своего типа не может быть пустым.");
      return;
    }
    patch({ type: id });
    if (customTypeEpisodic) setEpisodic(true);
    setCustomTypeLabel("");
    setCustomTypeEpisodic(false);
    setCustomTypeOpen(false);
    setError("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) {
      setError("Название не может быть пустым.");
      return;
    }
    const seasonList = draft.seasonEpisodes ?? [];
    const seasons = episodic
      ? Math.max(1, seasonList.length || draft.seasonsTotal || 1)
      : null;
    // «Просмотрено» у сериала означает весь сериал. Если человек выбрал этот
    // статус по умолчанию и не трогал сезоны, сохраняем прогресс до конца, а
    // не нулевую серию последнего сезона.
    const watchedStatus =
      draft.status === "watched" ||
      draft.status === "watched_continue" ||
      draft.status === "rewatch";
    const tracking = Boolean(episodic && (draft.trackEpisodes || watchedStatus));
    const currentSeason = tracking
      ? watchedStatus
        ? (seasons ?? 1)
        : Math.min(seasons ?? 1, Math.max(1, draft.seasonCurrent || 1))
      : 1;
    const inSeason = episodesInSeason(draft, currentSeason);
    const total = tracking ? inSeason : null;
    const watchedPartIds = collectionParts
      .filter(
        (part) =>
          watchedParts[part.id] ??
          (part.status === "watched" || part.status === "rewatch"),
      )
      .map((part) => part.id);
    onSubmit(
      {
        ...draft,
        title: draft.title.trim(),
        originalTitle: draft.originalTitle.trim(),
        country: draft.country.trim(),
        companies: splitCompanies(companiesText),
        description: draft.description.trim(),
        posterUrl: draft.posterUrl.trim(),
        trailerKey: parseTrailerKey(draft.trailerKey),
        watchUrl: normalizeWatchUrl(draft.watchUrl),
        comment: draft.comment.trim(),
        collection: draft.collection.trim(),
        durationMin: episodic ? null : draft.durationMin,
        seasonsTotal: seasons,
        seasonCurrent: currentSeason,
        episodesTotal: total,
        episodeDurationMin: episodic ? draft.episodeDurationMin : null,
        episodeCurrent: tracking
          ? watchedStatus
            ? inSeason
            : Math.min(inSeason, Math.max(0, draft.episodeCurrent))
          : 0,
        trackEpisodes: tracking,
        seasonEpisodes: seasonList,
        rewatches: normalizeRewatches(draft.rewatches),
      },
      { watchedPartIds },
    );
  };

  const genreOptions = useMemo(
    () => [...new Set([...GENRES, ...draft.genres])],
    [draft.genres],
  );


  const seasonList = draft.seasonEpisodes ?? [];
  const hasSeasonTable = seasonList.length > 0;
  const seasons = Math.max(
    1,
    hasSeasonTable ? seasonList.length : draft.seasonsTotal || 1,
  );
  const currentSeason = Math.min(
    seasons,
    Math.max(1, draft.seasonCurrent || 1),
  );
  const episodesTotal = episodesInSeason(draft, currentSeason);
  const episodeCurrent = Math.min(
    episodesTotal,
    Math.max(0, draft.episodeCurrent || 0),
  );
  const seasonTotalAll = hasSeasonTable
    ? seasonList.reduce((sum, item) => sum + Math.max(0, item.episodes), 0)
    : (draft.episodesTotal ?? 0) * seasons;
  let beforeCurrent = 0;
  for (let index = 1; index < currentSeason; index += 1) {
    beforeCurrent += episodesInSeason(draft, index);
  }
  const watchedCount = draft.trackEpisodes
    ? beforeCurrent + episodeCurrent
    : 0;

  return (
    <>
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={mode === "add" ? "Новый тайтл" : "Редактировать тайтл"}
      description={
        mode === "add"
          ? "Найдите тайтл в демо-каталоге или заполните карточку вручную. Поля можно менять в любой момент."
          : "Изменения сохранятся в историю — каждое поле можно будет откатить."
      }
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {mode === "edit" && onDelete && (
              <Button
                variant="ghost"
                size="sm"
                className="text-negative hover:bg-negative/10 hover:text-negative"
                onClick={onDelete}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Удалить
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={onClose}>
              Отмена
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              form="movie-form"
            >
              <Check className="h-4 w-4" />
              {mode === "add" ? "Добавить на полку" : "Сохранить"}
            </Button>
          </div>
        </div>
      }
    >
      <form id="movie-form" onSubmit={submit} className="space-y-5 px-5 py-4 sm:px-6">
        {mode === "add" && (
          <section className="rounded-xl border border-accent/20 bg-accent-soft/40 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <span className="text-[11px] font-semibold text-ink">
                  Поиск в TMDb
                </span>
                <Badge tone={tmdbReady === false ? "neutral" : "accent"}>
                  {tmdbReady === false ? "демо-каталог" : "TMDb"}
                </Badge>
              </div>
              <span className="hidden max-w-[220px] truncate text-[9.5px] text-faint sm:block">
                {detailsBusy
                  ? "загружаем карточку…"
                  : searching
                    ? "ищем…"
                    : tmdbReady === false
                      ? "Ключ TMDb не добавлен — работает демо-каталог"
                      : "Названия, годы и постеры из TMDb"}
              </span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <input
                autoFocus
                value={search}
                onChange={(event) => {
                  const value = event.target.value;
                  setSearch(value);
                  setSearchError("");
                  setSearching(value.trim().length >= 2);
                  if (value.trim().length < 2) setRemote(null);
                }}
                placeholder="Название фильма или сериала…"
                className="field bg-surface pl-8 text-[12.5px]"
              />
            </div>

            {/* Фильтры TMDb: жанр, страна, актёр, годы, рейтинг. Работают
                отдельно от текстового поиска — можно искать и так, и так. */}
            <div className="mt-1.5">
              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/50 px-2.5 py-1 text-[10.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-ink"
              >
                <SlidersHorizontal className="h-3 w-3 text-accent" />
                Фильтры
                {countTmdbFilters(tmdbFilters) > 0 && (
                  <span className="rounded-full bg-accent px-1.5 text-[9px] font-bold text-accent-ink">
                    {countTmdbFilters(tmdbFilters)}
                  </span>
                )}
                <ChevronDown
                  className={
                    filtersOpen
                      ? "h-3 w-3 rotate-180 transition"
                      : "h-3 w-3 transition"
                  }
                />
              </button>
              {filtersOpen && (
                <div className="mt-1.5">
                  <TmdbFilters
                    compact
                    value={tmdbFilters}
                    onChange={(next) => {
                      setTmdbFilters(next);
                      setRemote(null);
                      setSearching(hasTmdbFilters(next));
                    }}
                  />
                </div>
              )}
            </div>

            <div className="mt-2 max-h-[184px] space-y-1 overflow-y-auto pr-0.5">
              {searchError && (
                <p className="px-1 py-2 text-center text-[10.5px] text-negative">
                  {searchError}
                </p>
              )}

              {tmdbReady !== false && search.trim().length < 2 && !hasTmdbFilters(tmdbFilters) && (
                <p className="px-1 py-3 text-center text-[11px] text-faint">
                  Введите хотя бы 2 буквы — покажем варианты из TMDb. Или
                  задайте фильтры и найдите тайтл по жанру, стране или
                  актёру.
                </p>
              )}

              {tmdbReady !== false &&
                (search.trim().length >= 2 || hasTmdbFilters(tmdbFilters)) &&
                searching &&
                !remote && (
                  <p className="px-1 py-3 text-center text-[11px] text-faint">
                    Ищем в TMDb…
                  </p>
                )}

              {tmdbReady !== false &&
                remote &&
                !searching &&
                remote.length === 0 && (
                  <p className="px-1 py-3 text-center text-[11px] text-faint">
                    В TMDb ничего не нашлось. Проверьте название или заполните
                    карточку вручную.
                  </p>
                )}

              {tmdbReady !== false &&
                remote?.map((item) => {
                  const already =
                    existingTmdb.has(item.tmdbId) ||
                    (existingMovieKeys
                      ? existingKeys.has(
                          `${normalizeTitle(item.title)}:${item.year}`,
                        )
                      : existing.has(normalizeTitle(item.title)));
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={detailsBusy}
                      onClick={() => void pickRemote(item)}
                      className="flex w-full items-center gap-2 rounded-lg border border-transparent px-1.5 py-1 text-left transition hover:border-line hover:bg-surface disabled:opacity-60"
                    >
                      <Poster
                        movie={{
                          title: item.title,
                          type: item.type,
                          year: item.year,
                          posterUrl: item.posterUrl,
                        }}
                        variant="xs"
                        customTypes={customTypes}
                        onZoom={() =>
                          setZoomPoster({
                            title: item.title,
                            type: item.type,
                            year: item.year,
                            posterUrl: item.posterUrl,
                          })
                        }
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[11.5px] font-semibold text-ink">
                            {item.title}
                          </span>
                          {already && (
                            <Badge tone="positive" className="shrink-0">
                              уже есть
                            </Badge>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-[9.5px] text-faint">
                          {item.year || "—"} ·{" "}
                          {typeLabel(item.type, typeOptions)}
                          {item.originalTitle
                            ? ` · ${item.originalTitle}`
                            : ""}
                        </span>
                      </span>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-faint">
                        {detailsBusy ? (
                          <Sparkles className="h-3 w-3 animate-pulse" />
                        ) : (
                          <Wand2 className="h-3 w-3" />
                        )}
                      </span>
                    </button>
                  );
                })}

              {tmdbReady === false && results.length === 0 && (
                <p className="px-1 py-3 text-center text-[11px] text-faint">
                  В демо-каталоге ничего не нашлось. Заполните карточку вручную
                  ниже.
                </p>
              )}

              {tmdbReady === false &&
                results.map((item) => {
                  const already = existingMovieKeys
                    ? existingKeys.has(
                        `${normalizeTitle(item.title)}:${item.year}`,
                      )
                    : existing.has(normalizeTitle(item.title));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyCatalog(item)}
                      className="flex w-full items-center gap-2 rounded-lg border border-transparent px-1.5 py-1 text-left transition hover:border-line hover:bg-surface"
                    >
                      <Poster
                        movie={{
                          title: item.title,
                          type: item.type,
                          year: item.year,
                        }}
                        variant="xs"
                        customTypes={customTypes}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[11.5px] font-semibold text-ink">
                            {item.title}
                          </span>
                          {already && (
                            <Badge tone="positive" className="shrink-0">
                              уже есть
                            </Badge>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-[9.5px] text-faint">
                          {item.year} · {typeLabel(item.type, typeOptions)} ·{" "}
                          {item.genres.join(", ")}
                        </span>
                      </span>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-faint">
                        <Wand2 className="h-3 w-3" />
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>
        )}

        <section>
          <div className="mb-3 flex items-center gap-2">
            <Film className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Основное
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="label">
                Название <span className="text-negative">*</span>
              </span>
              <input
                value={draft.title}
                onChange={(event) => {
                  patch({ title: event.target.value });
                  if (error) setError("");
                }}
                placeholder="Например, Интерстеллар"
                className={cn("field", error && "border-negative/60")}
              />
              {error && (
                <span className="mt-1 block text-[10.5px] text-negative">
                  {error}
                </span>
              )}
            </label>

            <label className="block sm:col-span-2">
              <span className="label">Оригинальное название</span>
              <input
                value={draft.originalTitle}
                onChange={(event) => patch({ originalTitle: event.target.value })}
                placeholder="Interstellar"
                className="field"
              />
            </label>

            <div className="block">
              <span className="label">Тип</span>
              <select
                value={draft.type}
                onChange={(event) => {
                  const type = event.target.value as MediaType;
                  const def = typeOptions.find((item) => item.id === type);
                  patch({ type });
                  if (def?.episodic) setEpisodic(true);
                }}
                className="field"
              >
                {typeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                    {option.episodic ? " · сериал" : ""}
                  </option>
                ))}
              </select>
              {!customTypeOpen ? (
                <button
                  type="button"
                  onClick={() => setCustomTypeOpen(true)}
                  className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-accent hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  Добавить свой тип
                </button>
              ) : (
                <div className="mt-1.5 rounded-lg border border-line bg-surface-2/60 p-2">
                  <input
                    autoFocus
                    value={customTypeLabel}
                    onChange={(event) => setCustomTypeLabel(event.target.value)}
                    placeholder="Например, Клип"
                    className="field h-8 py-1 text-[11.5px]"
                    maxLength={30}
                  />
                  <label className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted">
                    <input
                      type="checkbox"
                      checked={customTypeEpisodic}
                      onChange={(event) =>
                        setCustomTypeEpisodic(event.target.checked)
                      }
                      className="h-3.5 w-3.5 accent-[var(--accent)]"
                    />
                    У этого типа есть серии и сезоны
                  </label>
                  <div className="mt-1.5 flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-[10px]"
                      onClick={() => setCustomTypeOpen(false)}
                    >
                      <X className="h-3 w-3" />
                      Отмена
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      className="h-7 text-[10px]"
                      onClick={addCustomType}
                    >
                      <Check className="h-3 w-3" />
                      Добавить тип
                    </Button>
                  </div>
                </div>
              )}
              {typeOptions.some((type) => type.custom) && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {typeOptions
                    .filter((type) => type.custom)
                    .map((type) => (
                      <span
                        key={type.id}
                        className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted"
                      >
                        {type.label}
                        {onDeleteType && (
                          <button
                            type="button"
                            aria-label={`Удалить тип ${type.label}`}
                            title="Удалить свой тип. Тайтлы с этим типом станут «Фильм»."
                            onClick={() => {
                              if (
                                !window.confirm(
                                  `Удалить тип «${type.label}»? Тайтлы с этим типом станут «Фильм».`,
                                )
                              ) {
                                return;
                              }
                              if (
                                onDeleteType(type.id) &&
                                draft.type === type.id
                              ) {
                                patch({ type: "movie" });
                              }
                            }}
                            className="text-faint transition hover:text-negative"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                </div>
              )}
            </div>

            <label className="block">
              <span className="label">Статус</span>
              <select
                value={draft.status}
                onChange={(event) => {
                  const next = event.target.value as MovieDraft["status"];
                  const nextWatched = isWatchedStatus(next);
                  // «Просмотрено» у сериала сразу заполняет прогресс до
                  // последнего сезона. Иначе статус говорил бы «просмотрено»,
                  // а шкала оставалась на середине.
                  if (nextWatched && episodic) {
                    const last = episodesInSeason(draft, seasons);
                    patch({
                      status: next,
                      trackEpisodes: true,
                      seasonCurrent: seasons,
                      episodeCurrent: last,
                      episodesTotal: last || draft.episodesTotal,
                    });
                    return;
                  }
                  patch({ status: next });
                }}
                className="field"
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
                {!statusOptions.some((option) => option.value === draft.status) && (
                  <option value={draft.status}>{draft.status}</option>
                )}
              </select>
            </label>

            <label className="block">
              <span className="label">Год</span>
              <input
                type="number"
                inputMode="numeric"
                min={1888}
                max={2100}
                value={draft.year || ""}
                onChange={(event) =>
                  patch({ year: Number(event.target.value) || 0 })
                }
                className="field"
              />
            </label>

            <label className="block">
              <span className="label">Страна</span>
              <input
                value={draft.country}
                onChange={(event) => patch({ country: event.target.value })}
                placeholder="США, Великобритания"
                className="field"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="label">Компании / студии</span>
              <input
                value={companiesText}
                onChange={(event) => setCompaniesText(event.target.value)}
                placeholder="Warner Bros., Legendary Pictures"
                className="field"
              />
            </label>
          </div>

          <div className="mt-3">
            <span className="label">Жанры</span>
            <div className="flex flex-wrap gap-1.5">
              {genreOptions.map((genre) => {
                const active = draft.genres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => toggleGenre(genre)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition",
                      active
                        ? "border-accent/40 bg-accent-soft text-accent"
                        : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>

          <section className="mt-3 rounded-xl border border-line bg-surface-2/40 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="h-3.5 w-3.5 text-accent" />
                <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                  Создатели и рейтинг
                </h3>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_110px]">
              <label className="block">
                <span className="label">Режиссёры</span>
                <input
                  value={arrayToNames(draft.directors)}
                  onChange={(event) =>
                    patch({ directors: namesToArray(event.target.value) })
                  }
                  placeholder="Кристофер Нолан"
                  className="field"
                />
              </label>
              <label className="block">
                <span className="label">Главные актёры</span>
                <input
                  value={arrayToNames(draft.actors)}
                  onChange={(event) =>
                    patch({ actors: namesToArray(event.target.value) })
                  }
                  placeholder="Леонардо ДиКаприо, Том Харди"
                  className="field"
                />
              </label>
              <label className="block">
                <span className="label">Возраст</span>
                <input
                  value={draft.ageRating}
                  onChange={(event) => patch({ ageRating: event.target.value })}
                  placeholder="12+"
                  maxLength={12}
                  className="field"
                />
              </label>
            </div>
            <p className="mt-1.5 text-[9.5px] leading-relaxed text-faint">
              Имена можно перечислять через запятую. При поиске в TMDb поля
              заполнятся сами — их всегда можно поправить.
            </p>
            {(draft.cast ?? []).length > 0 && (
              <div className="mt-2 rounded-lg border border-line bg-surface-2/50 p-2">
                <p className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-faint">
                  {isVoiceCast(draft)
                    ? "Актёры озвучки из TMDb"
                    : "Актёры и роли из TMDb"}
                </p>
                <div className="max-h-[190px] space-y-1.5 overflow-y-auto pr-1">
                  {(draft.cast ?? []).map((person, index) => (
                    <div
                      key={`${person.name}-${index}`}
                      className="flex items-center gap-2"
                    >
                      {person.profileUrl ? (
                        <button
                          type="button"
                          title="Увеличить фото"
                          onClick={() => setZoomPerson(person)}
                          className="shrink-0 cursor-zoom-in rounded-full transition hover:brightness-110"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- фото TMDb идёт через наш кэш */}
                          <img
                            src={person.profileUrl}
                            alt=""
                            loading="lazy"
                            className="h-8 w-8 rounded-full object-cover"
                          />
                        </button>
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[9px] font-semibold text-faint">
                          {person.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-medium text-ink">
                          {person.name}
                        </p>
                        {person.character && (
                          <p className="truncate text-[10px] text-faint">
                            {person.character}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <label className="mt-3 block">
            <span className="label">Описание</span>
            <textarea
              value={draft.description}
              onChange={(event) => patch({ description: event.target.value })}
              rows={3}
              placeholder="Коротко о чём этот тайтл…"
              className="field resize-none leading-relaxed"
            />
          </label>

          <label className="mt-3 block">
            <span className="label">Ссылка на постер</span>
            <div className="flex items-start gap-2.5">
              <div className="min-w-0 flex-1">
                <input
                  value={draft.posterUrl}
                  onChange={(event) => patch({ posterUrl: event.target.value })}
                  placeholder="https://… (необязательно)"
                  className="field"
                />
                <p className="mt-1 text-[9.5px] leading-relaxed text-faint">
                  Если пусто — сгенерируем стилизованный постер из названия.
                </p>
              </div>
              <Poster
                movie={{
                  title: draft.title || "Новый тайтл",
                  type: draft.type,
                  year: draft.year,
                  posterUrl: draft.posterUrl,
                }}
                variant="sm"
                customTypes={customTypes}
                onZoom={() =>
                  setZoomPoster({
                    title: draft.title || "Новый тайтл",
                    type: draft.type,
                    year: draft.year,
                    posterUrl: draft.posterUrl,
                  })
                }
              />
            </div>
          </label>

          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="label">Трейлер с YouTube</span>
              <Button
                variant="ghost"
                size="sm"
                disabled={trailerBusy}
                onClick={() => void findTrailer()}
              >
                {trailerBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Wand2 className="h-3 w-3" />
                )}
                {draft.trailerKey ? "Найти другой" : "Найти трейлер"}
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Play className="h-3.5 w-3.5 shrink-0 text-accent" />
              <input
                value={draft.trailerKey ?? ""}
                onChange={(event) => patch({ trailerKey: event.target.value })}
                placeholder="https://youtu.be/… или ключ видео"
                className="field"
              />
            </div>
            {trailerEmbedUrl(draft.trailerKey) ? (
              <div className="mt-2 aspect-video w-full max-w-[380px] overflow-hidden rounded-lg border border-line bg-black">
                <iframe
                  src={trailerEmbedUrl(draft.trailerKey) ?? ""}
                  title="Предпросмотр трейлера"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  loading="lazy"
                  className="h-full w-full"
                />
              </div>
            ) : draft.trailerKey ? (
              <p className="mt-1 text-[9.5px] leading-relaxed text-negative">
                Не получилось распознать ссылку. Подойдёт адрес вида
                https://youtu.be/XXXX или ключ видео.
              </p>
            ) : (
              <p className="mt-1 text-[9.5px] leading-relaxed text-faint">
                Храним только ссылку или ключ — видео смотрится здесь, на сайте,
                и не занимает место. Язык и канал не важны: подойдёт любой
                официальный трейлер или тизер.
              </p>
            )}
            {trailerError && (
              <p className="mt-1 text-[9.5px] leading-relaxed text-negative">
                {trailerError}
              </p>
            )}
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="label">Смотреть (ссылка на видео)</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-accent" />
              <input
                value={draft.watchUrl ?? ""}
                onChange={(event) =>
                  patch({ watchUrl: event.target.value })
                }
                placeholder="Rutube, YouTube, VK Видео, .mp4 — любая ссылка"
                className="field"
              />
            </div>
            <p className="mt-1 text-[9.5px] leading-relaxed text-faint">
              Ссылка на видео для просмотра прямо в карточке. Rutube, YouTube и
              VK Видео встраиваются официальными плеерами, прямая ссылка на
              файл — встроенным видеоплеером, остальное — как iframe (если сайт
              разрешает встраивание).
            </p>
            {mode === "edit" && movie && onQuickSave && (
              <div className="mt-3">
                <WatchPlayer
                  movieId={movie.id}
                  watchUrl={draft.watchUrl ?? null}
                  title={draft.title || movie.title}
                  year={draft.year}
                  durationMin={draft.durationMin}
                  editable
                  onSave={(next) => {
                    patch({ watchUrl: next.watchUrl });
                    onQuickSave({ watchUrl: normalizeWatchUrl(next.watchUrl) });
                  }}
                  onOpenTheater={onOpenTheater}
                />
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface-2/40 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListPlus className="h-3.5 w-3.5 text-accent" />
              <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Хронометраж
              </h3>
            </div>
            <Switch
              checked={episodic}
              onChange={(value) => {
                setEpisodic(value);
                // Для ручного сериала хронометраж включаем сразу: человек сам
                // решил вести серии. У TMDb-тайтла остаётся выключенным.
                if (value && !hasSeasonTable) patch({ trackEpisodes: true });
              }}
              label="Многосерийный тайтл"
            />
          </div>

          {episodic ? (
            <>
              {seasonLoading && !hasSeasonTable && (
                <p className="mb-2.5 flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-[10px] text-muted">
                  <Loader2 className="h-3 w-3 animate-spin text-accent" />
                  Подтягиваем таблицу сезонов из TMDb…
                </p>
              )}
              {episodic && !hasSeasonTable && !seasonLoading && (
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-line bg-surface px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold text-ink">
                      Таблицы сезонов нет
                    </p>
                    <p className="mt-0.5 text-[9px] leading-relaxed text-faint">
                      Подтянем точное число серий из TMDb — тогда вручную
                      вводить сезоны и серии не придётся.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void loadSeasons()}
                  >
                    <Wand2 className="h-3 w-3" />
                    Найти в TMDb
                  </Button>
                </div>
              )}
              {hasSeasonTable && (
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
                  <p className="text-[9px] leading-relaxed text-faint">
                    Число сезонов и серий берётся из TMDb — вручную их изменить
                    нельзя, чтобы не было больше, чем существует.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={seasonLoading}
                    onClick={() => void loadSeasons({ silent: true })}
                  >
                    {seasonLoading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Wand2 className="h-3 w-3" />
                    )}
                    Обновить
                  </Button>
                </div>
              )}
              {hasSeasonTable && (
                <div className="mb-2.5 overflow-hidden rounded-lg border border-line bg-surface">
                  <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-2.5 py-1.5">
                    <span className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-muted">
                      Сезоны из TMDb
                    </span>
                    <span className="text-[9.5px] tabular-nums text-faint">
                      {seasonList.length}{" "}
                      {plural(seasonList.length, "сезон", "сезона", "сезонов")}{" "}
                      · {seasonTotalAll}{" "}
                      {plural(seasonTotalAll, "серия", "серии", "серий")}
                    </span>
                  </div>
                  <div className="max-h-36 overflow-y-auto">
                    <table className="w-full text-left text-[10.5px]">
                      <thead className="sticky top-0 bg-surface-2/90 text-[9px] uppercase tracking-wide text-faint">
                        <tr>
                          <th className="px-2 py-1 font-semibold">Сезон</th>
                          <th className="px-2 py-1 font-semibold">Серий</th>
                          <th className="px-2 py-1 font-semibold">
                            Когда вышел
                          </th>
                          <th className="px-2 py-1 text-right font-semibold">
                            Просмотр
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {seasonList.map((item) => (
                          <tr
                            key={item.season}
                            className={cn(
                              "border-t border-line/60",
                              draft.seasonCurrent === item.season &&
                                draft.trackEpisodes &&
                                "bg-accent-soft/40",
                            )}
                          >
                            <td className="px-2 py-1 font-semibold tabular-nums text-ink">
                              S{item.season}
                              {item.name && item.name !== `Сезон ${item.season}` && (
                                <span className="ml-1.5 font-normal text-faint">
                                  {item.name}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1 tabular-nums text-muted">
                              {item.episodes}
                            </td>
                            <td className="px-2 py-1 tabular-nums text-faint">
                              {item.airDate
                                ? new Intl.DateTimeFormat("ru-RU", {
                                    month: "short",
                                    year: "numeric",
                                  }).format(
                                    new Date(`${item.airDate}T12:00:00`),
                                  )
                                : "—"}
                            </td>
                            <td className="px-2 py-1 text-right">
                              {(() => {
                                const done =
                                  Boolean(draft.trackEpisodes) &&
                                  item.episodes > 0 &&
                                  (currentSeason > item.season ||
                                    (currentSeason === item.season &&
                                      episodeCurrent >= item.episodes));
                                return (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!markAllBackup) {
                                        setMarkAllBackup({
                                          seasonCurrent: currentSeason,
                                          episodeCurrent,
                                          episodesTotal: draft.episodesTotal,
                                          status: draft.status,
                                        });
                                      }
                                      if (done) {
                                        // Отмена «сезон просмотрен». Возвращаем
                                        // прогресс к концу предыдущего сезона.
                                        const previous = item.season - 1;
                                        const cancelStatus =
                                          draft.status === "watched" ||
                                          draft.status === "watched_continue"
                                            ? ({ status: "watching" } as const)
                                            : {};
                                        if (previous >= 1) {
                                          const prevEpisodes = episodesInSeason(
                                            draft,
                                            previous,
                                          );
                                          patch({
                                            ...cancelStatus,
                                            trackEpisodes: true,
                                            seasonCurrent: previous,
                                            episodeCurrent: prevEpisodes,
                                            episodesTotal:
                                              prevEpisodes ||
                                              draft.episodesTotal,
                                          });
                                        } else {
                                          patch({
                                            ...cancelStatus,
                                            trackEpisodes: true,
                                            seasonCurrent: 1,
                                            episodeCurrent: 0,
                                            episodesTotal:
                                              item.episodes ||
                                              draft.episodesTotal,
                                          });
                                        }
                                        return;
                                      }
                                      patch({
                                        trackEpisodes: true,
                                        seasonCurrent: item.season,
                                        episodeCurrent: item.episodes,
                                        episodesTotal: item.episodes,
                                        // Отметили последний сезон — сериал
                                        // просмотрен целиком.
                                        ...(item.season === seasons &&
                                        (draft.status === "want" ||
                                          draft.status === "watching")
                                          ? {
                                              status:
                                                "watched" as MovieDraft["status"],
                                            }
                                          : {}),
                                      });
                                    }}
                                    title={
                                      done
                                        ? `Снять отметку с сезона ${item.season}`
                                        : `Отметить сезон ${item.season} просмотренным`
                                    }
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold transition",
                                      done
                                        ? "border-positive/30 bg-positive/10 text-positive hover:border-negative/40 hover:text-negative"
                                        : "border-line bg-surface-2 text-muted hover:border-accent/40 hover:text-accent",
                                    )}
                                  >
                                    {done ? (
                                      <Undo2 className="h-2.5 w-2.5" />
                                    ) : (
                                      <Check className="h-2.5 w-2.5" />
                                    )}
                                    {done ? "Отменить" : "Отметить"}
                                  </button>
                                );
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {hasSeasonTable ? (
                <div className="mb-2.5 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-ink">
                      Вести хронометраж по сериям
                    </p>
                    <p className="mt-0.5 text-[9.5px] leading-relaxed text-faint">
                      Пока выключен, серии не считаются — видна только таблица
                      сезонов.
                    </p>
                  </div>
                  <Switch
                    checked={Boolean(draft.trackEpisodes)}
                    onChange={(value) =>
                      patch({
                        trackEpisodes: value,
                        episodesTotal: value
                          ? episodesInSeason(draft, currentSeason)
                          : draft.episodesTotal,
                      })
                    }
                    label="Вести хронометраж"
                  />
                </div>
              ) : null}

              {draft.trackEpisodes ? (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {!hasSeasonTable && (
                      <label className="block">
                        <span className="label">
                          {seasons > 1 ? "Количество сезонов" : "Сезон"}
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={draft.seasonsTotal ?? 1}
                          onChange={(event) => {
                            const value = Math.max(
                              1,
                              toOptionalNumber(event.target.value) ?? 1,
                            );
                            patch({
                              seasonsTotal: value,
                              seasonCurrent: Math.min(
                                value,
                                Math.max(1, draft.seasonCurrent || 1),
                              ),
                            });
                          }}
                          placeholder="1"
                          className="field"
                        />
                      </label>
                    )}
                    {seasons > 1 && (
                      <label className="block">
                        <span className="label">Сезон, где остановились</span>
                        <input
                          type="number"
                          min={1}
                          max={seasons}
                          value={currentSeason}
                          onChange={(event) => {
                            const value = Math.min(
                              seasons,
                              Math.max(
                                1,
                                toOptionalNumber(event.target.value) ?? 1,
                              ),
                            );
                            const inSeason = episodesInSeason(draft, value);
                            patch({
                              seasonCurrent: value,
                              episodesTotal: inSeason || draft.episodesTotal,
                              episodeCurrent: Math.min(
                                draft.episodeCurrent,
                                inSeason,
                              ),
                            });
                          }}
                          className="field"
                        />
                      </label>
                    )}
                    {!hasSeasonTable && (
                      <label className="block">
                        <span className="label">Серий в сезоне</span>
                        <input
                          type="number"
                          min={0}
                          value={draft.episodesTotal ?? ""}
                          onChange={(event) => {
                            const next = toOptionalNumber(event.target.value);
                            patch({
                              episodesTotal: next,
                              episodeCurrent: Math.min(
                                draft.episodeCurrent,
                                next ?? 0,
                              ),
                            });
                          }}
                          placeholder="10"
                          className="field"
                        />
                      </label>
                    )}
                    <label className="block">
                      <span className="label">Мин / серия</span>
                      <input
                        type="number"
                        min={0}
                        value={draft.episodeDurationMin ?? ""}
                        onChange={(event) =>
                          patch({
                            episodeDurationMin: toOptionalNumber(
                              event.target.value,
                            ),
                          })
                        }
                        placeholder="45"
                        className="field"
                      />
                    </label>
                    <label className="block">
                      <span className="label">Серия, где остановились</span>
                      <input
                        type="number"
                        min={0}
                        max={episodesTotal || undefined}
                        value={episodeCurrent}
                        onChange={(event) =>
                          patch({
                            episodeCurrent: Math.min(
                              episodesTotal,
                              Math.max(0, Number(event.target.value) || 0),
                            ),
                          })
                        }
                        className="field"
                      />
                    </label>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-faint">
                    <span>
                      {seasons > 1
                        ? `Сезон ${currentSeason} из ${seasons} · серия ${episodeCurrent} из ${episodesTotal}`
                        : `Серия ${episodeCurrent} из ${episodesTotal}`}
                    </span>
                    <span className="tabular-nums">
                      Просмотрено {watchedCount} из {seasonTotalAll}{" "}
                      {plural(seasonTotalAll, "серии", "серий", "серий")}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <ProgressBar
                      value={
                        seasonTotalAll > 0
                          ? (watchedCount / seasonTotalAll) * 100
                          : 0
                      }
                      className="h-1.5 flex-1"
                    />
                    <div className="flex shrink-0 items-center gap-2">
                      {markAllBackup && (
                        <button
                          type="button"
                          className="text-[10px] font-semibold text-muted hover:underline"
                          onClick={() => {
                            patch(markAllBackup);
                            setMarkAllBackup(null);
                          }}
                        >
                          <Undo2 className="mr-0.5 inline h-3 w-3" />
                          Отменить
                        </button>
                      )}
                      <button
                        type="button"
                        className="text-[10px] font-semibold text-accent hover:underline"
                        onClick={() => {
                          // Сохраняем исходное состояние только один раз:
                          // повторное «Отметить всё» не должно затирать точку,
                          // к которой вернёт «Отменить».
                          if (!markAllBackup) {
                            setMarkAllBackup({
                              seasonCurrent: currentSeason,
                              episodeCurrent,
                              episodesTotal: draft.episodesTotal,
                              status: draft.status,
                            });
                          }
                          const last = episodesInSeason(draft, seasons);
                          patch({
                            seasonCurrent: seasons,
                            episodeCurrent: last,
                            episodesTotal: last || draft.episodesTotal,
                            ...(draft.status === "want" ||
                            draft.status === "watching"
                              ? {
                                  status: "watched" as MovieDraft["status"],
                                }
                              : {}),
                          });
                        }}
                      >
                        Отметить всё
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="rounded-lg border border-dashed border-line px-2.5 py-2 text-[10px] leading-relaxed text-faint">
                  Хронометраж пуст. Включите переключатель выше, когда начнёте
                  смотреть, — тогда появятся сезон, серия и шкала прогресса.
                </p>
              )}
            </>
          ) : (
            <label className="block max-w-[200px]">
              <span className="label">Длительность, минут</span>
              <input
                type="number"
                min={0}
                value={draft.durationMin ?? ""}
                onChange={(event) =>
                  patch({
                    durationMin: toOptionalNumber(event.target.value),
                  })
                }
                placeholder="120"
                className="field"
              />
            </label>
          )}
        </section>

        <section className="rounded-xl border border-line bg-surface-2/40 p-3.5">
          <div className="mb-2 flex items-center gap-2">
            <Layers3 className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Коллекция / франшиза
            </h3>
          </div>
          <label className="block">
            <span className="label">Название коллекции</span>
            <input
              value={draft.collection}
              onChange={(event) => patch({ collection: event.target.value })}
              list="collection-options"
              placeholder="Например, Шрек"
              className="field"
            />
            <datalist id="collection-options">
              {collectionNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
          {collectionNames.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {collectionNames.slice(0, 8).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => patch({ collection: name })}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[9.5px] font-medium transition",
                    draft.collection.trim().toLowerCase() ===
                      name.toLowerCase()
                      ? "border-accent/40 bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong",
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          )}

          {collectionParts.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-[9.5px] font-semibold text-muted">
                Уже есть в этой коллекции — отметьте, что смотрели:
              </p>
              <div className="space-y-1">
                {collectionParts.map((part) => {
                  const watched =
                    watchedParts[part.id] ??
                    (part.status === "watched" || part.status === "rewatch");
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() =>
                        setWatchedParts((prev) => ({
                          ...prev,
                          [part.id]: !watched,
                        }))
                      }
                      className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-left transition hover:border-line-strong"
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                          watched
                            ? "border-accent bg-accent text-accent-ink"
                            : "border-line-strong bg-surface-2",
                        )}
                      >
                        {watched && <Check className="h-3 w-3" />}
                      </span>
                      <Poster
                        movie={part}
                        variant="xs"
                        customTypes={customTypes}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-semibold text-ink">
                          {part.title}
                        </span>
                        <span className="block text-[9px] text-faint">
                          {part.year} · {formatRuntime(part)}
                        </span>
                      </span>
                      {watched && <Badge tone="positive">смотрел</Badge>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <p className="mt-2 text-[9px] leading-relaxed text-faint">
            Одинаковое название коллекции объединяет части франшизы. На вкладке
            «Списки» появятся отдельные карточки коллекций.
          </p>
        </section>

        <section>
          <div className="mb-3 flex items-center gap-2">
            <Star className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Впечатления
            </h3>
          </div>

          <div>
            <span className="label">Оценка</span>
            <div className="flex flex-wrap items-center gap-1">
              {Array.from({ length: 10 }, (_, index) => index + 1).map(
                (value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      patch({ rating: draft.rating === value ? null : value })
                    }
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg border text-[11.5px] font-semibold transition",
                      draft.rating === value
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line bg-surface-2 text-muted hover:border-accent/40 hover:text-accent",
                    )}
                  >
                    {value}
                  </button>
                ),
              )}
              {draft.rating !== null && (
                <button
                  type="button"
                  onClick={() => patch({ rating: null })}
                  className="ml-1 text-[10px] font-semibold text-faint hover:text-negative"
                >
                  сбросить
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="label">Начал смотреть</span>
              <input
                type="date"
                value={draft.startDate}
                onChange={(event) => patch({ startDate: event.target.value })}
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">Закончил</span>
              <input
                type="date"
                value={draft.endDate}
                onChange={(event) => patch({ endDate: event.target.value })}
                className="field"
              />
            </label>
          </div>

          {/* Пересмотры: каждый со своими датами начала и окончания. */}
          <div className="mt-3 rounded-lg border border-line bg-surface-2/40 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="label m-0">
                Пересмотры{(draft.rewatches ?? []).length > 0
                  ? ` (${(draft.rewatches ?? []).length})`
                  : ""}
              </span>
              <button
                type="button"
                onClick={() => patch({ rewatches: addRewatch(draft.rewatches) })}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[10.5px] font-semibold text-ink transition hover:border-accent/40 hover:text-accent"
              >
                <Plus className="h-3.5 w-3.5" />
                Добавить пересмотр
              </button>
            </div>
            {(draft.rewatches ?? []).length === 0 ? (
              <p className="text-[10px] leading-relaxed text-faint">
                Если смотрели тайтл ещё раз — добавьте даты начала и окончания
                повторного просмотра. Пересмотров может быть сколько угодно.
              </p>
            ) : (
              <div className="space-y-2">
                {(draft.rewatches ?? []).map((rewatch, index) => (
                  <div
                    key={index}
                    className="flex flex-wrap items-end gap-2 rounded-lg border border-line bg-surface px-2.5 py-2"
                  >
                    <span className="pb-1.5 text-[10px] font-semibold text-faint">
                      #{index + 1}
                    </span>
                    <label className="block min-w-[120px] flex-1">
                      <span className="label">Начал</span>
                      <input
                        type="date"
                        value={rewatch.startDate}
                        onChange={(event) =>
                          patch({
                            rewatches: updateRewatch(
                              draft.rewatches,
                              index,
                              { startDate: event.target.value },
                            ),
                          })
                        }
                        className="field"
                      />
                    </label>
                    <label className="block min-w-[120px] flex-1">
                      <span className="label">Закончил</span>
                      <input
                        type="date"
                        value={rewatch.endDate}
                        onChange={(event) =>
                          patch({
                            rewatches: updateRewatch(
                              draft.rewatches,
                              index,
                              { endDate: event.target.value },
                            ),
                          })
                        }
                        className="field"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        patch({
                          rewatches: removeRewatch(draft.rewatches, index),
                        })
                      }
                      title="Удалить пересмотр"
                      aria-label={`Удалить пересмотр ${index + 1}`}
                      className="mb-0.5 rounded-lg border border-line bg-surface p-1.5 text-faint transition hover:border-negative/40 hover:text-negative"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="mt-3 block">
            <span className="label">Комментарий</span>
            <textarea
              value={draft.comment}
              onChange={(event) => patch({ comment: event.target.value })}
              rows={3}
              placeholder="Личные впечатления, любимые сцены, кому советовать…"
              className="field resize-none leading-relaxed"
            />
          </label>
        </section>

        <section>
          <div className="mb-2 flex items-center gap-2">
            <ListPlus className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Добавить в списки
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lists.map((list) => {
              const active = draft.listIds.includes(list.id);
              return (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => toggleList(list.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                    active
                      ? "border-accent/30 bg-accent-soft text-ink"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong",
                  )}
                >
                  <span className="text-[13px] leading-none">
                    {list.emoji || (
                      <span
                        className="inline-block h-2 w-2 rounded-full align-middle"
                        style={{ background: list.color }}
                      />
                    )}
                  </span>
                  {list.title}
                  {active && <Check className="h-3 w-3 text-accent" />}
                </button>
              );
            })}
            {lists.length === 0 && (
              <p className="text-[11px] text-faint">
                Доступных списков пока нет — создайте их на вкладке «Списки».
              </p>
            )}
          </div>
        </section>

        <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-[10px] leading-relaxed text-faint">
          Тип «{typeLabel(draft.type, typeOptions)}» · {draft.genres.length || 0}{" "}
          жанров · {draft.rating ? `оценка ${draft.rating}/10` : "без оценки"} ·{" "}
          {draft.listIds.length} в списках
          {draft.collection.trim()
            ? ` · коллекция «${draft.collection.trim()}»`
            : ""}
        </div>
      </form>
    </Modal>
    <PosterLightbox
      open={Boolean(zoomPoster)}
      movie={zoomPoster}
      onClose={() => setZoomPoster(null)}
    />
    <CastLightbox
      open={Boolean(zoomPerson)}
      person={zoomPerson}
      onClose={() => setZoomPerson(null)}
    />
    </>
  );
}
