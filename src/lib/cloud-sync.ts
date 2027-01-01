import type { CastMember, HistoryEntry, Movie, Rewatch, SeasonInfo, WatchStatus } from "./types";
import { supabase } from "./supabase";

// Синхронизация с Supabase: постраничная загрузка и догрузка изменений.
//
// Вынесено из cloud-store, чтобы это можно было покрыть тестами: здесь нет
// ни React, ни localStorage — только преобразование строк базы в состояние.

// PostgREST отдаёт не больше 1000 строк за один запрос (Supabase → Settings →
// API → Max rows). Без постраничной загрузки всё, что дальше, молча пропадало:
// история уже перевалила за 2600 записей, а тайтлы подходили к тысяче, после
// чего часть фильмов исчезла бы из интерфейса, оставшись в базе.
export const PAGE_SIZE = 1000;

export interface RowPage<T> {
  data: T[] | null;
  error: { message: string } | null;
}

export async function selectEveryPage<T>(
  page: (from: number, to: number) => PromiseLike<RowPage<T>>,
): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { rows, error: error.message };
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) return { rows, error: null };
  }
}

export interface MovieRow {
  id: string;
  owner_id: string;
  tmdb_id?: number | null;
  tmdb_kind?: string | null;
  title: string;
  original_title: string | null;
  type: string;
  status: string;
  year: number | null;
  genres: string[] | null;
  country: string | null;
  companies: string[] | null;
  tags?: string[] | null;
  description: string | null;
  poster_url: string | null;
  directors: string[] | null;
  actors: string[] | null;
  cast_members?: CastMember[] | null;
  age_rating: string | null;
  recommended: boolean | null;
  duration_min: number | null;
  seasons_total: number | null;
  season_current: number | null;
  episodes_total: number | null;
  episode_duration_min: number | null;
  episode_current: number | null;
  track_episodes?: boolean | null;
  season_episodes?: SeasonInfo[] | null;
  rating: number | null;
  comment: string | null;
  start_date: string | null;
  end_date: string | null;
  rewatches?: Rewatch[] | null;
  collection: string | null;
  collection_tmdb_id?: number | null;
  trailer_key?: string | null;
  watch_url?: string | null;
  watch_season?: number | null;
  watch_episode?: number | null;
  watch_minute?: number | null;
  watched_at?: string | null;
  watch_mode?: string | null;
  wparty_url?: string | null;
  list_only?: boolean | null;
  list_ids: string[] | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}

export interface HistoryRow {
  id: string;
  movie_id: string;
  field: string;
  old_value: unknown;
  new_value: unknown;
  user_id: string;
  at: string;
}

export interface RecommendationRow {
  id: string;
  from_user_id: string;
  to_user_id: string;
  movie_id: string | null;
  title: string;
  original_title: string | null;
  type: string | null;
  year: number | null;
  genres: string[] | null;
  country: string | null;
  overview: string | null;
  poster_url: string | null;
  duration_min: number | null;
  tmdb_id: number | null;
  tmdb_kind: string | null;
  comment: string | null;
  status: string | null;
  created_at: string;
  responded_at: string | null;
}

export function mapMovie(row: MovieRow): Movie {
  return {
    id: row.id,
    tmdbId: row.tmdb_id ?? null,
    tmdbKind:
      row.tmdb_kind === "tv"
        ? "tv"
        : row.tmdb_kind === "movie"
          ? "movie"
          : null,
    title: row.title,
    originalTitle: row.original_title ?? "",
    type: row.type === "other" ? "movie" : row.type,
    status: row.status as WatchStatus,
    year: row.year ?? 0,
    genres: row.genres ?? [],
    country: row.country ?? "",
    companies: row.companies ?? [],
    tags: row.tags ?? [],
    description: row.description ?? "",
    posterUrl: row.poster_url ?? "",
    directors: row.directors ?? [],
    actors: row.actors ?? [],
    cast: Array.isArray(row.cast_members) ? row.cast_members : [],
    ageRating: row.age_rating ?? "",
    recommended: row.recommended ?? false,
    durationMin: row.duration_min,
    seasonsTotal: row.seasons_total,
    seasonCurrent: row.season_current ?? 1,
    episodesTotal: row.episodes_total,
    episodeDurationMin: row.episode_duration_min,
    episodeCurrent: row.episode_current ?? 0,
    trackEpisodes: row.track_episodes ?? false,
    seasonEpisodes: Array.isArray(row.season_episodes)
      ? row.season_episodes
      : [],
    rating: row.rating,
    comment: row.comment ?? "",
    startDate: row.start_date ?? "",
    endDate: row.end_date ?? "",
    rewatches: Array.isArray(row.rewatches) ? row.rewatches : [],
    collection: row.collection ?? "",
    collectionTmdbId: row.collection_tmdb_id ?? null,
    trailerKey: row.trailer_key ?? null,
    watchUrl: row.watch_url ?? null,
    watchSeason: row.watch_season ?? null,
    watchEpisode: row.watch_episode ?? null,
    watchMinute: row.watch_minute ?? null,
    watchedAt: row.watched_at ?? null,
    watchMode:
      row.watch_mode === "wparty"
        ? "wparty"
        : row.watch_mode === "player"
          ? "player"
          : null,
    wpartyUrl: row.wparty_url ?? null,
    listOnly: row.list_only ?? false,
    listIds: row.list_ids ?? [],
    createdBy: row.owner_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by ?? row.owner_id,
  };
}

export function mapHistory(row: HistoryRow): HistoryEntry {
  return {
    id: row.id,
    movieId: row.movie_id,
    field: row.field,
    oldValue: row.old_value,
    newValue: row.new_value,
    userId: row.user_id,
    at: row.at,
  };
}

// Самая свежая отметка времени среди строк. От неё отсчитывается следующая
// догрузка изменений. Сравниваем серверное время с серверным — часы телефона
// тут не участвуют.
export function latestStamp(
  movies: Pick<MovieRow, "updated_at">[],
  history: Pick<HistoryRow, "at">[],
  fallback: string,
) {
  let max = fallback;
  for (const row of movies) if (row.updated_at > max) max = row.updated_at;
  for (const row of history) if (row.at > max) max = row.at;
  return max;
}

export interface DeltaPayload {
  movies: MovieRow[];
  history: HistoryRow[];
  // Советы друзьям: таблица маленькая, поэтому читается целиком — иначе
  // новый совет пришёл бы только после перезагрузки страницы.
  recommendations: RecommendationRow[];
  // Все id тайтлов, которые сейчас видны. По ним замечаем чужие удаления.
  visibleIds: string[];
  at: string;
}

// Догрузка только изменений: несколько килобайт вместо мегабайт полной базы.
export async function fetchDelta(
  since: string,
): Promise<{ ok: true; delta: DeltaPayload } | { ok: false; error: string }> {
  const client = supabase;
  if (!client) return { ok: false as const, error: "Supabase не настроен" };

  const [changed, fresh, ids, recommendations] = await Promise.all([
    selectEveryPage<MovieRow>((from, to) =>
      client
        .from("movies")
        .select("*")
        .gt("updated_at", since)
        .order("updated_at")
        .range(from, to),
    ),
    selectEveryPage<HistoryRow>((from, to) =>
      client
        .from("history")
        .select("*")
        .gt("at", since)
        .order("at")
        .range(from, to),
    ),
    selectEveryPage<{ id: string }>((from, to) =>
      client.from("movies").select("id").range(from, to),
    ),
    client.from("recommendations").select("*").order("created_at", {
      ascending: false,
    }),
  ]);

  const error =
    changed.error ?? fresh.error ?? ids.error ?? recommendations.error?.message;
  if (error) return { ok: false as const, error };

  return {
    ok: true as const,
    delta: {
      movies: changed.rows,
      history: fresh.rows,
      recommendations: (recommendations.data ?? []) as RecommendationRow[],
      visibleIds: ids.rows.map((row) => row.id),
      at: latestStamp(changed.rows, fresh.rows, since),
    },
  };
}

interface MergeState {
  movies: Movie[];
  history: HistoryEntry[];
}

// Вливаем догруженные строки в текущее состояние: одна и та же строка может
// прийти дважды (из-за перехлёста отметок времени) — её просто заменяем.
export function mergeDelta<T extends MergeState>(
  base: T,
  delta: DeltaPayload,
): T {
  const moviesById = new Map(base.movies.map((movie) => [movie.id, movie]));
  for (const row of delta.movies) moviesById.set(row.id, mapMovie(row));
  const visible = new Set(delta.visibleIds);
  // Ничего не поменялось — возвращаем тот же объект, чтобы React не
  // перерисовывал полку каждые полторы минуты вхолостую.
  const sameMovieSet =
    visible.size === base.movies.length &&
    base.movies.every((movie) => visible.has(movie.id));
  if (delta.movies.length === 0 && delta.history.length === 0 && sameMovieSet) {
    return base;
  }

  const movies = [...moviesById.values()]
    .filter((movie) => visible.has(movie.id))
    .sort((a, b) =>
      a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
    );

  const historyById = new Map(base.history.map((entry) => [entry.id, entry]));
  for (const row of delta.history) historyById.set(row.id, mapHistory(row));
  const history = [...historyById.values()].sort((a, b) =>
    a.at < b.at ? 1 : a.at > b.at ? -1 : 0,
  );

  return { ...base, movies, history };
}
