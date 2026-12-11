import { NextResponse } from "next/server";
import type {
  TmdbCollection,
  TmdbCollectionHit,
  TmdbCompanyHit,
  TmdbDetails,
  TmdbPersonHit,
  TmdbSearchItem,
  TmdbShelfItem,
} from "@/lib/tmdb";
import {
  CATALOG_COUNTRY_LABELS,
  CATALOG_GENRE_LABELS,
} from "@/lib/catalog";
import { fillRussianTitles } from "@/lib/tmdb-server";

const BASE = "https://api.themoviedb.org/3";
const IMAGE = "/api/poster/w342";
const PROFILE = "/api/poster/w185";

const apiKey = process.env.TMDB_API_KEY ?? "";
const accessToken = process.env.TMDB_ACCESS_TOKEN ?? "";
const configured = Boolean(apiKey || accessToken);

interface TmdbCastPerson {
  name?: string;
  character?: string;
  profile_path?: string | null;
  order?: number;
  // У сериалов роль лежит в roles, а не в character.
  roles?: { character?: string }[];
}

interface TmdbRaw {
  id: number;
  media_type?: string;
  job?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  original_language?: string;
  origin_country?: string[];
  vote_average?: number;
  vote_count?: number;
  production_countries?: { iso_3166_1: string; name: string }[];
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  created_by?: { name: string }[];
  credits?: {
    cast?: TmdbCastPerson[];
    crew?: { name: string; job?: string }[];
  };
  aggregate_credits?: {
    cast?: TmdbCastPerson[];
  };
  release_dates?: {
    results?: {
      iso_3166_1: string;
      release_dates?: { certification?: string | null }[];
    }[];
  };
  content_ratings?: {
    results?: { iso_3166_1: string; rating?: string | null }[];
  };
  seasons?: {
    season_number: number;
    episode_count?: number;
    name?: string;
    air_date?: string | null;
  }[];
  belongs_to_collection?: { id: number; name: string } | null;
  production_companies?: { id: number; name: string }[];
  videos?: {
    results?: {
      key?: string;
      site?: string;
      type?: string;
      official?: boolean;
      iso_639_1?: string;
    }[];
  };
}

function yearOf(date?: string) {
  const year = Number((date ?? "").slice(0, 4));
  return Number.isFinite(year) ? year : 0;
}

// Названия стран на русском: у сериалов TMDb отдаёт только ISO-коды,
// а в /configuration/countries названия всегда английские.
const RU_COUNTRIES: Record<string, string> = {
  AE: "ОАЭ", AM: "Армения", AR: "Аргентина", AT: "Австрия", AU: "Австралия",
  AZ: "Азербайджан", BE: "Бельгия", BG: "Болгария", BR: "Бразилия",
  BY: "Беларусь", CA: "Канада", CH: "Швейцария", CL: "Чили", CN: "Китай",
  CO: "Колумбия", CZ: "Чехия", DE: "Германия", DK: "Дания", EE: "Эстония",
  EG: "Египет", ES: "Испания", FI: "Финляндия", FR: "Франция", GB: "Великобритания",
  GE: "Грузия", GR: "Греция", HK: "Гонконг", HR: "Хорватия", HU: "Венгрия",
  ID: "Индонезия", IE: "Ирландия", IL: "Израиль", IN: "Индия", IR: "Иран",
  IS: "Исландия", IT: "Италия", JP: "Япония", KZ: "Казахстан", KR: "Южная Корея",
  LT: "Литва", LV: "Латвия", MX: "Мексика", MY: "Малайзия", NL: "Нидерланды",
  NO: "Норвегия", NZ: "Новая Зеландия", PH: "Филиппины", PL: "Польша",
  PT: "Португалия", RO: "Румыния", RS: "Сербия", RU: "Россия", SA: "Саудовская Аравия",
  SE: "Швеция", SG: "Сингапур", SI: "Словения", SK: "Словакия", SU: "СССР",
  TH: "Таиланд", TR: "Турция", TW: "Тайвань", UA: "Украина", US: "США",
  UZ: "Узбекистан", VN: "Вьетнам", XC: "Чехословакия", YU: "Югославия",
  ZA: "ЮАР",
};

function countryLabel(code: string, fallback?: string) {
  return RU_COUNTRIES[code] ?? fallback ?? code;
}

// TMDb ищет студии и коллекции по английским названиям. Русский запрос
// «Дисней» без транслитерации ничего не находит, поэтому пробуем и латиницу.
const RU_TO_LAT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh",
  з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
  п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts",
  ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu",
  я: "ya",
};

function latinize(value: string) {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .split("")
    .map((char) => RU_TO_LAT[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Варианты запроса: как ввели, без «ё» и латиницей. Так «Ёжик» находит
// «Ежик», а «Дисней» — Disney.
function queryVariants(query: string) {
  const base = query.trim();
  if (!base) return [];
  const variants = [base];
  const withoutYo = base.replace(/ё/g, "е").replace(/Ё/g, "Е");
  if (withoutYo !== base) variants.push(withoutYo);
  const latin = latinize(base);
  if (latin && !variants.includes(latin)) variants.push(latin);
  return variants;
}

interface VideoResult {
  key?: string;
  site?: string;
  type?: string;
  official?: boolean;
  iso_639_1?: string;
}

let countriesCache: Map<string, string> | null = null;

async function countryNames(codes: string[]): Promise<string[]> {
  const wanted = codes.filter(Boolean).slice(0, 2);
  if (wanted.length === 0) return [];
  if (wanted.every((code) => RU_COUNTRIES[code])) {
    return wanted.map((code) => countryLabel(code));
  }
  try {
    if (!countriesCache) {
      const list = await tmdb<{ iso_3166_1: string; english_name: string }[]>(
        "/configuration/countries",
        { language: "ru-RU" },
      );
      countriesCache = new Map(
        list.map((item) => [item.iso_3166_1, item.english_name]),
      );
    }
    return wanted.map((code) =>
      countryLabel(code, countriesCache?.get(code)),
    );
  } catch {
    return wanted.map((code) => countryLabel(code));
  }
}

function suggestType(
  kind: "movie" | "tv",
  genreIds: number[],
  language?: string,
  countries?: string[],
) {
  const animated = genreIds.includes(16);
  if (kind === "tv") {
    if (animated && language === "ja") return "anime";
    if (animated) return "animatedSeries";
    if (countries?.includes("KR")) return "dorama";
    return "series";
  }
  return animated ? "cartoon" : "movie";
}

function uniqueNames(values: (string | null | undefined)[], limit: number) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const name = value?.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    result.push(name);
    if (result.length >= limit) break;
  }
  return result;
}

// Режиссёры фильма лежат в credits.crew, у сериала TMDb отдаёт создателей
// в поле created_by — для полки это ближайший аналог «режиссёра».
function directorsOf(raw: TmdbRaw, kind: "movie" | "tv") {
  if (kind === "tv") {
    return uniqueNames((raw.created_by ?? []).map((person) => person.name), 2);
  }
  return uniqueNames(
    (raw.credits?.crew ?? [])
      .filter((person) => person.job === "Director")
      .map((person) => person.name),
    2,
  );
}

// Актёры с ролями и фото. Берём больше имён, чем раньше: в карточке видно,
// кто кого играл (для мультфильмов — кто кого озвучивал).
function castOf(raw: TmdbRaw, kind: "movie" | "tv") {
  const source =
    kind === "movie"
      ? (raw.credits?.cast ?? [])
      : (raw.aggregate_credits?.cast ?? []);
  return [...source]
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .map((person) => {
      const role =
        person.character?.trim() ||
        (person.roles ?? [])
          .map((item) => item.character?.trim())
          .filter(Boolean)
          .slice(0, 2)
          .join(", ");
      return {
        name: person.name?.trim() ?? "",
        character: role ?? "",
        profileUrl: person.profile_path ? `${PROFILE}${person.profile_path}` : "",
      };
    })
    .filter((person) => person.name)
    .slice(0, 12);
}

function actorsOf(cast: { name: string }[]) {
  return uniqueNames(
    cast.map((person) => person.name),
    10,
  );
}

// Трейлер: берём официальный ролик на YouTube, по возможности русский.
function trailerKeyOf(raw: TmdbRaw) {
  const videos = (raw.videos?.results ?? []).filter(
    (video) => video.site === "YouTube" && Boolean(video.key),
  );
  const pick =
    videos.find(
      (video) => video.type === "Trailer" && video.iso_639_1 === "ru",
    ) ??
    videos.find((video) => video.type === "Trailer" && video.official) ??
    videos.find((video) => video.type === "Trailer") ??
    videos.find((video) => video.type === "Teaser") ??
    videos[0];
  return pick?.key ?? null;
}

// Возрастной рейтинг: сначала русская сертификация, затем американская,
// затем любая непустая. TMDb часто не заполняет RU — тогда показываем US.
function ageRatingOf(raw: TmdbRaw, kind: "movie" | "tv") {
  if (kind === "tv") {
    const results = raw.content_ratings?.results ?? [];
    const pick = (country: string) =>
      results.find((item) => item.iso_3166_1 === country)?.rating?.trim() ?? "";
    return (
      pick("RU") ||
      pick("US") ||
      results.map((item) => item.rating?.trim() ?? "").find(Boolean) ||
      ""
    );
  }

  const results = raw.release_dates?.results ?? [];
  const pick = (country: string) =>
    results
      .find((item) => item.iso_3166_1 === country)
      ?.release_dates?.map((date) => date.certification?.trim() ?? "")
      .find(Boolean) ?? "";
  const fallback = results
    .flatMap((item) => item.release_dates ?? [])
    .map((date) => date.certification?.trim() ?? "")
    .find(Boolean);
  return pick("RU") || pick("US") || fallback || "";
}

async function tmdb<T>(
  path: string,
  params: Record<string, string> = {},
  options: { language?: string | null } = {},
): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  if (options.language !== null) {
    url.searchParams.set("language", options.language ?? "ru-RU");
  }
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  if (apiKey && !accessToken) url.searchParams.set("api_key", apiKey);

  // TMDb иногда отвечает 429 при массовой проверке полки. Пара повторов с
  // небольшой паузой спасает, вместо того чтобы помечать тайтл ошибкой.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, {
      headers: accessToken
        ? { Authorization: `Bearer ${accessToken}`, accept: "application/json" }
        : { accept: "application/json" },
      next: { revalidate: 3600 },
    });

    if (response.ok) {
      return (await response.json()) as T;
    }
    if (response.status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      continue;
    }
    throw new Error(`TMDb ответил ${response.status}`);
  }

  throw new Error("TMDb временно недоступен");
}

// Карточка тайтла для подборки по студии или режиссёру.
function shelfItem(raw: TmdbRaw, kind: "movie" | "tv"): TmdbShelfItem {
  return {
    tmdbId: raw.id,
    kind,
    title: raw.title ?? raw.name ?? "",
    originalTitle: raw.original_title ?? raw.original_name ?? "",
    year: yearOf(raw.release_date ?? raw.first_air_date),
    posterUrl: raw.poster_path ? `${IMAGE}${raw.poster_path}` : "",
    overview: raw.overview ?? "",
  };
}

function uniqueShelf(items: TmdbShelfItem[], limit = 40) {
  const seen = new Set<string>();
  const result: TmdbShelfItem[] = [];
  for (const item of items) {
    const key = `${item.kind}-${item.tmdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}

async function searchMulti(query: string, page = 1): Promise<TmdbRaw[]> {
  const seen = new Set<string>();
  const found: TmdbRaw[] = [];
  for (const variant of queryVariants(query)) {
    const data = await tmdb<{ results: TmdbRaw[] }>("/search/multi", {
      query: variant,
      include_adult: "false",
      page: String(page),
    });
    for (const raw of data.results) {
      if (raw.media_type !== "movie" && raw.media_type !== "tv") continue;
      const key = `${raw.media_type}-${raw.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(raw);
    }
    // Если вариант уже дал достаточно результатов, не тратим лишние запросы.
    if (found.length >= 6) break;
  }
  return found;
}

async function searchWithVariants<T>(
  path: string,
  query: string,
  params: Record<string, string> = {},
): Promise<T[]> {
  const seen = new Set<string>();
  const found: T[] = [];
  for (const variant of queryVariants(query)) {
    const data = await tmdb<{ results: T[] }>(path, {
      ...params,
      query: variant,
    });
    for (const item of data.results) {
      const key = JSON.stringify(item);
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(item);
    }
    if (found.length >= 4) break;
  }
  return found;
}

async function trailerFor(kind: "movie" | "tv", id: number) {
  // Сначала отдельный список видео: русский, английский и ролики без языка.
  // «null» в include_video_language некоторые версии TMDb понимают как ошибку,
  // поэтому язык не передаём и берём все ролики, а фильтруем сами.
  try {
    const data = await tmdb<{ results?: VideoResult[] }>(
      `/${kind}/${id}/videos`,
      {},
      { language: null },
    );
    const key = trailerKeyOf({
      videos: { results: data.results ?? [] },
    } as TmdbRaw);
    if (key) return key;
  } catch {
    // Переходим к запасному способу.
  }

  // Запасной способ: карточка с videos. Он же используется при обычной
  // загрузке тайтла и обычно содержит хотя бы тизер.
  try {
    const raw = await tmdb<TmdbRaw>(
      `/${kind}/${id}`,
      { append_to_response: "videos" },
      { language: null },
    );
    return trailerKeyOf(raw);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Подбор по фильтрам (discover)
// ---------------------------------------------------------------------------
// TMDb не умеет искать по тексту вместе с фильтрами, поэтому у нас два
// режима: поиск по названию (`?q=`) и подбор по условиям (`?discover=1`).

const SORTS_MOVIE = new Set([
  "popularity.desc",
  "vote_average.desc",
  "primary_release_date.desc",
  "revenue.desc",
]);
const SORTS_TV = new Set([
  "popularity.desc",
  "vote_average.desc",
  "first_air_date.desc",
]);

function discoverSort(value: string | null, kind: "movie" | "tv") {
  const allowed = kind === "tv" ? SORTS_TV : SORTS_MOVIE;
  if (value && allowed.has(value)) return value;
  // У сериалов дата называется иначе — переводим один в другой.
  if (kind === "tv" && value === "primary_release_date.desc") {
    return "first_air_date.desc";
  }
  return "popularity.desc";
}

// Актёра ищем по имени и берём самого популярного тёзку: отдельного поля «id»
// в интерфейсе нет, человек вводит имя как помнит.
async function personIdByName(name: string): Promise<number | null> {
  try {
    const data = await tmdb<{
      results: { id: number; name: string; popularity?: number }[];
    }>("/search/person", { query: name, include_adult: "false" });
    const results = data.results ?? [];
    if (results.length === 0) return null;
    const normalized = name.trim().toLocaleLowerCase("ru");
    const exact = results.find(
      (item) => item.name.toLocaleLowerCase("ru") === normalized,
    );
    return (exact ?? results[0]).id ?? null;
  } catch {
    return null;
  }
}

interface DiscoverFilters {
  kind: "movie" | "tv";
  genres: number[];
  countries: string[];
  people: string[];
  yearFrom: number;
  yearTo: number;
  ratingFrom: number;
  sort: string;
  page: number;
}

function readDiscoverFilters(params: URLSearchParams): DiscoverFilters {
  const kind = params.get("kind") === "tv" ? "tv" : "movie";
  const pageNumber = Number(params.get("page") ?? 1);
  const yearFrom = Number(params.get("yearFrom") ?? 0);
  const yearTo = Number(params.get("yearTo") ?? 0);
  const ratingFrom = Number(params.get("ratingFrom") ?? 0);
  return {
    kind,
    // Несколько жанров = «любой из»: так понятнее, чем «все сразу».
    genres: (params.get("genres") ?? "")
      .split(",")
      .filter((id) => /^\d+$/.test(id))
      .map(Number)
      .slice(0, 8),
    countries: (params.get("countries") ?? "")
      .split(",")
      .filter((code) => /^[A-Za-z]{2}$/.test(code))
      .map((code) => code.toUpperCase())
      .slice(0, 8),
    people: (params.get("people") ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean)
      .slice(0, 3),
    yearFrom: Number.isFinite(yearFrom) && yearFrom > 1800 ? yearFrom : 0,
    yearTo: Number.isFinite(yearTo) && yearTo > 1800 ? yearTo : 0,
    ratingFrom:
      Number.isFinite(ratingFrom) && ratingFrom > 0 && ratingFrom <= 10
        ? ratingFrom
        : 0,
    sort: discoverSort(params.get("sort"), kind),
    page:
      Number.isFinite(pageNumber) && pageNumber >= 1
        ? Math.min(500, Math.floor(pageNumber))
        : 1,
  };
}

async function discoverTitles(filters: DiscoverFilters) {
  const params: Record<string, string> = {
    include_adult: "false",
    page: String(filters.page),
    sort_by: filters.sort,
  };

  if (filters.genres.length > 0) {
    params.with_genres = filters.genres.join("|");
  }
  if (filters.countries.length > 0) {
    params.with_origin_country = filters.countries.join("|");
  }
  if (filters.people.length > 0) {
    const ids = (
      await Promise.all(filters.people.map(personIdByName))
    ).filter((id): id is number => typeof id === "number");
    // Несколько актёров = «снимались вместе».
    if (ids.length > 0) params.with_people = ids.join(",");
  }

  const dateField =
    filters.kind === "movie" ? "primary_release_date" : "first_air_date";
  if (filters.yearFrom) params[`${dateField}.gte`] = `${filters.yearFrom}-01-01`;
  if (filters.yearTo) params[`${dateField}.lte`] = `${filters.yearTo}-12-31`;
  if (filters.ratingFrom) {
    params["vote_average.gte"] = String(filters.ratingFrom);
    params["vote_count.gte"] = "50";
  }

  let data: {
    page?: number;
    total_pages?: number;
    total_results?: number;
    results?: TmdbRaw[];
  };
  try {
    data = await tmdb(`/discover/${filters.kind}`, params);
  } catch (error) {
    // Фильтр по стране есть не во всех версиях TMDb для фильмов. Лучше
    // показать подборку без него, чем ошибку вместо страницы.
    if (!params.with_origin_country) throw error;
    delete params.with_origin_country;
    data = await tmdb(`/discover/${filters.kind}`, params);
  }
  const items = (data.results ?? [])
    .filter((raw) => raw.media_type !== "person")
    .map((raw) => {
      const genreIds = raw.genre_ids ?? [];
      return {
        key: `${filters.kind}-${raw.id}`,
        tmdbId: raw.id,
        kind: filters.kind,
        title: raw.title ?? raw.name ?? "",
        originalTitle: raw.original_title ?? raw.original_name ?? "",
        year: yearOf(raw.release_date ?? raw.first_air_date),
        type: suggestType(
          filters.kind,
          genreIds,
          raw.original_language,
          raw.origin_country,
        ),
        genres: genreIds
          .map((id) => CATALOG_GENRE_LABELS[id])
          .filter(Boolean),
        posterUrl: raw.poster_path ? `${IMAGE}${raw.poster_path}` : "",
        overview: raw.overview ?? "",
        rating:
          typeof raw.vote_average === "number" && raw.vote_average > 0
            ? Math.round(raw.vote_average * 10) / 10
            : null,
        votes: raw.vote_count ?? 0,
        country: (raw.origin_country ?? [])
          .slice(0, 1)
          .map((code) => CATALOG_COUNTRY_LABELS[code] ?? code)
          .join(""),
      };
    });

  return {
    items: await fillRussianTitles(items),
    page: data.page ?? filters.page,
    totalPages: data.total_pages ?? 1,
    totalResults: data.total_results ?? 0,
    hasMore: (data.page ?? filters.page) < (data.total_pages ?? 1),
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  if (searchParams.get("ping")) {
    return NextResponse.json({ configured });
  }

  if (!configured) {
    return NextResponse.json(
      { error: "not_configured" },
      { status: 503 },
    );
  }

  const kind = searchParams.get("kind");
  const id = searchParams.get("id");
  const query = searchParams.get("q")?.trim() ?? "";
  // Страница нужна и текстовому поиску, и подбору по фильтрам.
  const pageParam = Number(searchParams.get("page") ?? 1);
  const page = Number.isFinite(pageParam)
    ? Math.min(100, Math.max(1, Math.floor(pageParam)))
    : 1;
  const collectionId = searchParams.get("collection");
  const collectionQuery = searchParams.get("collectionQuery")?.trim() ?? "";
  const companyQuery = searchParams.get("companyQuery")?.trim() ?? "";
  const companyId = searchParams.get("company");
  const personQuery = searchParams.get("personQuery")?.trim() ?? "";
  const personId = searchParams.get("person");
  // Для одного и того же человека можно собрать фильмографию режиссёра
  // (crew) или актёра (cast). Режим передаётся явно, чтобы не угадывать.
  const personRole = searchParams.get("personRole") === "actor" ? "actor" : "director";

  try {
    // Подбор по фильтрам: жанры, страны, актёры, годы и рейтинг.
    if (searchParams.get("discover") === "1") {
      const found = await discoverTitles(readDiscoverFilters(searchParams));
      return NextResponse.json(found);
    }

    // Коллекция TMDb — это официальная подборка («Три богатыря», «Гарри
    // Поттер»). По ней можно добавить сразу все части на полку.
    if (collectionId) {
      const raw = await tmdb<{
        id: number;
        name: string;
        overview?: string;
        poster_path?: string | null;
        parts?: {
          id: number;
          title?: string;
          original_title?: string;
          release_date?: string;
          poster_path?: string | null;
          overview?: string;
        }[];
      }>(`/collection/${collectionId}`);
      const item: TmdbCollection = {
        id: raw.id,
        name: raw.name,
        overview: raw.overview ?? "",
        posterUrl: raw.poster_path ? `${IMAGE}${raw.poster_path}` : "",
        parts: (raw.parts ?? []).map((part) => ({
          tmdbId: part.id,
          title: part.title ?? "",
          originalTitle: part.original_title ?? "",
          year: yearOf(part.release_date),
          posterUrl: part.poster_path ? `${IMAGE}${part.poster_path}` : "",
          overview: part.overview ?? "",
        })),
      };
      return NextResponse.json({ collection: item });
    }

    if (collectionQuery) {
      const results = await searchWithVariants<{
        id: number;
        name: string;
        overview?: string;
        poster_path?: string | null;
      }>("/search/collection", collectionQuery, { include_adult: "false" });
      const items: TmdbCollectionHit[] = results.slice(0, 8).map((raw) => ({
        id: raw.id,
        name: raw.name,
        overview: raw.overview ?? "",
        posterUrl: raw.poster_path ? `${IMAGE}${raw.poster_path}` : "",
      }));
      return NextResponse.json({ collections: items });
    }

    // Поиск студии: человек выбирает компанию, а не вводит её вручную.
    if (companyQuery) {
      const results = await searchWithVariants<{
        id: number;
        name: string;
        logo_path?: string | null;
        origin_country?: string;
      }>("/search/company", companyQuery);
      const companies: TmdbCompanyHit[] = results
        .slice(0, 8)
        .map((raw) => ({
          id: raw.id,
          name: raw.name,
          logoUrl: raw.logo_path ? `${IMAGE}${raw.logo_path}` : "",
          country: raw.origin_country ?? "",
        }));
      return NextResponse.json({ companies });
    }

    // Всё, что выпустила студия: два запроса TMDb — фильмы и сериалы.
    if (companyId) {
      const [movies, shows] = await Promise.all([
        tmdb<{ results: TmdbRaw[] }>(`/discover/movie`, {
          with_companies: companyId,
          sort_by: "popularity.desc",
          include_adult: "false",
        }),
        tmdb<{ results: TmdbRaw[] }>(`/discover/tv`, {
          with_companies: companyId,
          sort_by: "popularity.desc",
          include_adult: "false",
        }),
      ]);
      const shelves = uniqueShelf([
        ...movies.results.map((raw) => shelfItem(raw, "movie")),
        ...shows.results.map((raw) => shelfItem(raw, "tv")),
      ]);
      return NextResponse.json({ shelves: await fillRussianTitles(shelves) });
    }

    // Поиск человека — режиссёра или создателя сериала.
    if (personQuery) {
      const results = await searchWithVariants<{
        id: number;
        name: string;
        profile_path?: string | null;
        known_for_department?: string;
        known_for?: { title?: string; name?: string }[];
      }>("/search/person", personQuery);
      const people: TmdbPersonHit[] = results.slice(0, 8).map((raw) => ({
        id: raw.id,
        name: raw.name,
        profileUrl: raw.profile_path ? `${IMAGE}${raw.profile_path}` : "",
        knownFor:
          raw.known_for
            ?.map((item) => item.title ?? item.name ?? "")
            .filter(Boolean)
            .slice(0, 2)
            .join(", ") ??
          raw.known_for_department ??
          "",
      }));
      return NextResponse.json({ people });
    }

    // Фильмография человека. Для режиссёра — фильмы, где он режиссёр, и
    // сериалы, где он создатель. Для актёра — всё, где он играл или озвучивал
    // роль. Остальные роли (сценарист, оператор) в подборку не попадают.
    if (personId) {
      const data = await tmdb<{
        crew?: TmdbRaw[];
        cast?: (TmdbRaw & { character?: string })[];
      }>(`/person/${personId}/combined_credits`);
      const source =
        personRole === "actor" ? (data.cast ?? []) : (data.crew ?? []);
      const shelves = uniqueShelf(
        source
          .filter((entry) =>
            personRole === "actor"
              ? true
              : entry.job === "Director" || entry.job === "Creator",
          )
          .filter(
            (entry) =>
              entry.media_type === "movie" || entry.media_type === "tv",
          )
          .map((entry) =>
            shelfItem(
              entry,
              entry.media_type === "tv" ? "tv" : "movie",
            ),
          )
          .sort((a, b) => b.year - a.year),
        60,
      );
      return NextResponse.json({ shelves });
    }

    // Отдельный поиск трейлера для карточки тайтла: пригодится, когда у
    // старого тайтла нет ни привязки к TMDb, ни сохранённого ролика.
    if (searchParams.get("trailer") === "1") {
      const title = searchParams.get("title")?.trim() ?? query;
      const wantedYear = Number(searchParams.get("year") ?? 0);
      const kindHint = searchParams.get("kind");
      const idHint = searchParams.get("id");

      if (
        (kindHint === "movie" || kindHint === "tv") &&
        idHint &&
        /^\d+$/.test(idHint)
      ) {
        const key = await trailerFor(kindHint, Number(idHint));
        return NextResponse.json({ trailerKey: key });
      }

      if (!title) return NextResponse.json({ trailerKey: null });
      const found = await searchMulti(title);
      for (const raw of found.slice(0, 6)) {
        const itemKind = raw.media_type === "tv" ? "tv" : "movie";
        const itemYear = yearOf(raw.release_date ?? raw.first_air_date);
        if (
          wantedYear &&
          itemYear &&
          Math.abs(wantedYear - itemYear) > 2
        ) {
          continue;
        }
        const key = await trailerFor(itemKind, raw.id);
        if (key) {
          return NextResponse.json({
            trailerKey: key,
            tmdbId: raw.id,
            kind: itemKind,
          });
        }
      }
      return NextResponse.json({ trailerKey: null });
    }

    // Официальные сервисы, где тайтл доступен в России (данные TMDb/JustWatch).
    // Это не парсинг пиратских сайтов: только легальные площадки и ссылка на
    // JustWatch. Если для региона данных нет — просто вернём пустой список.
    if (
      searchParams.get("watch") === "1" &&
      (kind === "movie" || kind === "tv") &&
      id &&
      /^\d+$/.test(id)
    ) {
      const data = await tmdb<{
        results?: Record<
          string,
          {
            link?: string;
            flatrate?: { provider_id: number; provider_name: string }[];
            free?: { provider_id: number; provider_name: string }[];
            ads?: { provider_id: number; provider_name: string }[];
          }
        >;
      }>(`/${kind}/${id}/watch/providers`);
      const region =
        data.results?.RU ?? data.results?.US ?? data.results?.GB ?? null;
      const seen = new Set<number>();
      const providers: { name: string; type: string }[] = [];
      const collect = (
        list: { provider_id: number; provider_name: string }[] | undefined,
        type: string,
      ) => {
        for (const provider of list ?? []) {
          if (seen.has(provider.provider_id)) continue;
          seen.add(provider.provider_id);
          providers.push({ name: provider.provider_name, type });
        }
      };
      collect(region?.flatrate, "подписка");
      collect(region?.free, "бесплатно");
      collect(region?.ads, "с рекламой");
      return NextResponse.json({
        region: data.results?.RU ? "RU" : region ? "другой" : "",
        link: region?.link ?? "",
        providers,
      });
    }

    // Ключевые слова TMDb — готовые теги для карточки. У фильмов они лежат
    // в keywords, у сериалов — в results. Язык запрашиваем русский: TMDb
    // переводит часть ключевых слов, остальные приходят на английском.
    if (
      searchParams.get("keywords") === "1" &&
      (kind === "movie" || kind === "tv") &&
      id &&
      /^\d+$/.test(id)
    ) {
      type KeywordResponse = {
        keywords?: { id: number; name: string }[];
        results?: { id: number; name: string }[];
      };
      const data =
        kind === "movie"
          ? await tmdb<KeywordResponse>(`/movie/${id}/keywords`)
          : await tmdb<KeywordResponse>(`/tv/${id}/keywords`);
      const keywords =
        kind === "movie" ? (data.keywords ?? []) : (data.results ?? []);
      return NextResponse.json({
        keywords: keywords
          .map((keyword) => ({
            id: keyword.id,
            name: (keyword.name ?? "").trim(),
          }))
          .filter((keyword) => keyword.name),
      });
    }

    if ((kind === "movie" || kind === "tv") && id) {
      const raw = await tmdb<TmdbRaw>(`/${kind}/${id}`, {
        append_to_response:
          kind === "movie"
            ? "credits,release_dates,videos"
            : "aggregate_credits,content_ratings,videos",
      });
      // Русская локализация TMDb часто отдаёт пустой список видео. Тогда
      // запрашиваем ролики без языкового фильтра — так находится трейлер,
      // даже если он только на английском.
      let trailerKey = trailerKeyOf(raw);
      if (!trailerKey) {
        try {
          trailerKey = await trailerFor(kind, raw.id);
        } catch {
          trailerKey = null;
        }
      }
      const genreIds = (raw.genres ?? []).map((genre) => genre.id);
      const genres = (raw.genres ?? []).map((genre) => genre.name);
      // Таблица сезонов: TMDb отдаёт её вместе с деталями сериала. Служебные
      // сезоны (спешлы с номером 0) не считаем — они не входят в хронометраж.
      const seasonEpisodes =
        kind === "tv"
          ? (raw.seasons ?? [])
              .filter((season) => season.season_number > 0)
              .map((season) => ({
                season: season.season_number,
                episodes: Math.max(0, season.episode_count ?? 0),
                name: season.name ?? "",
                airDate: season.air_date ?? "",
              }))
          : [];
      const countries =
        kind === "movie"
          ? (raw.production_countries ?? [])
              .slice(0, 2)
              .map((country) => countryLabel(country.iso_3166_1, country.name))
          : await countryNames(raw.origin_country ?? []);
      const cast = castOf(raw, kind);
      const item: TmdbDetails = {
        key: `${kind}-${raw.id}`,
        tmdbId: raw.id,
        kind,
        title: raw.title ?? raw.name ?? "",
        originalTitle: raw.original_title ?? raw.original_name ?? "",
        year: yearOf(raw.release_date ?? raw.first_air_date),
        type: suggestType(kind, genreIds, raw.original_language, raw.origin_country),
        genres,
        posterUrl: raw.poster_path ? `${IMAGE}${raw.poster_path}` : "",
        overview: raw.overview ?? "",
        country: countries.filter(Boolean).slice(0, 2).join(", "),
        durationMin:
          kind === "movie" ? (raw.runtime ?? null) : null,
        seasonsTotal:
          kind === "tv"
            ? (seasonEpisodes.length || raw.number_of_seasons || null)
            : null,
        episodesTotal:
          kind === "tv"
            ? (seasonEpisodes[0]?.episodes ?? raw.number_of_episodes ?? null)
            : null,
        episodeDurationMin:
          kind === "tv" ? (raw.episode_run_time?.[0] ?? null) : null,
        directors: directorsOf(raw, kind),
        actors: actorsOf(cast),
        cast,
        ageRating: ageRatingOf(raw, kind),
        seasonEpisodes,
        collectionId: raw.belongs_to_collection?.id ?? null,
        collectionName: raw.belongs_to_collection?.name ?? "",
        trailerKey,
        companies: (raw.production_companies ?? [])
          .slice(0, 4)
          .map((company) => ({ id: company.id, name: company.name })),
      };
      return NextResponse.json({ item });
    }

    if (!query) {
      return NextResponse.json({ items: [] });
    }

    const results = await searchMulti(query, page);

    const items: TmdbSearchItem[] = results
      .filter(
        (raw) => raw.media_type === "movie" || raw.media_type === "tv",
      )
      .slice(0, 12)
      .map((raw) => {
        const itemKind = raw.media_type === "tv" ? "tv" : "movie";
        return {
          key: `${itemKind}-${raw.id}`,
          tmdbId: raw.id,
          kind: itemKind,
          title: raw.title ?? raw.name ?? "",
          originalTitle: raw.original_title ?? raw.original_name ?? "",
          year: yearOf(raw.release_date ?? raw.first_air_date),
          type: suggestType(
            itemKind,
            raw.genre_ids ?? [],
            raw.original_language,
            raw.origin_country,
          ),
          genres: [],
          posterUrl: raw.poster_path ? `${IMAGE}${raw.poster_path}` : "",
          overview: raw.overview ?? "",
          rating:
            typeof raw.vote_average === "number" && raw.vote_average > 0
              ? Math.round(raw.vote_average * 10) / 10
              : null,
          votes: raw.vote_count ?? 0,
        } satisfies TmdbSearchItem;
      });

    // Русские названия: TMDb отдаёт их не всегда, добираем из переводов.
    return NextResponse.json({
      items: await fillRussianTitles(items),
      page,
      hasMore: items.length >= 12,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось запросить TMDb";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
