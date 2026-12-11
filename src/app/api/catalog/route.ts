import { NextResponse } from "next/server";
import {
  CATALOG_COUNTRY_LABELS,
  catalogGenres,
  catalogType,
  resolveCatalogRequest,
  type CatalogItem,
  type CatalogKind,
  type CatalogResponse,
} from "@/lib/catalog";
import { fillRussianTitles } from "@/lib/tmdb-server";

const BASE = "https://api.themoviedb.org/3";
const IMAGE = "/api/poster/w342";

const apiKey = process.env.TMDB_API_KEY ?? "";
const accessToken = process.env.TMDB_ACCESS_TOKEN ?? "";
const configured = Boolean(apiKey || accessToken);

interface TmdbRaw {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
  genre_ids?: number[];
  original_language?: string;
  origin_country?: string[];
  vote_average?: number;
  vote_count?: number;
}

interface DiscoverResponse {
  page: number;
  total_pages: number;
  total_results: number;
  results: TmdbRaw[];
}

interface KeywordSearchResponse {
  results?: { id: number; name: string }[];
}

function yearOf(date?: string) {
  const year = Number((date ?? "").slice(0, 4));
  return Number.isFinite(year) ? year : 0;
}

async function tmdb<T>(
  path: string,
  params: Record<string, string>,
): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  url.searchParams.set("language", "ru-RU");
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  if (apiKey && !accessToken) url.searchParams.set("api_key", apiKey);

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

// Находит номер ключевого слова по названию. TMDb не даёт стабильных
// номеров в документации, поэтому ищем точное совпадение, а если его нет —
// первое похожее. Если ключевое слово не найдено, возвращаем null и
// подборка переходит на запасной вариант.
async function resolveKeywordId(query: string): Promise<number | null> {
  const data = await tmdb<KeywordSearchResponse>("/search/keyword", {
    query,
  });
  const results = data.results ?? [];
  if (results.length === 0) return null;
  const normalized = query.trim().toLocaleLowerCase("en");
  const exact = results.find(
    (item) => item.name.toLocaleLowerCase("en") === normalized,
  );
  return (exact ?? results[0]).id ?? null;
}

function toItem(raw: TmdbRaw, kind: CatalogKind): CatalogItem {  const title = raw.title ?? raw.name ?? "";
  const countries = raw.origin_country ?? [];
  return {
    tmdbId: raw.id,
    kind,
    title,
    originalTitle: raw.original_title ?? raw.original_name ?? title,
    year: yearOf(raw.release_date ?? raw.first_air_date),
    type: catalogType(
      kind,
      raw.genre_ids,
      raw.original_language,
      countries,
    ),
    genres: catalogGenres(raw.genre_ids),
    country:
      kind === "tv" && countries[0]
        ? (CATALOG_COUNTRY_LABELS[countries[0]] ?? countries[0])
        : "",
    posterUrl: raw.poster_path ? `${IMAGE}${raw.poster_path}` : "",
    overview: raw.overview ?? "",
    rating:
      typeof raw.vote_average === "number" && raw.vote_average > 0
        ? Math.round(raw.vote_average * 10) / 10
        : null,
    votes: raw.vote_count ?? 0,
  };
}

export async function GET(request: Request) {
  if (!configured) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const group = searchParams.get("group");
  const id = searchParams.get("id");
  const kindParam = searchParams.get("kind");
  const sortParam = searchParams.get("sort");
  const pageParam = Number(searchParams.get("page") ?? 1);
  const page = Number.isFinite(pageParam)
    ? Math.min(500, Math.max(1, Math.floor(pageParam)))
    : 1;

  const resolved = resolveCatalogRequest(group, id, kindParam, sortParam);
  if (!resolved) {
    return NextResponse.json({ error: "bad_catalog_request" }, { status: 400 });
  }

  try {
    const params: Record<string, string> = { ...resolved.params };
    if (resolved.keywordQuery) {
      const keywordId = await resolveKeywordId(resolved.keywordQuery);
      if (keywordId) {
        params.with_keywords = String(keywordId);
      } else {
        // Запасной вариант: японское аниме, если ключевое слово пропало.
        params.with_genres = "16";
        params.with_origin_country = "JP";
      }
    }
    const data = await tmdb<DiscoverResponse>(`/discover/${resolved.kind}`, {
      ...params,
      include_adult: "false",
      page: String(page),
    });

    const totalPages = Math.min(
      Math.max(1, data.total_pages || 1),
      Math.max(1, Math.ceil(resolved.limit / 20)),
    );
    const items =
      page <= totalPages
        ? (data.results ?? [])
            .filter((raw) => raw.media_type !== "person")
            .map((raw) => toItem(raw, resolved.kind))
        : [];
    // Русские названия: если TMDb не вернул кириллицу, пробуем перевод.
    const localized = await fillRussianTitles(items);
    const response: CatalogResponse = {
      title: resolved.title,
      description: resolved.description,
      kind: resolved.kind,
      page,
      totalPages,
      totalResults: Math.min(data.total_results || 0, resolved.limit),
      items: localized,
      hasMore: page < totalPages,
      criterion: resolved.criterion,
    };
    return NextResponse.json(response);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось запросить TMDb";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
