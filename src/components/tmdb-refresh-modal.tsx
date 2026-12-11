"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Film,
  Loader2,
  RefreshCw,
  ShieldOff,
  Sparkles,
  Undo2,
} from "lucide-react";
import type {
  BlacklistEntry,
  Movie,
  MovieDraft,
  SeasonInfo,
} from "@/lib/types";
import type { TmdbDetails, TmdbSearchItem } from "@/lib/tmdb";
import { pickBestTmdbMatch } from "@/lib/tmdb-match";
import {
  cn,
  emptyMovieDraft,
  normalizeTitle,
  parseTrailerKey,
  plural,
  titlesEqual,
} from "@/lib/utils";
import { Badge, Button, Modal } from "./ui";
import { PosterLightbox } from "./poster-lightbox";
import type { PosterData } from "./poster";

export interface TmdbPatch {
  movieId: string;
  patch: Partial<Movie>;
}

interface Change {
  key: string;
  label: string;
  before: string;
  after: string;
  patch: Partial<Movie>;
}

interface Row {
  movie: Movie;
  changes: Change[];
  error?: string;
}

interface NewPart {
  tmdbId: number;
  kind: "movie" | "tv";
  title: string;
  originalTitle: string;
  year: number;
  posterUrl: string;
  overview: string;
  collectionId: number;
  collectionName: string;
}

function asText(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
  return String(value);
}

function arrayKey(value: unknown) {
  if (!Array.isArray(value)) return "";
  return value
    .map((item) => String(item).trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join("|");
}

function sameValue(
  before: unknown,
  after: unknown,
  options?: { title?: boolean },
) {
  if (Array.isArray(before) || Array.isArray(after)) {
    return arrayKey(before) === arrayKey(after);
  }
  if (typeof before === "number" || typeof after === "number") {
    const a = Number(before);
    const b = Number(after);
    if (Number.isFinite(a) && Number.isFinite(b)) return a === b;
  }
  const left = String(before ?? "").trim();
  const right = String(after ?? "").trim();
  // Названия сравниваем мягче: «Холодное сердце-2» и «Холодное сердце 2»,
  // «Шрек 3» и «Шрек третий» — это одно и то же, замену предлагать не нужно.
  if (options?.title) return titlesEqual(left, right);
  return left.toLowerCase() === right.toLowerCase();
}

function seasonKey(list: SeasonInfo[] | undefined) {
  return (list ?? [])
    .map((season) => `${season.season}:${season.episodes}`)
    .join("|");
}

function movieKind(movie: Movie): "movie" | "tv" {
  if (movie.tmdbKind === "movie" || movie.tmdbKind === "tv") {
    return movie.tmdbKind;
  }
  if (movie.seasonsTotal || movie.episodesTotal) return "tv";
  if (
    movie.type === "series" ||
    movie.type === "anime" ||
    movie.type === "dorama" ||
    movie.type === "animatedSeries"
  ) {
    return "tv";
  }
  return "movie";
}

function buildChanges(
  movie: Movie,
  details: TmdbDetails,
  match?: { kind: "movie" | "tv"; tmdbId: number },
): Change[] {
  const changes: Change[] = [];
  const add = (
    field: string,
    label: string,
    before: unknown,
    after: unknown,
    patch: Partial<Movie>,
    options?: {
      allowEmptyAfter?: boolean;
      displayBefore?: string;
      displayAfter?: string;
      title?: boolean;
    },
  ) => {
    const next = after === null || after === undefined ? "" : after;
    if (
      !options?.allowEmptyAfter &&
      (next === "" || (Array.isArray(next) && next.length === 0))
    ) {
      return;
    }
    if (sameValue(before, next, options)) return;
    changes.push({
      key: `${movie.id}:${field}`,
      label,
      before: options?.displayBefore ?? asText(before),
      after: options?.displayAfter ?? asText(next),
      patch,
    });
  };

  // Тайтл без привязки к TMDb: сначала предлагаем привязать, а уже потом
  // обновляем поля. Так в проверку попадают все тайтлы, а не только те,
  // у которых когда-то сохранился tmdbId.
  if (match) {
    changes.push({
      key: `${movie.id}:tmdb`,
      label: "Привязка к TMDb",
      before: "—",
      after: `${match.kind === "tv" ? "Сериал" : "Фильм"} · TMDb #${match.tmdbId}`,
      patch: { tmdbId: match.tmdbId, tmdbKind: match.kind },
    });
  }

  add("title", "Название", movie.title, details.title, {
    title: details.title,
  }, { title: true });
  add(
    "originalTitle",
    "Оригинальное название",
    movie.originalTitle,
    details.originalTitle,
    { originalTitle: details.originalTitle },
    { title: true },
  );
  add("year", "Год", movie.year, details.year || "", {
    year: details.year,
  });
  add("country", "Страна", movie.country, details.country, {
    country: details.country,
  });
  const companyNames = details.companies.map((company) => company.name);
  add("companies", "Компании", movie.companies, companyNames, {
    companies: companyNames,
  });
  add("genres", "Жанры", movie.genres, details.genres, {
    genres: details.genres,
  });
  add("description", "Описание", movie.description, details.overview, {
    description: details.overview,
  });
  add("posterUrl", "Постер", movie.posterUrl, details.posterUrl, {
    posterUrl: details.posterUrl,
  });
  if (details.durationMin) {
    add(
      "durationMin",
      "Длительность",
      movie.durationMin ?? 0,
      details.durationMin,
      { durationMin: details.durationMin },
      {
        displayBefore: movie.durationMin ? `${movie.durationMin} мин` : "—",
        displayAfter: `${details.durationMin} мин`,
      },
    );
  }
  add("directors", "Режиссёры", movie.directors, details.directors, {
    directors: details.directors,
  });
  add("actors", "Главные актёры", movie.actors, details.actors, {
    actors: details.actors,
  });
  // Роли и фото актёров сравниваем отдельно: это список объектов, а не
  // строк, поэтому обычное сравнение массивов здесь не подходит.
  const castKey = (
    list: { name: string; character: string; profileUrl?: string }[] | undefined,
  ) =>
    (list ?? [])
      .map((person) => `${person.name}|${person.character}|${person.profileUrl ?? ""}`)
      .join("~");
  const nextCast = details.cast ?? [];
  if (nextCast.length > 0 && castKey(movie.cast) !== castKey(nextCast)) {
    // Одни только числа «12 чел. → 12 чел.» ничего не объясняют: показываем
    // имена, чтобы было видно, кто именно добавился или сменился. Если имена
    // те же, а изменились роли или фото — так и пишем.
    const castSummary = (
      list: { name: string; character: string; profileUrl?: string }[] | undefined,
    ) => {
      if (!list?.length) return "—";
      const names = list.slice(0, 4).map((person) => person.name);
      return `${list.length} чел.: ${names.join(", ")}${
        list.length > 4 ? "…" : ""
      }`;
    };
    const beforeCast = movie.cast ?? [];
    const sameNames =
      beforeCast.length === nextCast.length &&
      beforeCast.every((person, index) => person.name === nextCast[index].name);
    changes.push({
      key: `${movie.id}:cast`,
      label: "Актёры и роли",
      before: castSummary(beforeCast),
      after: `${castSummary(nextCast)}${
        sameNames ? " · обновлены роли и фото" : ""
      }`,
      patch: { cast: nextCast },
    });
  }
  add("ageRating", "Возрастной рейтинг", movie.ageRating, details.ageRating, {
    ageRating: details.ageRating,
  });

  // Сравниваем именно ключ YouTube, иначе «было/стало» показывает ссылку и
  // ключ как разные значения и предлагает обновление каждый раз.
  const currentTrailer = parseTrailerKey(movie.trailerKey);
  if (details.trailerKey && currentTrailer !== details.trailerKey) {
    changes.push({
      key: `${movie.id}:trailerKey`,
      label: "Трейлер",
      before: currentTrailer
        ? `youtube.com/watch?v=${currentTrailer}`
        : "—",
      after: `youtube.com/watch?v=${details.trailerKey}`,
      patch: { trailerKey: details.trailerKey },
    });
  }

  if (details.seasonEpisodes.length > 0) {
    const before = seasonKey(movie.seasonEpisodes);
    const after = seasonKey(details.seasonEpisodes);
    const totalSeasons = details.seasonEpisodes.length;
    const lastSeason = details.seasonEpisodes[totalSeasons - 1];
    if (before !== after || movie.seasonsTotal !== totalSeasons) {
      changes.push({
        key: `${movie.id}:seasonEpisodes`,
        label: "Сезоны и серии",
        before: before
          ? `${movie.seasonEpisodes?.length ?? 0} сез.`
          : "—",
        after: `${totalSeasons} ${plural(
          totalSeasons,
          "сезон",
          "сезона",
          "сезонов",
        )} · ${details.seasonEpisodes.reduce(
          (sum, season) => sum + season.episodes,
          0,
        )} сер.`,
        patch: {
          seasonEpisodes: details.seasonEpisodes,
          seasonsTotal: totalSeasons,
          episodesTotal: lastSeason?.episodes ?? movie.episodesTotal,
        },
      });
    }
  }
  if (details.collectionId && !movie.collectionTmdbId) {
    add(
      "collection",
      "Коллекция",
      movie.collection,
      details.collectionName,
      {
        collection: details.collectionName,
        collectionTmdbId: details.collectionId,
      },
    );
  }
  return changes;
}

async function fetchDetails(kind: "movie" | "tv", id: number) {
  const response = await fetch(`/api/tmdb?kind=${kind}&id=${id}`);
  if (!response.ok) throw new Error("TMDb ответил ошибкой");
  const data = (await response.json()) as { item?: TmdbDetails };
  if (!data.item) throw new Error("Пустая карточка");
  return data.item;
}

// Ищем тайтл по названию и году. Это нужно для старых записей без tmdbId:
// иначе «Обновить из TMDb» проверял только 123 тайтла из 709.
async function searchMatch(movie: Movie) {
  const target = {
    title: movie.title,
    originalTitle: movie.originalTitle,
    year: movie.year,
    kind: movieKind(movie),
  };
  const trySearch = async (query: string) => {
    const response = await fetch(`/api/tmdb?q=${encodeURIComponent(query)}`);
    if (!response.ok) return null;
    const data = (await response.json()) as { items?: TmdbSearchItem[] };
    return pickBestTmdbMatch(data.items ?? [], target);
  };

  const byTitle = await trySearch(movie.title);
  if (byTitle) return byTitle;
  if (
    movie.originalTitle &&
    normalizeTitle(movie.originalTitle) !== normalizeTitle(movie.title)
  ) {
    return trySearch(movie.originalTitle);
  }
  return null;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
) {
  const results: R[] = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (true) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run()),
  );
  return results;
}

export function TmdbRefreshModal({
  open,
  onClose,
  movies,
  allOwnMovies,
  blacklist,
  currentUserId,
  ownerName,
  onApply,
  onAddParts,
  onBlacklist,
  onUnblacklist,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  // Только свои тайтлы: обновление никогда не трогает чужие листы.
  movies: Movie[];
  allOwnMovies: Movie[];
  blacklist: BlacklistEntry[];
  currentUserId: string;
  ownerName: string;
  onApply: (patches: TmdbPatch[]) => void;
  onAddParts: (drafts: MovieDraft[]) => void;
  onBlacklist: (input: {
    tmdbId: number;
    kind: "movie" | "tv";
    title: string;
  }) => void;
  onUnblacklist: (tmdbId: number, kind: "movie" | "tv") => void;
  onToast: (message: string, tone?: "success" | "error") => void;
}) {
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [rows, setRows] = useState<Row[]>([]);
  const [newParts, setNewParts] = useState<NewPart[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [blacklistOpen, setBlacklistOpen] = useState(false);
  const [searchMissing, setSearchMissing] = useState(true);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [zoomPoster, setZoomPoster] = useState<PosterData | null>(null);
  // На 500+ тайтлов рисовать все строки сразу тяжело. Показываем порциями,
  // чтобы окно открывалось и листалось без рывков.
  const [visibleLimit, setVisibleLimit] = useState(80);
  // Номер текущей проверки. Если окно закрыли или запустили новую проверку,
  // старый запуск перестаёт обновлять экран — иначе два запуска одновременно
  // перебивают друг друга, и окно начинает дёргаться.
  const runIdRef = useRef(0);

  const ownBlacklist = useMemo(
    () => blacklist.filter((entry) => entry.ownerId === currentUserId),
    [blacklist, currentUserId],
  );

  const load = useCallback(async () => {
    const runId = ++runIdRef.current;
    const isCurrent = () => runIdRef.current === runId;
    setLoading(true);
    setError("");
    setRows([]);
    setNewParts([]);
    setSelected(new Set());
    setVisibleLimit(80);
    setProgress({ done: 0, total: movies.length });

    const results: (Row | undefined)[] = new Array(movies.length);
    const seenTmdb = new Set(
      allOwnMovies
        .map((movie) => movie.tmdbId)
        .filter((id): id is number => typeof id === "number"),
    );
    const seenTitles = new Set(
      allOwnMovies.map(
        (movie) => `${normalizeTitle(movie.title)}:${movie.year || 0}`,
      ),
    );
    const collections = new Map<number, string>();
    for (const movie of allOwnMovies) {
      if (movie.collectionTmdbId) {
        collections.set(
          movie.collectionTmdbId,
          movie.collection.trim() || "Коллекция",
        );
      }
    }

    // Проверяем все свои тайтлы, а не только те, у которых уже есть tmdbId.
    // Для старых записей ищем совпадение по названию и году.
    let doneCount = 0;
    let lastFlush = 0;
    // На 500+ тайтлов обновлять окно после каждого ответа слишком дорого:
    // перерисовываем список не чаще, чем раз в 150 мс.
    const flush = (force = false) => {
      if (!isCurrent()) return;
      const now = Date.now();
      if (!force && now - lastFlush < 150) return;
      lastFlush = now;
      setRows(results.filter((row): row is Row => Boolean(row)));
      setProgress({ done: doneCount, total: movies.length });
    };
    await mapLimit(movies, 4, async (movie, index) => {
      // Окно закрыли или запустили новую проверку — не тратим сеть впустую.
      if (!isCurrent()) return;
      try {
        let details: TmdbDetails | null = null;
        let match: { kind: "movie" | "tv"; tmdbId: number } | undefined;

        if (movie.tmdbId) {
          details = await fetchDetails(movieKind(movie), movie.tmdbId);
        } else if (searchMissing) {
          const found = await searchMatch(movie);
          if (!found) {
            results[index] = {
              movie,
              changes: [],
              error: "Не найден в TMDb — проверьте название и год",
            };
            return;
          }
          // Этот номер TMDb уже занят другим своим тайтлом. Привязать его
          // повторно нельзя: база не разрешает два тайтла с одним TMDb ID.
          if (seenTmdb.has(found.tmdbId)) {
            results[index] = {
              movie,
              changes: [],
              error:
                "Этот тайтл в TMDb уже привязан к другому тайтлу на полке — объедините дубликаты вручную",
            };
            return;
          }
          match = { kind: found.kind, tmdbId: found.tmdbId };
          details = await fetchDetails(found.kind, found.tmdbId);
        } else {
          results[index] = {
            movie,
            changes: [],
            error: "Нет привязки к TMDb",
          };
          return;
        }

        const changes = buildChanges(movie, details, match);
        if (details.collectionId) {
          collections.set(
            details.collectionId,
            movie.collection.trim() || details.collectionName || "Коллекция",
          );
        }
        results[index] = { movie, changes };
      } catch {
        results[index] = {
          movie,
          changes: [],
          error: "Не удалось получить данные из TMDb",
        };
      } finally {
        doneCount += 1;
        flush(doneCount === movies.length);
      }
    });

    if (!isCurrent()) return;

    const finalRows = results.filter((row): row is Row => Boolean(row));
    const partKeys = new Set<string>();
    const collected: NewPart[] = [];
    for (const [collectionId, collectionName] of collections) {
      // Пока грузили части коллекций, окно могли закрыть.
      if (!isCurrent()) return;
      try {
        const response = await fetch(`/api/tmdb?collection=${collectionId}`);
        if (!response.ok) continue;
        const data = (await response.json()) as {
          collection?: {
            parts?: {
              tmdbId: number;
              title: string;
              originalTitle: string;
              year: number;
              posterUrl: string;
              overview: string;
            }[];
          };
        };
        for (const part of data.collection?.parts ?? []) {
          const key = `movie-${part.tmdbId}`;
          if (partKeys.has(key)) continue;
          if (seenTmdb.has(part.tmdbId)) continue;
          const titleKey = `${normalizeTitle(part.title)}:${part.year || 0}`;
          if (seenTitles.has(titleKey)) continue;
          if (
            blacklist.some(
              (entry) =>
                entry.ownerId === currentUserId &&
                entry.tmdbId === part.tmdbId &&
                entry.kind === "movie",
            )
          ) {
            continue;
          }
          partKeys.add(key);
          collected.push({
            tmdbId: part.tmdbId,
            kind: "movie",
            title: part.title,
            originalTitle: part.originalTitle,
            year: part.year,
            posterUrl: part.posterUrl,
            overview: part.overview,
            collectionId,
            collectionName,
          });
        }
      } catch {
        // Коллекция могла исчезнуть — остальные всё равно показываем.
      }
    }
    if (!isCurrent()) return;
    setNewParts(collected);
    setRows(finalRows);

    // Предлагаем всё, что нашлось, но каждое изменение можно снять галочкой.
    const keys = new Set<string>();
    finalRows.forEach((row) =>
      row.changes.forEach((change) => keys.add(change.key)),
    );
    collected.forEach((part) => keys.add(`part:movie-${part.tmdbId}`));
    setSelected(keys);
    setLoading(false);
  }, [allOwnMovies, blacklist, currentUserId, movies, searchMissing]);

  useEffect(() => {
    if (!open) {
      // Закрыли окно посреди проверки — отменяем её.
      runIdRef.current += 1;
      return;
    }
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => {
      clearTimeout(timer);
      // Ушли с окна / компонент размонтировался — старый запуск больше не нужен.
      runIdRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- перезагрузка только при открытии окна
  }, [open]);

  const allKeys = useMemo(() => {
    const keys = new Set<string>();
    rows.forEach((row) =>
      row.changes.forEach((change) => keys.add(change.key)),
    );
    newParts.forEach((part) => keys.add(`part:movie-${part.tmdbId}`));
    return keys;
  }, [rows, newParts]);

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const totalChanges = useMemo(
    () => rows.reduce((sum, row) => sum + row.changes.length, 0),
    [rows],
  );
  const unchanged = useMemo(
    () => rows.filter((row) => !row.error && row.changes.length === 0).length,
    [rows],
  );
  const missing = useMemo(
    () => rows.filter((row) => Boolean(row.error)).length,
    [rows],
  );
  const linked = useMemo(
    () =>
      rows.filter((row) =>
        row.changes.some((change) => change.key.endsWith(":tmdb")),
      ).length,
    [rows],
  );
  const visibleRows = useMemo(
    () =>
      showUnchanged
        ? rows
        : rows.filter((row) => row.changes.length > 0 || Boolean(row.error)),
    [rows, showUnchanged],
  );
  const shownRows = useMemo(
    () => visibleRows.slice(0, visibleLimit),
    [visibleRows, visibleLimit],
  );

  const apply = async () => {
    if (selected.size === 0) {
      onToast("Отметьте хотя бы одно изменение", "error");
      return;
    }
    setBusy(true);
    try {
      // Изменения существующих тайтлов.
      const patches: TmdbPatch[] = [];
      for (const row of rows) {
        const patch: Partial<Movie> = {};
        for (const change of row.changes) {
          if (!selected.has(change.key)) continue;
          Object.assign(patch, change.patch);
        }
        if (Object.keys(patch).length > 0) {
          patches.push({ movieId: row.movie.id, patch });
        }
      }
      if (patches.length > 0) onApply(patches);

      // Выбранные новые части коллекций.
      const pickedParts = newParts.filter((part) =>
        selected.has(`part:movie-${part.tmdbId}`),
      );
      const drafts: MovieDraft[] = [];
      for (const part of pickedParts) {
        try {
          const response = await fetch(
            `/api/tmdb?kind=movie&id=${part.tmdbId}`,
          );
          const data = response.ok
            ? ((await response.json()) as { item?: TmdbDetails })
            : {};
          const details = data.item;
          drafts.push(
            emptyMovieDraft({
              tmdbId: part.tmdbId,
              tmdbKind: "movie",
              title: details?.title || part.title,
              originalTitle: details?.originalTitle || part.originalTitle,
              type: details?.type ?? "movie",
              year: details?.year ?? part.year,
              genres: details?.genres ?? [],
              country: details?.country ?? "",
              companies: (details?.companies ?? []).map(
                (company) => company.name,
              ),
              description: details?.overview || part.overview || "",
              posterUrl: details?.posterUrl || part.posterUrl || "",
              directors: details?.directors ?? [],
              actors: details?.actors ?? [],
              cast: details?.cast ?? [],
              ageRating: details?.ageRating ?? "",
              durationMin: details?.durationMin ?? null,
              collection: part.collectionName,
              collectionTmdbId: part.collectionId,
              trailerKey: details?.trailerKey ?? null,
            }),
          );
        } catch {
          drafts.push(
            emptyMovieDraft({
              tmdbId: part.tmdbId,
              tmdbKind: "movie",
              title: part.title,
              originalTitle: part.originalTitle,
              year: part.year,
              description: part.overview,
              posterUrl: part.posterUrl,
              collection: part.collectionName,
              collectionTmdbId: part.collectionId,
            }),
          );
        }
      }
      if (drafts.length > 0) onAddParts(drafts);

      onToast(
        `Применено изменений: ${selected.size} — проверьте историю тайтлов`,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Обновить из TMDb"
      description={
        <>
          Сначала посмотрите, что изменится, и снимите галочки с лишнего.
          Обновляются только <strong className="text-ink">ваши</strong> тайтлы
          — лист «{ownerName}». Чужие данные не трогаем.
        </>
      }
      footer={
        <>
          <span className="mr-auto text-[10.5px] text-faint">
            {loading
              ? `Проверяем TMDb… ${progress.done} из ${progress.total}`
              : `Проверено ${rows.length} из ${movies.length} · выбрано ${selected.size} из ${allKeys.size}`}
          </span>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Отмена
          </Button>
          <Button
            variant="primary"
            onClick={() => void apply()}
            disabled={loading || busy || selected.size === 0}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Применить выбранное
          </Button>
        </>
      }
    >
      <div className="space-y-4 px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelected(new Set(allKeys))}
            disabled={loading || allKeys.size === 0}
          >
            <Check className="h-3.5 w-3.5" />
            Выбрать всё
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelected(new Set())}
            disabled={loading || selected.size === 0}
          >
            <Undo2 className="h-3.5 w-3.5" />
            Снять всё
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", loading && "animate-spin")}
            />
            Проверить снова
          </Button>
          <Badge tone="neutral">
            {totalChanges}{" "}
            {plural(totalChanges, "изменение", "изменения", "изменений")}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-[10px] text-muted">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={searchMissing}
              onChange={(event) => setSearchMissing(event.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
            />
            Искать в TMDb тайтлы без привязки
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showUnchanged}
              onChange={(event) => setShowUnchanged(event.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
            />
            Показывать без изменений
          </label>
          <span className="ml-auto tabular-nums text-faint">
            Проверено {rows.length} из {movies.length}
            {linked > 0 ? ` · привязано ${linked}` : ""}
            {unchanged > 0 ? ` · без изменений ${unchanged}` : ""}
            {missing > 0 ? ` · не найдено ${missing}` : ""}
          </span>
        </div>
        {searchMissing && (
          <p className="text-[9.5px] leading-relaxed text-faint">
            Для старых тайтлов без TMDb сайт ищет совпадение по названию и году.
            Если название не нашлось, проверьте его вручную или поправьте год.
          </p>
        )}

        {error && (
          <p className="rounded-lg border border-negative/30 bg-negative/10 px-3 py-2 text-[11px] text-negative">
            {error}
          </p>
        )}
        {loading && (
          <p className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[11px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
            Сравниваем ваши тайтлы с TMDb. Это может занять несколько секунд.
          </p>
        )}

        {!loading && rows.length === 0 && (
          <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[11.5px] text-faint">
            Нет тайтлов с TMDb — обновлять нечего.
          </p>
        )}

        {!loading && rows.length > 0 && visibleRows.length === 0 && (
          <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[11.5px] text-faint">
            Все проверенные тайтлы уже совпадают с TMDb. Включите «Показывать
            без изменений», если хотите увидеть их список.
          </p>
        )}

        {shownRows.map((row) => (
          <div
            key={row.movie.id}
            className="overflow-hidden rounded-xl border border-line bg-surface"
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/60 px-3 py-2">
              {row.movie.posterUrl ? (
                <button
                  type="button"
                  title="Увеличить постер"
                  onClick={() =>
                    setZoomPoster({
                      title: row.movie.title,
                      type: row.movie.type,
                      year: row.movie.year,
                      posterUrl: row.movie.posterUrl,
                    })
                  }
                  className="h-10 w-7 shrink-0 cursor-zoom-in overflow-hidden rounded bg-surface-3 transition hover:brightness-110"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси */}
                  <img
                    src={row.movie.posterUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </button>
              ) : (
                <Film className="h-3.5 w-3.5 text-accent" />
              )}
              <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink">
                {row.movie.title}
                <span className="ml-1.5 text-[10px] font-normal text-faint">
                  {row.movie.year || ""}
                </span>
              </p>
              {row.changes.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const keys = row.changes.map((change) => change.key);
                    const allOn = keys.every((key) => selected.has(key));
                    setSelected((prev) => {
                      const next = new Set(prev);
                      keys.forEach((key) =>
                        allOn ? next.delete(key) : next.add(key),
                      );
                      return next;
                    });
                  }}
                  className="text-[10px] font-semibold text-accent hover:underline"
                >
                  {row.changes.every((change) => selected.has(change.key))
                    ? "Снять"
                    : "Выбрать"}
                </button>
              ) : (
                <span className="text-[10px] text-faint">
                  {row.error ?? "Всё актуально"}
                </span>
              )}
            </div>

            {row.changes.length > 0 && (
              <div className="divide-y divide-line/60">
                {row.changes.map((change) => {
                  const on = selected.has(change.key);
                  return (
                    <label
                      key={change.key}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 px-3 py-2 transition",
                        on ? "bg-accent-soft/30" : "hover:bg-surface-2/60",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(change.key)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--accent)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-bold uppercase tracking-[0.08em] text-faint">
                          {change.label}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] leading-snug">
                          <span className="max-w-full break-words text-muted line-through decoration-negative/40">
                            {change.before}
                          </span>
                          <span className="shrink-0 text-[11px] font-semibold text-faint">
                            →
                          </span>
                          <span className="max-w-full break-words font-semibold text-ink">
                            {change.after}
                          </span>
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {visibleRows.length > shownRows.length && (
          <button
            type="button"
            onClick={() => setVisibleLimit((value) => value + 80)}
            className="w-full rounded-xl border border-dashed border-line px-4 py-2.5 text-[11px] font-semibold text-accent transition hover:border-accent/40 hover:bg-accent-soft/20"
          >
            Показать ещё {Math.min(80, visibleRows.length - shownRows.length)} из{" "}
            {visibleRows.length - shownRows.length}
          </button>
        )}

        {newParts.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-accent/30 bg-accent-soft/20">
            <div className="flex items-center gap-2 border-b border-accent/20 px-3 py-2">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <p className="text-[12px] font-semibold text-ink">
                Новые части коллекций
              </p>
              <Badge tone="accent">{newParts.length}</Badge>
            </div>
            <div className="divide-y divide-line/60">
              {newParts.map((part) => {
                const key = `part:movie-${part.tmdbId}`;
                const on = selected.has(key);
                return (
                  <div
                    key={key}
                    className="flex items-center gap-2.5 px-3 py-2"
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggle(key)}
                      className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--accent)]"
                      aria-label={`Добавить «${part.title}»`}
                    />
                    <button
                      type="button"
                      title="Увеличить постер"
                      onClick={() =>
                        part.posterUrl
                          ? setZoomPoster({
                              title: part.title,
                              type: part.kind === "tv" ? "series" : "movie",
                              year: part.year,
                              posterUrl: part.posterUrl,
                            })
                          : undefined
                      }
                      className="h-12 w-8 shrink-0 cursor-zoom-in overflow-hidden rounded bg-surface-3 transition hover:brightness-110"
                    >
                      {part.posterUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
                        <img
                          src={part.posterUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : null}
                    </button>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-semibold text-ink">
                        {part.title}
                      </span>
                      <span className="block text-[9.5px] text-faint">
                        {part.year || "год неизвестен"} · в коллекцию «
                        {part.collectionName}»
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onBlacklist({
                          tmdbId: part.tmdbId,
                          kind: part.kind,
                          title: part.title,
                        });
                        setNewParts((prev) =>
                          prev.filter((item) => item.tmdbId !== part.tmdbId),
                        );
                        setSelected((prev) => {
                          const next = new Set(prev);
                          next.delete(key);
                          return next;
                        });
                      }}
                      title="Скрыть из будущих обновлений"
                      className="shrink-0 rounded-lg border border-line px-2 py-1 text-[9.5px] font-semibold text-muted transition hover:border-negative/40 hover:text-negative"
                    >
                      В чёрный список
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Чёрный список — отдельная часть того же окна. */}
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <button
            type="button"
            onClick={() => setBlacklistOpen((value) => !value)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-surface-2/60"
          >
            <ShieldOff className="h-3.5 w-3.5 text-muted" />
            <span className="flex-1 text-[11.5px] font-semibold text-ink">
              Чёрный список
            </span>
            <Badge tone="neutral">{ownBlacklist.length}</Badge>
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 text-faint transition",
                blacklistOpen && "rotate-180",
              )}
            />
          </button>
          {blacklistOpen && (
            <div className="border-t border-line">
              {ownBlacklist.length === 0 ? (
                <p className="px-3 py-3 text-[10.5px] leading-relaxed text-faint">
                  Пусто. Сюда попадают новые части, которые вы скрыли — они
                  перестанут предлагаться при обновлении, но останутся в TMDb.
                </p>
              ) : (
                <div className="divide-y divide-line/60">
                  {ownBlacklist.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center gap-2 px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                        {entry.title || `TMDb #${entry.tmdbId}`}
                        <span className="ml-1.5 text-[9.5px] text-faint">
                          {entry.kind === "tv" ? "сериал" : "фильм"}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onUnblacklist(entry.tmdbId, entry.kind)}
                        className="shrink-0 text-[10px] font-semibold text-accent hover:underline"
                      >
                        Убрать из списка
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <PosterLightbox
        open={Boolean(zoomPoster)}
        movie={zoomPoster}
        onClose={() => setZoomPoster(null)}
      />
    </Modal>
  );
}
