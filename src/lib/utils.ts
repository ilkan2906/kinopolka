import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  CUSTOM_TYPE_PREFIX,
  DEFAULT_COLUMN_ORDER,
  ROLE_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
} from "./constants";
import type {
  KeyField,
  MediaType,
  Movie,
  MovieDraft,
  TableColumnKey,
  TypeDef,
  UserRole,
  WatchStatus,
} from "./types";
import { normalizeRewatches } from "./rewatches";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now()
    .toString(36)
    .slice(-4)}`;
}

export function hashString(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function plural(
  count: number,
  one: string,
  few: string,
  many: string,
) {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

export function asDate(value?: string | null) {
  if (!value) return null;
  const normalized = value.length === 10 ? `${value}T12:00:00` : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value?: string | null, withYear = true) {
  const date = asDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  })
    .format(date)
    .replace(".", "");
}

export function formatDateShort(value?: string | null) {
  const date = asDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

export function formatDateTime(value: string) {
  const date = asDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(".", "");
}

export function relativeTime(value: string) {
  const date = asDate(value);
  if (!date) return "—";
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "только что";
  if (minutes < 60) return `${minutes} мин назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "вчера";
  if (days < 7) return `${days} дн назад`;
  return formatDate(value);
}

export function formatMinutes(minutes?: number | null) {
  if (!minutes || minutes <= 0) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} мин`;
  if (!rest) return `${hours} ч`;
  return `${hours} ч ${rest} мин`;
}

export function isSeries(movie: Pick<Movie, "seasonsTotal" | "episodesTotal">) {
  return Boolean(movie.seasonsTotal || movie.episodesTotal);
}

// «Просмотрено» и «просмотрено, будет продолжение» — это уже целиком
// пройденный тайтл, поэтому прогресс должен быть 100 %, даже если человек
// не отмечал последнюю серию вручную.
export function isFullyWatched(movie: Pick<Movie, "status">) {
  return (
    movie.status === "watched" ||
    movie.status === "rewatch" ||
    movie.status === "watched_continue"
  );
}

// Сколько серий в конкретном сезоне. Если TMDb дал таблицу сезонов —
// берём точное число, иначе — общее «серий в сезоне».
export function episodesInSeason(
  movie: Pick<Movie, "seasonEpisodes" | "episodesTotal">,
  season: number,
) {
  const list = movie.seasonEpisodes ?? [];
  if (list.length > 0) {
    return Math.max(
      0,
      list.find((item) => item.season === season)?.episodes ?? 0,
    );
  }
  return Math.max(0, movie.episodesTotal || 0);
}

export function watchedEpisodes(
  movie: Pick<
    Movie,
    | "status"
    | "seasonsTotal"
    | "seasonCurrent"
    | "episodesTotal"
    | "episodeCurrent"
    | "seasonEpisodes"
    | "trackEpisodes"
  >,
) {
  const total = totalEpisodes(movie);
  if (!total) return 0;
  if (isFullyWatched(movie)) return total;

  const currentSeason = Math.max(1, movie.seasonCurrent || 1);
  let watched = 0;
  for (let season = 1; season < currentSeason; season += 1) {
    watched += episodesInSeason(movie, season);
  }
  const inCurrent = episodesInSeason(movie, currentSeason);
  watched += Math.min(inCurrent, Math.max(0, movie.episodeCurrent || 0));
  return Math.min(total, watched);
}

export function totalEpisodes(
  movie: Pick<
    Movie,
    "seasonsTotal" | "episodesTotal" | "seasonEpisodes" | "trackEpisodes"
  >,
) {
  // Хронометраж выключен — серии не считаются, пока человек сам не включит.
  if (movie.trackEpisodes === false) return 0;
  const list = movie.seasonEpisodes ?? [];
  if (list.length > 0) {
    return list.reduce(
      (sum, season) => sum + Math.max(0, season.episodes || 0),
      0,
    );
  }
  if (!movie.episodesTotal) return 0;
  return (movie.seasonsTotal || 1) * movie.episodesTotal;
}

export function seriesProgress(
  movie: Pick<
    Movie,
    | "status"
    | "seasonsTotal"
    | "seasonCurrent"
    | "episodesTotal"
    | "episodeCurrent"
    | "seasonEpisodes"
    | "trackEpisodes"
  >,
) {
  const total = totalEpisodes(movie);
  if (!total) return 0;
  if (isFullyWatched(movie)) return 100;
  return Math.min(100, (watchedEpisodes(movie) / total) * 100);
}

export function formatSeriesPosition(
  movie: Pick<
    Movie,
    | "seasonsTotal"
    | "seasonCurrent"
    | "episodesTotal"
    | "episodeCurrent"
    | "seasonEpisodes"
  >,
) {
  const total = totalEpisodes(movie);
  if (!total) return "—";
  const seasons = movie.seasonEpisodes?.length || movie.seasonsTotal || 1;
  if (seasons > 1) {
    const inSeason = episodesInSeason(movie, movie.seasonCurrent || 1);
    return `S${movie.seasonCurrent || 1} E${movie.episodeCurrent || 0}${
      inSeason ? ` / ${inSeason}` : ""
    }`;
  }
  return `${movie.episodeCurrent || 0} / ${total} сер.`;
}

export function advanceEpisode(
  movie: Pick<
    Movie,
    | "seasonsTotal"
    | "seasonCurrent"
    | "episodesTotal"
    | "episodeCurrent"
    | "seasonEpisodes"
  >,
) {
  const season = Math.max(1, movie.seasonCurrent || 1);
  const seasonTotal =
    movie.seasonEpisodes?.length || Math.max(1, movie.seasonsTotal || 1);
  const episode = Math.max(0, movie.episodeCurrent || 0);
  const episodesTotal = episodesInSeason(movie, season);
  if (!episodesTotal) return null;
  if (episode < episodesTotal) {
    return { episodeCurrent: episode + 1 };
  }
  if (season < seasonTotal) {
    return { seasonCurrent: season + 1, episodeCurrent: 1 };
  }
  return null;
}

export function allEpisodesPatch(
  movie: Pick<
    Movie,
    "seasonsTotal" | "episodesTotal" | "seasonEpisodes"
  >,
) {
  const seasons = movie.seasonEpisodes?.length || Math.max(1, movie.seasonsTotal || 1);
  return {
    seasonCurrent: seasons,
    episodeCurrent: episodesInSeason(movie, seasons),
  };
}

// Принимаем и полную ссылку YouTube, и сам ключ — храним только ключ.
export function parseTrailerKey(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return null;
  const match = trimmed.match(
    /(?:[?&]v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{6,})/,
  );
  if (match) return match[1];
  if (/^[A-Za-z0-9_-]{6,}$/.test(trimmed)) return trimmed;
  return null;
}

export function trailerEmbedUrl(
  value: string | null | undefined,
): string | null {
  const key = parseTrailerKey(value);
  return key ? `https://www.youtube-nocookie.com/embed/${key}` : null;
}

export function emptyMovieDraft(
  overrides: Partial<MovieDraft> = {},
): MovieDraft {
  return {
    tmdbId: null,
    tmdbKind: null,
    title: "",
    originalTitle: "",
    type: "movie",
    status: "want",
    year: new Date().getFullYear(),
    genres: [],
    country: "",
    companies: [],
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
    ...overrides,
  };
}

export function namesLine(value: string[] | undefined | null, limit?: number) {
  if (!value || value.length === 0) return "";
  const names = limit ? value.slice(0, limit) : value;
  return names.join(", ");
}

// Ключевые поля, за заполненностью которых следит полка. Порядок совпадает
// с формой тайтла, чтобы человек быстро находил нужное поле.
export const KEY_FIELD_OPTIONS: { key: KeyField; label: string }[] = [
  { key: "originalTitle", label: "Оригинальное название" },
  { key: "year", label: "Год" },
  { key: "country", label: "Страна" },
  { key: "companies", label: "Компании / студии" },
  { key: "genres", label: "Жанры" },
  { key: "directors", label: "Режиссёры" },
  { key: "actors", label: "Главные актёры" },
  { key: "ageRating", label: "Возраст" },
  { key: "description", label: "Описание" },
];

export function isKeyFieldEmpty(movie: Movie, field: KeyField) {
  switch (field) {
    case "title":
      // Название — обязательная основа строки, но пустоту этого поля не
      // подсвечиваем: у старых записей оно могло остаться пустым.
      return false;
    case "originalTitle":
      return !movie.originalTitle.trim();
    case "year":
      return !movie.year;
    case "country":
      return !movie.country.trim();
    case "companies":
      return !(movie.companies ?? []).length;
    case "genres":
      return !movie.genres.length;
    case "directors":
      return !movie.directors.length;
    case "actors":
      return !movie.actors.length;
    case "ageRating":
      return !movie.ageRating.trim();
    case "description":
      return !movie.description.trim();
    case "trailerKey":
      // Трейлер и хронометраж — необязательные поля, их пустота не ошибка.
      return false;
    case "duration":
      return false;
    default:
      return false;
  }
}

export function missingKeyFields(movie: Movie) {
  return KEY_FIELD_OPTIONS.filter((field) =>
    isKeyFieldEmpty(movie, field.key),
  ).map((field) => field.key);
}

export function missingKeyFieldLabels(movie: Movie) {
  return KEY_FIELD_OPTIONS.filter((field) =>
    isKeyFieldEmpty(movie, field.key),
  ).map((field) => field.label);
}

// У мультфильмов и аниме TMDb хранит актёров озвучки в обычном списке cast.
// Меняем только подпись, чтобы человек понимал, что это за люди.
export function isVoiceCast(movie: Pick<Movie, "type" | "genres">) {
  if (movie.type === "anime" || movie.type === "animatedSeries") return true;
  return movie.genres.some((genre) => /мульт|анимац/i.test(genre));
}

export function formatRuntime(movie: Movie) {
  const seasonList = movie.seasonEpisodes ?? [];
  const seasons = seasonList.length || movie.seasonsTotal || 0;
  const total =
    seasonList.length > 0
      ? seasonList.reduce((sum, item) => sum + Math.max(0, item.episodes), 0)
      : (movie.episodesTotal ?? 0) * Math.max(1, seasons);
  if (seasons > 0 && total > 0) {
    const per = movie.episodeDurationMin
      ? ` × ${movie.episodeDurationMin} мин`
      : "";
    return `${seasons} ${plural(
      seasons,
      "сезон",
      "сезона",
      "сезонов",
    )} · ${total} сер.${per}`;
  }
  if (movie.durationMin) return `${movie.durationMin} мин`;
  return "—";
}

export function formatDateRange(start: string, end: string) {
  if (!start && !end) return "—";
  if (start && end && start === end) return formatDate(start);
  if (start && end) return `${formatDate(start)} — ${formatDate(end)}`;
  if (start) return `с ${formatDate(start)}`;
  return `до ${formatDate(end)}`;
}

export function totalWatchedMinutes(movie: Movie) {
  if (totalEpisodes(movie) > 0) {
    return watchedEpisodes(movie) * (movie.episodeDurationMin || 0);
  }
  if (isFullyWatched(movie) || movie.status === "watching") {
    return movie.durationMin || 0;
  }
  return 0;
}

export function formatHours(minutes: number) {
  const hours = Math.round(minutes / 60);
  return `${hours.toLocaleString("ru-RU")} ч`;
}

export function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function typeLabel(type: MediaType, customTypes: TypeDef[] = []) {
  if (TYPE_LABELS[type]) return TYPE_LABELS[type];
  const custom = customTypes.find((item) => item.id === type);
  if (custom) return custom.label;
  if (type.startsWith(CUSTOM_TYPE_PREFIX)) {
    return type.slice(CUSTOM_TYPE_PREFIX.length) || "Своё";
  }
  return type;
}

export function statusLabel(status: WatchStatus) {
  return STATUS_LABELS[status] ?? status;
}

export function roleLabel(role: UserRole) {
  return ROLE_LABELS[role] ?? role;
}

export function formatHistoryValue(field: string, value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "rewatches") {
    const list = normalizeRewatches(value);
    if (!list.length) return "—";
    return list
      .map((item, index) => {
        const range = formatDateRange(item.startDate, item.endDate);
        return `#${index + 1}: ${range}`;
      })
      .join("; ");
  }
  if (Array.isArray(value)) {
    return value.length ? value.join(", ") : "—";
  }
  if (field === "type") return typeLabel(String(value));
  if (field === "status")
    return STATUS_LABELS[value as WatchStatus] ?? String(value);
  if (field === "rating") return `${value} / 10`;
  if (field === "startDate" || field === "endDate")
    return formatDate(String(value));
  if (field === "episodeCurrent") return `${value}-я серия`;
  if (field === "episodesWatched") return `${value} сер.`;
  if (field === "episodesTotal") return `${value} сер.`;
  if (field === "episodeDurationMin") return `${value} мин`;
  if (field === "durationMin") return `${value} мин`;
  if (field === "seasonsTotal")
    return `${value} ${plural(Number(value), "сезон", "сезона", "сезонов")}`;
  if (field === "seasonCurrent") return `${value}-й сезон`;
  if (field === "year") return String(value);
  if (field === "listIds") {
    const count = (value as unknown[]).length;
    return count
      ? `${count} ${plural(count, "список", "списка", "списков")}`
      : "—";
  }
  if (typeof value === "boolean") return value ? "да" : "нет";
  return String(value);
}

export function moviesToCsv(movies: Movie[], types: TypeDef[] = []) {
  const headers = [
    "Название",
    "Оригинальное название",
    "Тип",
    "Статус",
    "Год",
    "Жанры",
    "Страна",
    "Режиссёры",
    "Главные актёры",
    "Возрастной рейтинг",
    "Длительность, мин",
    "Сезонов",
    "Сезон остановки",
    "Серий в сезоне",
    "Мин / серия",
    "Серия остановки",
    "Оценка",
    "Комментарий",
    "Дата начала",
    "Дата окончания",
    "Коллекция",
  ];
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = movies.map((movie) => [
    movie.title,
    movie.originalTitle,
    typeLabel(movie.type, types),
    STATUS_LABELS[movie.status],
    movie.year || "",
    movie.genres.join(", "),
    movie.country,
    movie.directors.join(", "),
    movie.actors.join(", "),
    movie.ageRating,
    movie.durationMin ?? "",
    movie.seasonsTotal ?? "",
    movie.seasonsTotal && movie.seasonsTotal > 1 ? movie.seasonCurrent : "",
    movie.episodesTotal ?? "",
    movie.episodeDurationMin ?? "",
    movie.episodesTotal ? movie.episodeCurrent : "",
    movie.rating ?? "",
    movie.comment,
    movie.startDate,
    movie.endDate,
    movie.collection,
  ]);
  // Точка с запятой и BOM — чтобы Excel открыл русский CSV без танцев.
  return (
    "\uFEFF" +
    [headers, ...rows]
      .map((row) => row.map(escape).join(";"))
      .join("\r\n")
  );
}

export function downloadTextFile(
  filename: string,
  content: string,
  type = "application/json",
) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export interface CollectionGroup {
  name: string;
  movies: Movie[];
  watched: number;
}

export interface OwnedCollectionGroup extends CollectionGroup {
  ownerId: string;
}

// Коллекции группируем вместе с владельцем: у двух людей может быть
// коллекция с одинаковым названием, и смешивать их нельзя.
export function groupCollectionsByOwner(
  movies: Movie[],
): OwnedCollectionGroup[] {
  const map = new Map<string, { ownerId: string; name: string; movies: Movie[] }>();
  for (const movie of movies) {
    const name = movie.collection.trim();
    if (!name) continue;
    const key = `${movie.createdBy}:${name.toLowerCase()}`;
    const bucket = map.get(key);
    if (bucket) bucket.movies.push(movie);
    else map.set(key, { ownerId: movie.createdBy, name, movies: [movie] });
  }
  return [...map.values()]
    .map((group) => ({
      ownerId: group.ownerId,
      name: group.name,
      movies: [...group.movies].sort((a, b) => a.year - b.year),
      watched: group.movies.filter(
        (movie) => movie.status === "watched" || movie.status === "rewatch",
      ).length,
    }))
    .sort(
      (a, b) =>
        b.movies.length - a.movies.length ||
        a.name.localeCompare(b.name, "ru"),
    );
}

// Сравнение названий для поиска дублей: регистр, «ё» и знаки препинания не
// должны мешать считать «Гарри Поттер» и «гарри поттер» одним тайтлом.
export function normalizeTitle(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/gi, " ")
    .trim();
}

// Порядок столбцов может прийти из старой версии настроек: в нём не хватает
// новых ключей или есть лишние. Дополняем его до полного списка.
export function normalizeColumnOrder(
  value: TableColumnKey[] | undefined | null,
): TableColumnKey[] {
  const valid = new Set<TableColumnKey>(DEFAULT_COLUMN_ORDER);
  const seen = new Set<TableColumnKey>();
  const result: TableColumnKey[] = [];
  for (const key of value ?? []) {
    if (!valid.has(key) || seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  for (const key of DEFAULT_COLUMN_ORDER) {
    if (!seen.has(key)) result.push(key);
  }
  return result;
}

// Один и тот же тайтл у разных людей: сначала сверяем номер TMDb, а если его
// нет — нормализованное название и год. Так «Гарри Поттер» и «гарри поттер»
// считаются одним фильмом, а ремейк другого года — разными.
export function sameMovieTitle(
  a: { tmdbId?: number | null; title: string; year: number },
  b: { tmdbId?: number | null; title: string; year: number },
) {
  if (a.tmdbId && b.tmdbId && a.tmdbId === b.tmdbId) return true;
  return (
    normalizeTitle(a.title) === normalizeTitle(b.title) &&
    (!a.year || !b.year || Number(a.year) === Number(b.year))
  );
}

// Русские числительные → цифры. Нужно, чтобы «Шрек 3» и «Шрек третий»,
// «Три богатыря» и «3 богатыря» считались одним названием, а не поводом
// предлагать замену при обновлении из TMDb.
const NUMBER_WORDS: Record<string, string> = {
  ноль: "0",
  нулевой: "0",
  один: "1",
  одна: "1",
  одно: "1",
  первый: "1",
  первая: "1",
  первое: "1",
  первые: "1",
  два: "2",
  две: "2",
  второй: "2",
  вторая: "2",
  второе: "2",
  вторые: "2",
  три: "3",
  третий: "3",
  третья: "3",
  третье: "3",
  третьи: "3",
  четыре: "4",
  четвертый: "4",
  четвертая: "4",
  четвертое: "4",
  четвертые: "4",
  пять: "5",
  пятый: "5",
  пятая: "5",
  пятое: "5",
  пятые: "5",
  шесть: "6",
  шестой: "6",
  шестая: "6",
  шестое: "6",
  шестые: "6",
  семь: "7",
  седьмой: "7",
  седьмая: "7",
  седьмое: "7",
  седьмые: "7",
  восемь: "8",
  восьмой: "8",
  восьмая: "8",
  восьмое: "8",
  восьмые: "8",
  девять: "9",
  девятый: "9",
  девятая: "9",
  девятое: "9",
  девятые: "9",
  десять: "10",
  десятый: "10",
  десятая: "10",
  десятое: "10",
  десятые: "10",
  одиннадцать: "11",
  одиннадцатый: "11",
  двенадцать: "12",
  двенадцатый: "12",
  тринадцать: "13",
  тринадцатый: "13",
  четырнадцать: "14",
  четырнадцатый: "14",
  пятнадцать: "15",
  пятнадцатый: "15",
  шестнадцать: "16",
  шестнадцатый: "16",
  семнадцать: "17",
  семнадцатый: "17",
  восемнадцать: "18",
  восемнадцатый: "18",
  девятнадцать: "19",
  девятнадцатый: "19",
  двадцать: "20",
  двадцатый: "20",
  тридцать: "30",
  тридцатый: "30",
  сорок: "40",
  сороковой: "40",
  пятьдесят: "50",
  пятидесятый: "50",
  шестьдесят: "60",
  шестидесятый: "60",
  семьдесят: "70",
  семидесятый: "70",
  восемьдесят: "80",
  восьмидесятый: "80",
  девяносто: "90",
  девяностый: "90",
  сто: "100",
  сотый: "100",
};

// Ключ названия для сравнения: без пунктуации, регистра и разницы между
// цифрой и русским числительным. «Холодное сердце-2» = «Холодное сердце 2».
export function titleKey(value: string) {
  const base = normalizeTitle(value);
  if (!base) return "";
  return base
    .split(" ")
    .map((word) => NUMBER_WORDS[word] ?? word)
    .join(" ");
}

export function titlesEqual(a: string, b: string) {
  if (a === b) return true;
  const left = titleKey(a);
  return Boolean(left) && left === titleKey(b);
}

// ---------------------------------------------------------------------------
// Умный поиск по полке
// ---------------------------------------------------------------------------

// Русские буквы → латиница. Нужно, чтобы «Дисней» и «Disney» считались одним
// словом, а не требовали от человека помнить, как написано в базе.
const RU_TO_LAT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh",
  з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
  п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts",
  ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu",
  я: "ya",
};

export function searchKey(value: string) {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/gi, " ")
    .trim();
}

export function searchTranslit(value: string) {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .split("")
    .map((char) => RU_TO_LAT[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function editDistance(a: string, b: string, limit: number) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost,
      );
      best = Math.min(best, current[j]);
    }
    if (best > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length];
}

// Тайтл связан с TMDb, если у него есть номер TMDb или явные следы данных
// TMDb. У старых добавлений номер не сохранялся, но постер, коллекция или
// трейлер пришли из TMDb — такие тайтлы нельзя считать добавленными вручную.
export function isTmdbLinked(movie: {
  tmdbId?: number | null;
  tmdbKind?: string | null;
  posterUrl?: string | null;
  poster_url?: string | null;
  collectionTmdbId?: number | null;
  collection_tmdb_id?: number | null;
  trailerKey?: string | null;
  trailer_key?: string | null;
}) {
  if (movie.tmdbId !== null && movie.tmdbId !== undefined) return true;
  if (movie.tmdbKind) return true;
  const poster = movie.posterUrl ?? movie.poster_url ?? "";
  if (poster.includes("/api/poster/")) return true;
  const collection = movie.collectionTmdbId ?? movie.collection_tmdb_id;
  if (collection !== null && collection !== undefined) return true;
  if (movie.trailerKey || movie.trailer_key) return true;
  return false;
}

// Слова названия для умного поиска. Считаем один раз на тайтл и кешируем
// в вызывающем коде: при наборе запроса это заметно ускоряет фильтрацию.
export function searchWords(haystack: string) {
  return [
    ...searchKey(haystack).split(" ").filter(Boolean),
    ...searchTranslit(haystack).split(" ").filter(Boolean),
  ];
}

// Служебные слова, которые не помогают найти тайтл: «Гарри и Поттер» должно
// искаться так же, как «Гарри Поттер».
const STOP_WORDS = new Set([
  "а",
  "без",
  "в",
  "во",
  "для",
  "до",
  "и",
  "из",
  "к",
  "ко",
  "на",
  "о",
  "об",
  "от",
  "по",
  "с",
  "со",
  "у",
  "a",
  "an",
  "and",
  "in",
  "of",
  "on",
  "the",
  "to",
]);

export function queryWords(query: string) {
  return searchKey(query)
    .split(" ")
    .filter((word) => Boolean(word) && !STOP_WORDS.has(word));
}

// Насколько хорошо одно слово текста совпадает со словом запроса:
// 3 — точное слово, 2 — начало слова, 1 — часть слова или опечатка.
// Возвращает 0, если совпадения нет.
export function wordHitStrength(word: string, rawToken: string) {
  const token = searchTranslit(rawToken) || rawToken;
  if (word === rawToken || word === token) return 3;
  if (word.startsWith(rawToken) || word.startsWith(token)) return 2;
  // Часть слова ищем только у слов от 3 букв: иначе запрос «в» цеплял бы
  // почти каждый тайтл на полке.
  if (
    rawToken.length >= 3 &&
    (word.includes(rawToken) || word.includes(token))
  ) {
    return 1;
  }
  const limit =
    rawToken.length >= 8 ? 2 : rawToken.length >= 4 ? 1 : 0;
  if (limit === 0) return 0;
  // Опечатку прощаем только при совпадении первой буквы — так «Шрек» не
  // превращается в случайное слово из описания.
  if (word.charAt(0) !== token.charAt(0)) return 0;
  return Math.abs(word.length - token.length) <= limit &&
    editDistance(word, token, limit) <= limit
    ? 1
    : 0;
}

export function matchesSearchWords(words: string[], query: string) {
  const tokens = queryWords(query);
  if (tokens.length === 0) return true;
  if (words.length === 0) return false;
  return tokens.every((token) =>
    words.some((word) => wordHitStrength(word, token) > 0),
  );
}

// Совпадение сразу всех слов запроса с одним набором слов (например, только
// с названием). 0 — хотя бы одно слово не нашлось.
export function fieldMatchScore(words: string[], tokens: string[]) {
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const word of words) {
      const hit = wordHitStrength(word, token);
      if (hit > best) best = hit;
      if (best === 3) break;
    }
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

// Сравнение с учётом «ё», латиницы/кириллицы и лёгких опечаток. Каждое слово
// запроса должно найтись хотя бы в одном слове тайтла — искать можно с любого
// слова, а не только с начала названия.
export function matchesSmartQuery(haystack: string, query: string) {
  return matchesSearchWords(searchWords(haystack), query);
}
