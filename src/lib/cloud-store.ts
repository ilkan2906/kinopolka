"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { setActiveUsers, USERS } from "./constants";
import { supabase, supabaseEnabled } from "./supabase";
import {
  fetchDelta,
  latestStamp,
  mapHistory,
  mapMovie,
  mergeDelta,
  selectEveryPage,
  type HistoryRow,
  type MovieRow,
  type RecommendationRow,
} from "./cloud-sync";
import { allEpisodesPatch, sameMovieTitle } from "./utils";
import { requestPush } from "./push-client";
import type { InviteRow } from "./store-types";
import type {
  DemoState,
  ListDef,
  ListJoinRequest,
  Movie,
  MovieDraft,
  Recommendation,
  RecommendationStatus,
  SheetGrant,
  StatusDef,
  TagDef,
  TypeDef,
  User,
  UserRole,
} from "./types";
import { normalizeTagName, tagKey } from "./tags";
import { rawRewatches } from "./rewatches";
import {
  STATUS_COLOR_CHOICES,
  statusesForOwner,
} from "./statuses";

const EMPTY_STATE: DemoState = {
  movies: [],
  lists: [],
  history: [],
  customTypes: [],
  access: {},
  blacklist: [],
  tags: [],
};

interface ProfileRow {
  id: string;
  name: string;
  initials: string;
  color: string;
  role: "owner" | "editor" | "reader" | "none";
  email?: string | null;
  username?: string | null;
  created_at: string;
  updated_at: string;
}

interface TagRow {
  id: string;
  name: string;
  source: string;
  tmdb_id?: number | null;
  created_by?: string | null;
  created_at: string;
}

interface ListRow {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  color: string;
  emoji: string | null;
  kind?: string | null;
  share_token?: string | null;
  created_at: string;
}

interface BlacklistRow {
  id: string;
  owner_id: string;
  tmdb_id: number;
  kind: "movie" | "tv";
  title: string;
  created_at: string;
}

interface JoinRequestRow {
  id: string;
  list_id: string;
  user_id: string;
  status: "pending" | "approved" | "declined";
  created_at: string;
}

interface MemberRow {
  list_id: string;
  user_id: string;
  can_edit?: boolean | null;
}

interface GrantRow {
  sheet_owner_id: string;
  viewer_id: string;
  can_index: boolean;
  can_view: boolean;
  hidden?: boolean;
}

interface TypeRow {
  id: string;
  label: string;
  episodic: boolean;
  created_by?: string | null;
}

interface StatusRow {
  id: string;
  owner_id: string;
  label: string;
  color: string;
  sort_order: number;
  built_in: boolean;
}

function mapStatus(row: StatusRow): StatusDef {
  return {
    id: row.id,
    ownerId: row.owner_id,
    label: row.label,
    color: row.color || "#9b8cff",
    order: row.sort_order ?? 0,
    builtIn: Boolean(row.built_in),
  };
}

function mapRecommendation(row: RecommendationRow): Recommendation {
  const allowed: RecommendationStatus[] = ["new", "kept", "declined", "added"];
  const status = allowed.includes(row.status as RecommendationStatus)
    ? (row.status as RecommendationStatus)
    : "new";
  return {
    id: row.id,
    fromUserId: row.from_user_id,
    toUserId: row.to_user_id,
    movieId: row.movie_id ?? null,
    title: row.title,
    originalTitle: row.original_title ?? "",
    type: row.type ?? "movie",
    year: row.year ?? 0,
    genres: Array.isArray(row.genres) ? row.genres : [],
    country: row.country ?? "",
    overview: row.overview ?? "",
    posterUrl: row.poster_url ?? "",
    durationMin: row.duration_min ?? null,
    tmdbId: row.tmdb_id ?? null,
    tmdbKind: row.tmdb_kind === "tv" ? "tv" : row.tmdb_kind === "movie" ? "movie" : null,
    comment: row.comment ?? "",
    status,
    createdAt: row.created_at,
    respondedAt: row.responded_at ?? null,
  };
}

// Сверка списков советов: они приходят в каждом ответе синхронизации, и без
// этой проверки любая догрузка перерисовывала бы полку вхолостую.
function sameRecommendations(a: Recommendation[], b: Recommendation[]) {
  if (a.length !== b.length) return false;
  const byId = new Map(b.map((item) => [item.id, item]));
  return a.every((item) => {
    const other = byId.get(item.id);
    return (
      Boolean(other) &&
      other?.status === item.status &&
      (other?.respondedAt ?? "") === (item.respondedAt ?? "")
    );
  });
}

function newId(prefix: string) {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}`;
}

function newInviteCode() {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : Math.random().toString(36).slice(2);
  return random.slice(0, 10);
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const raw =
    parts.length > 1
      ? `${parts[0].charAt(0)}${parts[1].charAt(0)}`
      : name.trim().slice(0, 2);
  return raw.toUpperCase() || "?";
}

function mapUser(row: ProfileRow): User {
  return {
    id: row.id,
    name: row.name,
    initials: row.initials || row.name.trim().charAt(0).toUpperCase() || "?",
    color: row.color || "#e8b45a",
    role: row.role,
    email: row.email ?? undefined,
    username: row.username ?? undefined,
  };
}

function mapTag(row: TagRow): TagDef {
  return {
    id: row.id,
    name: row.name,
    source: row.source === "tmdb" ? "tmdb" : "user",
    tmdbId: row.tmdb_id ?? null,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at,
  };
}

function movieDraftToRow(
  draft: MovieDraft,
  ownerId: string,
  userId: string,
) {
  return {
    owner_id: ownerId,
    tmdb_id: draft.tmdbId ?? null,
    tmdb_kind: draft.tmdbKind ?? null,
    title: draft.title,
    original_title: draft.originalTitle,
    type: draft.type,
    status: draft.status,
    year: draft.year,
    genres: draft.genres,
    country: draft.country,
    companies: draft.companies,
    tags: draft.tags ?? [],
    description: draft.description,
    poster_url: draft.posterUrl,
    directors: draft.directors,
    actors: draft.actors,
    cast_members: draft.cast ?? [],
    age_rating: draft.ageRating,
    recommended: draft.recommended,
    duration_min: draft.durationMin,
    seasons_total: draft.seasonsTotal,
    season_current: draft.seasonCurrent,
    episodes_total: draft.episodesTotal,
    episode_duration_min: draft.episodeDurationMin,
    episode_current: draft.episodeCurrent,
    track_episodes: draft.trackEpisodes ?? false,
    season_episodes: draft.seasonEpisodes ?? [],
    rating: draft.rating,
    comment: draft.comment,
    start_date: draft.startDate || null,
    end_date: draft.endDate || null,
    rewatches: rawRewatches(draft.rewatches),
    collection: draft.collection,
    collection_tmdb_id: draft.collectionTmdbId ?? null,
    trailer_key: draft.trailerKey ?? null,
    watch_url: draft.watchUrl ?? null,
    watch_season: draft.watchSeason ?? null,
    watch_episode: draft.watchEpisode ?? null,
    watch_minute: draft.watchMinute ?? null,
    watched_at: draft.watchedAt ?? null,
    watch_mode: draft.watchMode ?? null,
    wparty_url: draft.wpartyUrl ?? null,
    list_only: draft.listOnly ?? false,
    list_ids: draft.listIds,
    updated_at: new Date().toISOString(),
    updated_by: userId,
  };
}

const PATCH_COLUMNS: Record<string, string> = {
  tmdbId: "tmdb_id",
  tmdbKind: "tmdb_kind",
  title: "title",
  originalTitle: "original_title",
  type: "type",
  status: "status",
  year: "year",
  genres: "genres",
  country: "country",
  companies: "companies",
  tags: "tags",
  description: "description",
  posterUrl: "poster_url",
  directors: "directors",
  actors: "actors",
  cast: "cast_members",
  ageRating: "age_rating",
  recommended: "recommended",
  durationMin: "duration_min",
  seasonsTotal: "seasons_total",
  seasonCurrent: "season_current",
  episodesTotal: "episodes_total",
  episodeDurationMin: "episode_duration_min",
  episodeCurrent: "episode_current",
  trackEpisodes: "track_episodes",
  seasonEpisodes: "season_episodes",
  rating: "rating",
  comment: "comment",
  startDate: "start_date",
  endDate: "end_date",
  rewatches: "rewatches",
  collection: "collection",
  collectionTmdbId: "collection_tmdb_id",
  trailerKey: "trailer_key",
  watchUrl: "watch_url",
  watchSeason: "watch_season",
  watchEpisode: "watch_episode",
  watchMinute: "watch_minute",
  watchedAt: "watched_at",
  watchMode: "watch_mode",
  wpartyUrl: "wparty_url",
  listOnly: "list_only",
  listIds: "list_ids",
};

function moviePatchToRow(patch: Partial<Movie>, userId: string) {
  const row: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    updated_by: userId,
  };
  for (const [key, value] of Object.entries(patch)) {
    const column = PATCH_COLUMNS[key];
    if (!column) continue;
    if (key === "startDate" || key === "endDate") {
      row[column] = value ? value : null;
    } else if (key === "rewatches") {
      // Храним как есть, вместе с ещё пустой строкой: иначе после
      // обновления из базы только что добавленный пересмотр исчезал бы
      // прямо под руками, пока человек вписывает даты.
      row[column] = rawRewatches(value);
    } else {
      row[column] = value;
    }
  }
  return row;
}

function draftToMovie(
  draft: MovieDraft,
  id: string,
  ownerId: string,
  userId: string,
): Movie {
  const now = new Date().toISOString();
  return {
    id,
    tmdbId: draft.tmdbId ?? null,
    tmdbKind: draft.tmdbKind ?? null,
    title: draft.title,
    originalTitle: draft.originalTitle,
    type: draft.type,
    status: draft.status,
    year: draft.year,
    genres: draft.genres,
    country: draft.country,
    companies: draft.companies,
    tags: draft.tags ?? [],
    description: draft.description,
    posterUrl: draft.posterUrl,
    directors: draft.directors,
    actors: draft.actors,
    cast: draft.cast ?? [],
    ageRating: draft.ageRating,
    recommended: draft.recommended,
    durationMin: draft.durationMin,
    seasonsTotal: draft.seasonsTotal,
    seasonCurrent: draft.seasonCurrent,
    episodesTotal: draft.episodesTotal,
    episodeDurationMin: draft.episodeDurationMin,
    episodeCurrent: draft.episodeCurrent,
    trackEpisodes: draft.trackEpisodes ?? false,
    seasonEpisodes: draft.seasonEpisodes ?? [],
    rating: draft.rating,
    comment: draft.comment,
    startDate: draft.startDate,
    endDate: draft.endDate,
    rewatches: rawRewatches(draft.rewatches),
    collection: draft.collection,
    collectionTmdbId: draft.collectionTmdbId ?? null,
    trailerKey: draft.trailerKey ?? null,
    watchUrl: draft.watchUrl ?? null,
    watchSeason: draft.watchSeason ?? null,
    watchEpisode: draft.watchEpisode ?? null,
    watchMinute: draft.watchMinute ?? null,
    watchedAt: draft.watchedAt ?? null,
    watchMode: draft.watchMode ?? null,
    wpartyUrl: draft.wpartyUrl ?? null,
    listOnly: draft.listOnly ?? false,
    listIds: draft.listIds,
    createdBy: ownerId,
    createdAt: now,
    updatedAt: now,
    updatedBy: userId,
  };
}

interface PendingHistoryEntry {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

// Операции, которые не удалось отправить в Supabase из-за отсутствия сети.
// Хранятся в localStorage по каждому пользователю и повторяются при онлайне.
interface PendingOp {
  id: string;
  kind: "add" | "update" | "delete";
  movieId: string;
  ownerId: string;
  at: string;
  draft?: MovieDraft;
  patch?: Partial<Movie>;
  history?: PendingHistoryEntry[];
}

const PENDING_PREFIX = "kinopolka.pending.v1";

function pendingKey(userId: string) {
  return `${PENDING_PREFIX}.${userId}`;
}

function readPending(userId: string): PendingOp[] {
  try {
    const raw = window.localStorage.getItem(pendingKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingOp[]) : [];
  } catch {
    return [];
  }
}

function writePending(userId: string, ops: PendingOp[]) {
  try {
    if (ops.length === 0) window.localStorage.removeItem(pendingKey(userId));
    else window.localStorage.setItem(pendingKey(userId), JSON.stringify(ops));
  } catch {
    // Переполнение localStorage не должно ломать само приложение.
  }
}

// Последняя удачная копия базы. Нужна, чтобы сайт открывался и позволял
// добавлять тайтлы без интернета, а не показывал пустой экран.
const SNAPSHOT_PREFIX = "kinopolka.offline.v1";

interface OfflineSnapshot {
  at: string;
  profile: ProfileRow | null;
  state: DemoState;
  users: User[];
  invites: InviteRow[];
}

function snapshotKey(userId: string) {
  return `${SNAPSHOT_PREFIX}.${userId}`;
}

function readSnapshot(userId: string): OfflineSnapshot | null {
  try {
    const raw = window.localStorage.getItem(snapshotKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSnapshot;
    if (!parsed || !Array.isArray(parsed.state?.movies)) return null;
    if (!Array.isArray(parsed.state.lists)) parsed.state.lists = [];
    if (!Array.isArray(parsed.state.history)) parsed.state.history = [];
    if (!Array.isArray(parsed.state.customTypes)) parsed.state.customTypes = [];
    if (!parsed.state.access) parsed.state.access = {};
    return parsed;
  } catch {
    return null;
  }
}

function writeSnapshot(userId: string, snap: OfflineSnapshot) {
  try {
    window.localStorage.setItem(snapshotKey(userId), JSON.stringify(snap));
  } catch {
    // Снимок — вспомогательный: если места нет, работаем без него.
  }
}

function isNetworkFailure(message: string) {
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed|timed out/i.test(
    message,
  );
}

function browserOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function isBrowserOnline() {
  return typeof navigator === "undefined" || navigator.onLine;
}

const CREDIT_COLUMNS = [
  "directors",
  "actors",
  "cast_members",
  "companies",
  "age_rating",
  "recommended",
  "tmdb_id",
];

function withoutCredits(row: Record<string, unknown>) {
  const copy = { ...row };
  for (const key of CREDIT_COLUMNS) delete copy[key];
  return copy;
}

// Теги пришли в миграции v9. Пока её не применили, пробуем сохранить тайтл
// без тегов, но не выдаём это за потерю режиссёров и актёров: предупреждение
// про титры должно оставаться честным.
function withoutTags(row: Record<string, unknown>) {
  if (!("tags" in row)) return row;
  const copy = { ...row };
  delete copy.tags;
  return copy;
}

function isMissingColumnError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    /column .* does not exist/i.test(error.message ?? "") ||
    /could not find the .* column/i.test(error.message ?? "")
  );
}

// Технический текст Postgres не должен пугать человека. Особенно частая
// ситуация — два своих тайтла с одним номером TMDb.
function dbErrorMessage(message: string) {
  if (/movies_owner_tmdb_idx/i.test(message)) {
    return "Этот номер TMDb уже привязан к другому тайтлу на вашей полке. Привязка не сохранена, остальные поля обновлены.";
  }
  if (/duplicate key value violates unique constraint/i.test(message)) {
    return "Такая запись уже есть — повтор не сохранён.";
  }
  return message;
}

interface WriteResult {
  message: string | null;
  missingColumns: boolean;
}

// Если миграция ещё не применена, не роняем сохранение целиком: повторяем
// запрос без новых полей и подсказываем владельцу запустить SQL.
async function insertMovieRow(
  id: string,
  row: Record<string, unknown>,
): Promise<WriteResult> {
  if (!supabase) return { message: "Supabase не настроен", missingColumns: false };
  const first = await supabase.from("movies").insert({ id, ...row });
  if (first.error && isMissingColumnError(first.error)) {
    // Сначала отбрасываем только теги: скорее всего не применена v9.
    const tagRetry = await supabase
      .from("movies")
      .insert({ id, ...withoutTags(row) });
    if (!tagRetry.error) return { message: null, missingColumns: false };
    if (!isMissingColumnError(tagRetry.error)) {
      return { message: dbErrorMessage(tagRetry.error.message), missingColumns: false };
    }
    const retry = await supabase
      .from("movies")
      .insert({ id, ...withoutCredits(withoutTags(row)) });
    return retry.error
      ? { message: dbErrorMessage(retry.error.message), missingColumns: false }
      : { message: null, missingColumns: true };
  }
  return {
    message: first.error ? dbErrorMessage(first.error.message) : null,
    missingColumns: false,
  };
}

async function updateMovieRow(
  id: string,
  row: Record<string, unknown>,
): Promise<WriteResult> {
  if (!supabase) return { message: "Supabase не настроен", missingColumns: false };
  const first = await supabase.from("movies").update(row).eq("id", id);
  if (first.error && isMissingColumnError(first.error)) {
    const tagRetry = await supabase
      .from("movies")
      .update(withoutTags(row))
      .eq("id", id);
    if (!tagRetry.error) return { message: null, missingColumns: false };
    if (!isMissingColumnError(tagRetry.error)) {
      return { message: dbErrorMessage(tagRetry.error.message), missingColumns: false };
    }
    const retry = await supabase
      .from("movies")
      .update(withoutCredits(withoutTags(row)))
      .eq("id", id);
    return retry.error
      ? { message: dbErrorMessage(retry.error.message), missingColumns: false }
      : { message: null, missingColumns: true };
  }
  return {
    message: first.error ? dbErrorMessage(first.error.message) : null,
    missingColumns: false,
  };
}

async function upsertMovieRows(
  rows: Record<string, unknown>[],
): Promise<WriteResult> {
  if (!supabase) return { message: "Supabase не настроен", missingColumns: false };
  const first = await supabase
    .from("movies")
    .upsert(rows, { onConflict: "id" });
  if (first.error && isMissingColumnError(first.error)) {
    const tagRetry = await supabase
      .from("movies")
      .upsert(rows.map(withoutTags), { onConflict: "id" });
    if (!tagRetry.error) return { message: null, missingColumns: false };
    if (!isMissingColumnError(tagRetry.error)) {
      return { message: dbErrorMessage(tagRetry.error.message), missingColumns: false };
    }
    const retry = await supabase
      .from("movies")
      .upsert(rows.map((row) => withoutCredits(withoutTags(row))), {
        onConflict: "id",
      });
    return retry.error
      ? { message: dbErrorMessage(retry.error.message), missingColumns: false }
      : { message: null, missingColumns: true };
  }
  return {
    message: first.error ? dbErrorMessage(first.error.message) : null,
    missingColumns: false,
  };
}

function applyPendingOps(base: DemoState, ops: PendingOp[], userId: string): DemoState {
  let movies = base.movies;
  for (const op of ops) {
    if (op.kind === "add" && op.draft) {
      if (!movies.some((movie) => movie.id === op.movieId)) {
        movies = [
          draftToMovie(op.draft, op.movieId, op.ownerId, userId),
          ...movies,
        ];
      }
    } else if (op.kind === "update" && op.patch) {
      const patch = op.patch;
      movies = movies.map((movie) =>
        movie.id === op.movieId ? { ...movie, ...patch } : movie,
      );
    } else if (op.kind === "delete") {
      movies = movies.filter((movie) => movie.id !== op.movieId);
    }
  }
  return movies === base.movies ? base : { ...base, movies };
}

function mapType(row: TypeRow): TypeDef {
  return {
    id: row.id,
    label: row.label,
    episodic: row.episodic,
    custom: true,
    createdBy: row.created_by ?? undefined,
  };
}

// PostgREST отдаёт не больше 1000 строк за один запрос — постраничная загрузка
// и догрузка изменений живут в cloud-sync.

// Почтy участников не читаем списком: на колонку email отозваны права
// (миграция v12). Своя почта берётся из сессии Supabase.
const PROFILE_COLUMNS =
  "id,name,initials,color,role,username,created_at,updated_at";

// Лента хранит только последнюю неделю: старое удаляет prune_history() в базе
// по расписанию, а клиент и не просит больше — иначе история растёт вечно
// и каждая загрузка тянет мегабайты.
const HISTORY_DAYS = 7;

function historySince() {
  return new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
}

// Почтa участников видит только главный владелец полки: колонка email закрыта
// для клиентов (миграция v12), а владельцу её отдаёт служебная функция
// member_emails(). Пока миграция не применена, читаем колонку напрямую —
// так поведение не меняется до обновления базы.
async function fetchMemberEmails(client: {
  rpc: (fn: string) => PromiseLike<{
    data: unknown;
    error: { message: string } | null;
  }>;
  from: (table: string) => {
    select: (columns: string) => PromiseLike<{
      data: unknown;
      error: { message: string } | null;
    }>;
  };
}) {
  const byId = new Map<string, string>();
  try {
    const viaFunction = await client.rpc("member_emails");
    const rows = viaFunction.error
      ? (await client.from("profiles").select("id,email")).data
      : viaFunction.data;
    for (const row of (rows ?? []) as { id?: string; email?: string | null }[]) {
      if (row?.id && row.email) byId.set(row.id, row.email);
    }
  } catch {
    // Почтa — не критичные данные: без неё полка работает.
  }
  return byId;
}

// Без сети supabase-js может не вернуть ошибку, а выбросить исключение.
// Ловим его здесь, чтобы вызывающий код всегда получал { ok: false } и мог
// переключиться на сохранённую копию вместо пустого экрана.
async function fetchAll() {
  try {
    return await fetchAllUnsafe();
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function fetchAllUnsafe() {
  if (!supabase) {
    return { ok: false as const, error: "Supabase не настроен" };
  }

  const client = supabase;

  const [
    profiles,
    moviesPage,
    lists,
    members,
    grants,
    historyPage,
    types,
    invites,
    blacklistPage,
    joinRequests,
    tags,
    statuses,
    recommendationsPage,
  ] = await Promise.all([
      client.from("profiles").select(PROFILE_COLUMNS).order("created_at"),
      selectEveryPage<MovieRow>((from, to) =>
        client
          .from("movies")
          .select("*")
          .order("created_at", { ascending: false })
          .range(from, to),
      ),
      client.from("lists").select("*").order("created_at"),
      client.from("list_members").select("*"),
      client.from("sheet_grants").select("*"),
      selectEveryPage<HistoryRow>((from, to) =>
        client
          .from("history")
          .select("*")
          .gte("at", historySince())
          .order("at", { ascending: false })
          .range(from, to),
      ),
      client.from("custom_types").select("*").order("created_at"),
      client.from("invites").select("*").order("created_at", {
        ascending: false,
      }),
      selectEveryPage<BlacklistRow>((from, to) =>
        client
          .from("tmdb_blacklist")
          .select("*")
          .order("created_at")
          .range(from, to),
      ),
      client
        .from("list_join_requests")
        .select("*")
        .order("created_at", { ascending: false }),
      client.from("tags").select("*").order("name"),
      // v11: пока миграция не применена, полка работает на стартовом наборе.
      client
        .from("status_defs")
        .select("*")
        .order("owner_id")
        .order("sort_order"),
      selectEveryPage<RecommendationRow>((from, to) =>
        client
          .from("recommendations")
          .select("*")
          .order("created_at", { ascending: false })
          .range(from, to),
      ),
    ]);

  const failed = [profiles, lists, members, grants, types, invites].find(
    (result) => result.error,
  );
  const firstError =
    failed?.error?.message ?? moviesPage.error ?? historyPage.error;
  if (firstError) {
    return { ok: false as const, error: firstError };
  }

  // Почтa: владелец полки видит адреса всех, остальные — только свои (из сессии).
  const emails = await fetchMemberEmails(client);

  const profileRows = ((profiles.data ?? []) as ProfileRow[]).map((row) => ({
    ...row,
    email: emails.get(row.id) ?? row.email ?? null,
  }));
  const movieRows = moviesPage.rows;
  const listRows = (lists.data ?? []) as ListRow[];
  const memberRows = (members.data ?? []) as MemberRow[];
  const grantRows = (grants.data ?? []) as GrantRow[];
  const historyRows = historyPage.rows;
  const typeRows = (types.data ?? []) as TypeRow[];
  const inviteRows = (invites.data ?? []) as InviteRow[];
  const blacklistRows = blacklistPage.error ? [] : blacklistPage.rows;
  const joinRequestRows = (joinRequests.data ?? []) as JoinRequestRow[];
  // Если миграция v9 ещё не применена, полка продолжает работать без тегов.
  const tagRows = tags.error ? [] : ((tags.data ?? []) as TagRow[]);
  const statusRows = statuses.error ? [] : ((statuses.data ?? []) as StatusRow[]);
  const recommendationRows = recommendationsPage.error
    ? []
    : recommendationsPage.rows;

  const membersByList = new Map<string, MemberRow[]>();
  for (const member of memberRows) {
    const current = membersByList.get(member.list_id) ?? [];
    current.push(member);
    membersByList.set(member.list_id, current);
  }

  const access: DemoState["access"] = {};
  for (const grant of grantRows) {
    access[grant.sheet_owner_id] ??= {};
    access[grant.sheet_owner_id][grant.viewer_id] = {
      index: grant.can_index,
      view: grant.can_view,
      hidden: grant.hidden ?? false,
    };
  }

  const listTitleById = new Map(listRows.map((row) => [row.id, row.title]));
  const profileNameById = new Map(
    profileRows.map((row) => [row.id, row.name]),
  );

  return {
    ok: true as const,
    profiles: profileRows,
    invites: inviteRows,
    // Отметка времени, от которой потом догружаются только изменения.
    since: latestStamp(movieRows, historyRows, ""),
    joinRequests: joinRequestRows.map((row) => ({
      id: row.id,
      listId: row.list_id,
      listTitle: listTitleById.get(row.list_id) ?? "Список",
      userId: row.user_id,
      userName: profileNameById.get(row.user_id) ?? "Пользователь",
      status: row.status,
      createdAt: row.created_at,
    })),
    state: {
      movies: movieRows.map(mapMovie),
      lists: listRows.map<ListDef>((row) => {
        const members = membersByList.get(row.id) ?? [];
        return {
          id: row.id,
          title: row.title,
          description: row.description ?? "",
          color: row.color,
          emoji: row.emoji ?? "",
          ownerId: row.owner_id,
          shared: row.kind === "shared",
          sharedWith: members.map((member) => member.user_id),
          editors: members
            .filter((member) => member.can_edit)
            .map((member) => member.user_id),
          shareToken: row.share_token ?? null,
          createdAt: row.created_at,
        };
      }),
      history: historyRows.map(mapHistory),
      customTypes: typeRows.map(mapType),
      access,
      blacklist: blacklistRows.map((row) => ({
        id: row.id,
        ownerId: row.owner_id,
        tmdbId: row.tmdb_id,
        kind: row.kind,
        title: row.title,
        createdAt: row.created_at,
      })),
      tags: tagRows.map(mapTag),
      statuses: statusRows.map(mapStatus),
      recommendations: recommendationRows.map(mapRecommendation),
    } satisfies DemoState,
  };
}

export interface CloudSignUpInput {
  name: string;
  username: string;
  email: string;
  password: string;
  inviteCode: string;
}

interface LoginCodeResponse {
  code?: string | null;
  tokenHash?: string;
  email?: string;
  error?: string;
}

// Единая точка обращения к серверному маршруту входа по коду. Маршрут живёт
// отдельно, потому что служебный ключ Supabase нельзя держать в браузере.
async function callLoginCode(
  action: "signin" | "get" | "regenerate",
  token: string | undefined,
  extra: Record<string, unknown> = {},
): Promise<LoginCodeResponse> {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch("/api/login-code", {
      method: "POST",
      headers,
      body: JSON.stringify({ action, ...extra }),
    });
    const data = (await response.json().catch(() => ({}))) as LoginCodeResponse;
    if (!response.ok) {
      return { error: data.error ?? "Не удалось выполнить запрос" };
    }
    return data;
  } catch {
    return { error: "Сервер недоступен. Проверьте подключение и попробуйте снова." };
  }
}

export function useCloudStore() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [state, setState] = useState<DemoState>(EMPTY_STATE);
  const [users, setUsers] = useState<User[]>([]);
  const [pendingUsers, setPendingUsers] = useState<User[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [joinRequests, setJoinRequests] = useState<ListJoinRequest[]>([]);
  const [authReady, setAuthReady] = useState(!supabaseEnabled);
  const [profileReady, setProfileReady] = useState(!supabaseEnabled);
  const [hydrated, setHydrated] = useState(!supabaseEnabled);
  const [dataError, setDataError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingOps, setPendingOps] = useState<PendingOp[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [creditsWarning, setCreditsWarning] = useState(false);
  const [loginCode, setLoginCode] = useState<string | null>(null);
  const [loginCodeBusy, setLoginCodeBusy] = useState(false);
  const sessionUserId = session?.user.id ?? null;
  const profileId = profile?.id;
  const profileRole = profile?.role;

  const profileRef = useRef<ProfileRow | null>(null);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const pendingRef = useRef<PendingOp[]>([]);
  // Отметка времени последней синхронизации: от неё догружаются изменения.
  const sinceRef = useRef<string>("");
  const lastDeltaRef = useRef(0);
  const syncingRef = useRef(false);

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

  /* eslint-disable react-hooks/set-state-in-effect -- очередь восстанавливается из localStorage при смене пользователя */
  useEffect(() => {
    if (!profileId) {
      pendingRef.current = [];
      setPendingOps([]);
      return;
    }
    const stored = readPending(profileId);
    pendingRef.current = stored;
    setPendingOps(stored);
  }, [profileId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const applyPending = useCallback(
    (next: PendingOp[]) => {
      pendingRef.current = next;
      setPendingOps(next);
      if (profileId) writePending(profileId, next);
    },
    [profileId],
  );

  const pushPending = useCallback(
    (op: PendingOp) => {
      applyPending([...pendingRef.current, op]);
    },
    [applyPending],
  );

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // Ссылка из письма «Забыли пароль?» открывает режим установки нового
      // пароля. Остальные события токена не должны пересоздавать профиль.
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
      }
      if (event === "SIGNED_OUT") {
        setRecoveryMode(false);
      }
      setSession((prev) =>
        prev?.user.id === next?.user.id ? prev : next,
      );
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect -- синхронизация с Supabase после входа/выхода */
  useEffect(() => {
    if (!supabase) return;
    if (!sessionUserId) {
      setProfile(null);
      setProfileReady(true);
      setHydrated(true);
      setState(EMPTY_STATE);
      setUsers([]);
      setPendingUsers([]);
      setInvites([]);
      setJoinRequests([]);
      setDataError(null);
      // Следующий вход начинает синхронизацию с полной загрузки.
      sinceRef.current = "";
      return;
    }

    let cancelled = false;
    if (profileRef.current?.id !== sessionUserId) {
      setProfileReady(false);
    }
    // Открыли сайт без интернета — берём профиль из сохранённой копии,
    // иначе вместо полки будет экран «нет доступа».
    if (browserOffline()) {
      const snap = readSnapshot(sessionUserId);
      if (snap?.profile) {
        setProfile(snap.profile);
        setProfileError(null);
        setProfileReady(true);
        return;
      }
    }
    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", sessionUserId)
        .maybeSingle();
      if (cancelled) return;
      if (error && isNetworkFailure(error.message)) {
        const snap = readSnapshot(sessionUserId);
        if (snap?.profile) {
          setProfile(snap.profile);
          setProfileError(null);
          setProfileReady(true);
          return;
        }
      }
      let row = (data as ProfileRow | null) ?? null;
      let setupError: string | null = null;
      if (error) setupError = error.message;
      if (!row) {
        // Профиль мог не создаться, если триггер не успел сработать.
        // Функция создаст его: первый пользователь станет владельцем.
        const ensured = await supabase.rpc("ensure_profile");
        if (!ensured.error && ensured.data) {
          row = ensured.data as ProfileRow;
        } else if (ensured.error) {
          setupError = ensured.error.message;
        }
      }
      if (cancelled) return;
      if (row && row.role === "none") {
        const claimed = await supabase.rpc("claim_ownership");
        if (!claimed.error && claimed.data) {
          const refreshed = await supabase
            .from("profiles")
            .select(PROFILE_COLUMNS)
            .eq("id", sessionUserId)
            .maybeSingle();
          if (refreshed.data) row = refreshed.data as ProfileRow;
        }
      }
      if (cancelled) return;
      setProfileError(!row ? setupError : null);
      setProfile((prev) => {
        if (
          prev &&
          row &&
          prev.id === row.id &&
          prev.name === row.name &&
          prev.initials === row.initials &&
          prev.color === row.color &&
          prev.role === row.role
        ) {
          return prev;
        }
        return row;
      });
      setProfileReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [sessionUserId]);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setDataError(null);
    const result = await fetchAll();
    if (!result.ok) {
      const cacheId = profileId ?? sessionUserId;
      const snap = cacheId ? readSnapshot(cacheId) : null;
      // Без сети показываем последнюю сохранённую копию: иначе на телефоне
      // в метро сайт выглядел бы пустым и добавлять было бы некуда.
      if (snap && (browserOffline() || isNetworkFailure(result.error))) {
        setState(
          pendingRef.current.length > 0
            ? applyPendingOps(snap.state, pendingRef.current, cacheId ?? "local")
            : snap.state,
        );
        setInvites(snap.invites);
        setJoinRequests([]);
        setUsers(snap.users);
        setPendingUsers([]);
        setActiveUsers(snap.users);
        setHydrated(true);
        return;
      }
      setDataError(result.error);
      setHydrated(true);
      return;
    }
    setState(
      pendingRef.current.length > 0
        ? applyPendingOps(
            result.state,
            pendingRef.current,
            profileId ?? "local",
          )
        : result.state,
    );
    setInvites(result.invites);
    setJoinRequests(result.joinRequests);
    const activeUsers = result.profiles
      .filter((row) => row.role !== "none")
      .map(mapUser);
    setUsers(activeUsers);
    setPendingUsers(
      result.profiles.filter((row) => row.role === "none").map(mapUser),
    );
    setActiveUsers(activeUsers);
    setHydrated(true);
    // Полная загрузка — новая точка отсчёта для догрузки изменений.
    sinceRef.current = result.since;
    const cacheId = profileId ?? sessionUserId;
    if (cacheId) {
      writeSnapshot(cacheId, {
        at: new Date().toISOString(),
        profile: profileRef.current,
        // История бывает огромной, а для офлайн-добавления она не нужна.
        state: { ...result.state, history: [] },
        users: activeUsers,
        invites: result.invites,
      });
    }
  }, [profileId, sessionUserId]);

  // Перечитать свой профиль: после одобрения заявки владельцем роль меняется
  // с none на editor/reader, и экран «Нужен доступ» должен смениться полкой.
  const refreshProfile = useCallback(async () => {
    if (!supabase || !session) return;
    const { data } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", session.user.id)
      .maybeSingle();
    if (data) setProfile(data as ProfileRow);
    await refresh();
  }, [refresh, session]);

  // Догрузка изменений вместо повторной загрузки всей базы. Полная загрузка
  // тянет несколько мегабайт (все тайтлы и вся история), поэтому после каждой
  // правки это было бы слишком дорого, особенно на телефоне.
  const applyDelta = useCallback(
    async (options?: { force?: boolean }) => {
      if (!supabase) return;
      const since = sinceRef.current;
      // Нет точки отсчёта (например, полная загрузка ещё не прошла) — читаем всё.
      if (!since) {
        void refresh();
        return;
      }
      // Переключение вкладок и возврат в окно не должны превращаться в поток
      // запросов: без правок хватает пары проверок в минуту.
      const now = Date.now();
      if (!options?.force && now - lastDeltaRef.current < 20_000) return;
      lastDeltaRef.current = now;

      const result = await fetchDelta(since);
      if (!result.ok) {
        // Без сети молчим: показанного хватает, а ошибку показывать незачем.
        if (browserOffline() || isNetworkFailure(result.error)) return;
        void refresh();
        return;
      }
      sinceRef.current = result.delta.at;
      setState((prev) => {
        const merged = mergeDelta(prev, result.delta);
        // Советы приходят в каждом ответе целиком: статус меняется без
        // изменения тайтлов, и без этого список застыл бы до перезагрузки.
        const recommendations = result.delta.recommendations.map(
          mapRecommendation,
        );
        const recommendationsChanged = !sameRecommendations(
          prev.recommendations ?? [],
          recommendations,
        );
        if (merged === prev && !recommendationsChanged) return prev;
        const next = recommendationsChanged
          ? { ...merged, recommendations }
          : merged;
        return applyPendingOps(
          next,
          pendingRef.current,
          profileId ?? "local",
        );
      });
    },
    [profileId, refresh],
  );

  // После правок синхронизируемся не сразу: серия изменений (например,
  // массовая смена статуса) иначе дёргала бы базу на каждый тайтл.
  const refreshTimerRef = useRef<number | null>(null);
  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      // Своя правка — повод синхронизироваться сразу, без паузы.
      void applyDelta({ force: true });
    }, 600);
  }, [applyDelta]);

  useEffect(
    () => () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!supabase) return;
    if (!profileId || profileRole === "none") {
      setHydrated(true);
      return;
    }
    void refresh();
  }, [profileId, profileRole, refresh]);

  // Фоновая догрузка: правки других участников должны появляться сами, а не
  // только после перезагрузки страницы. Каждый тик — несколько килобайт.
  useEffect(() => {
    if (!supabase || !profileId || profileRole === "none") return;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      if (browserOffline()) return;
      // Пока полная загрузка не прошла, догружать нечего.
      if (!sinceRef.current) return;
      void applyDelta();
    };
    const timer = window.setInterval(tick, 90_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [applyDelta, profileId, profileRole]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const currentUser = useMemo<User>(() => {
    const base = profile ? mapUser(profile) : (users[0] ?? USERS[0]);
    // Своя почта берётся из сессии: колонку email в profiles читать нельзя
    // (миграция v12 закрыла её для всех клиентов).
    const email = session?.user.email ?? base.email;
    return email === base.email ? base : { ...base, email };
  }, [profile, session?.user.email, users]);

  const signIn = useCallback(async (identifier: string, password: string) => {
    if (!supabase) return { error: "Supabase не настроен" };
    // Войти можно почтой или логином. Supabase Auth знает только почту,
    // поэтому логин сначала превращаем в email через безопасную функцию.
    let email = identifier.trim();
    if (email && !email.includes("@")) {
      const { data, error } = await supabase.rpc("email_by_username", {
        p_username: email,
      });
      if (error) {
        return { error: `Не удалось проверить логин: ${error.message}` };
      }
      if (!data) {
        return {
          error:
            "Логин не найден. Проверьте написание или войдите по почте.",
        };
      }
      email = String(data);
    }
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error: error?.message ?? null };
  }, []);

  const signUp = useCallback(async (input: CloudSignUpInput) => {
    if (!supabase) return { error: "Supabase не настроен", needsConfirmation: false };
    const username = input.username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) {
      return {
        error:
          "Логин: 3–24 символа, только латинские буквы, цифры, точка, дефис или подчёркивание.",
        needsConfirmation: false,
      };
    }
    // Проверяем занятость заранее, чтобы человек не ждал письма зря. Если
    // миграция ещё не применена, просто пропускаем проверку.
    const available = await supabase.rpc("username_available", {
      p_username: username,
    });
    if (!available.error && available.data === false) {
      return { error: "Этот логин уже занят — выберите другой.", needsConfirmation: false };
    }

    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: {
        // Ссылка из письма должна возвращать на тот адрес, где регистрировались
        // (Netlify, workers.dev или localhost), а не всегда на Site URL.
        emailRedirectTo: `${window.location.origin}/`,
        data: {
          name: input.name.trim(),
          username,
          invite_code: input.inviteCode.trim() || null,
        },
      },
    });
    // Новый аккаунт без доступа: владельцу приходит пуш-заявка.
    if (!error) void requestPush("owner", "signup");
    return {
      error: error?.message ?? null,
      needsConfirmation: Boolean(!error && !data.session),
    };
  }, []);

  // Подтверждение почты: ссылка из письма или код, если он есть в шаблоне.
  // Ссылка удобна не всегда (почта на телефоне), поэтому код тоже поддержан.
  const verifySignup = useCallback(async (email: string, token: string) => {
    if (!supabase) return { error: "Supabase не настроен" };
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: token.replace(/\s+/g, ""),
      type: "signup",
    });
    return { error: error?.message ?? null };
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    if (!supabase) return { error: "Supabase не настроен" };
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    return { error: error?.message ?? null };
  }, []);

  const redeemInvite = useCallback(async (code: string) => {
    if (!supabase || !session) return "Сначала войдите в аккаунт";
    const { data, error } = await supabase.rpc("redeem_invite", {
      p_code: code.trim(),
    });
    if (error) return error.message;
    if (!data) return "Код не найден или уже использован";
    const { data: nextProfile } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", session.user.id)
      .maybeSingle();
    if (nextProfile) setProfile(nextProfile as ProfileRow);
    return null;
  }, [session]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setState(EMPTY_STATE);
    setUsers([]);
    setPendingUsers([]);
    setInvites([]);
    setJoinRequests([]);
    setRecoveryMode(false);
    pendingRef.current = [];
    setPendingOps([]);
  }, []);

  // Удаление своего аккаунта. SQL-функция работает под security definer и
  // трогает только auth.uid() — чужой аккаунт так удалить нельзя.
  const deleteMyAccount = useCallback(async () => {
    if (!supabase) return { error: "Supabase не настроен" };
    const { error } = await supabase.rpc("delete_my_account");
    if (error) return { error: error.message };

    await supabase.auth.signOut().catch(() => undefined);
    setSession(null);
    setProfile(null);
    setState(EMPTY_STATE);
    setUsers([]);
    setPendingUsers([]);
    setInvites([]);
    setJoinRequests([]);
    setRecoveryMode(false);
    pendingRef.current = [];
    setPendingOps([]);
    return { error: null };
  }, []);

  // Размер базы: Supabase не отдаёт эти данные клиенту напрямую, поэтому
  // читаем через функцию db_usage().
  const dbUsage = useCallback(async () => {
    if (!supabase) return null;
    const { data, error } = await supabase.rpc("db_usage");
    if (error || !data) return null;
    const row = data as {
      bytes?: number;
      limitBytes?: number;
      percent?: number;
    };
    return {
      bytes: Number(row.bytes ?? 0),
      limitBytes: Number(row.limitBytes ?? 0),
      percent: Number(row.percent ?? 0),
    };
  }, []);

  // Вход без пароля: Supabase отправляет на почту ссылку, по которой можно
  // войти в аккаунт. Это удобно на чужом устройстве и не требует хранить
  // пароль. Новых пользователей так не создаём — только вход в существующий.
  const sendLoginLink = useCallback(async (email: string) => {
    if (!supabase) return { error: "Supabase не настроен" };
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/`,
      },
    });
    return { error: error?.message ?? null };
  }, []);

  // Вход по коду: сервер находит аккаунт по коду и выдаёт одноразовый токен,
  // который клиент сразу обменивает на сессию.
  const signInWithCode = useCallback(async (code: string) => {
    if (!supabase) return { error: "Supabase не настроен" };
    const result = await callLoginCode("signin", undefined, { code });
    if (result.error) return { error: result.error };
    if (!result.tokenHash) {
      return { error: "Не удалось получить сессию. Попробуйте ещё раз." };
    }
    const { error } = await supabase.auth.verifyOtp({
      token_hash: result.tokenHash,
      type: "magiclink",
    });
    return { error: error?.message ?? null };
  }, []);

  // Показать сохранённый код, а если его ещё нет — создать. Вызывается после
  // подтверждения почты и при открытии профиля.
  const ensureLoginCode = useCallback(async () => {
    if (!session) return { code: null, error: "Сначала войдите в аккаунт" };
    setLoginCodeBusy(true);
    try {
      const current = await callLoginCode("get", session.access_token);
      if (current.code) {
        setLoginCode(current.code);
        return { code: current.code, error: null };
      }
      if (current.error) {
        return { code: null, error: current.error };
      }
      const created = await callLoginCode("regenerate", session.access_token);
      if (created.code) setLoginCode(created.code);
      return { code: created.code ?? null, error: created.error ?? null };
    } finally {
      setLoginCodeBusy(false);
    }
  }, [session]);

  const regenerateLoginCode = useCallback(async () => {
    if (!session) return { code: null, error: "Сначала войдите в аккаунт" };
    setLoginCodeBusy(true);
    try {
      const created = await callLoginCode("regenerate", session.access_token);
      if (created.code) setLoginCode(created.code);
      return { code: created.code ?? null, error: created.error ?? null };
    } finally {
      setLoginCodeBusy(false);
    }
  }, [session]);

  const requestPasswordReset = useCallback(async (email: string) => {
    if (!supabase) return { error: "Supabase не настроен" };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/`,
    });
    return { error: error?.message ?? null };
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (!supabase) return { error: "Supabase не настроен" };
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) setRecoveryMode(false);
    return { error: error?.message ?? null };
  }, []);

  const addHistory = useCallback(
    async (
      entries: {
        movieId: string;
        field: string;
        oldValue: unknown;
        newValue: unknown;
      }[],
    ) => {
      if (!supabase || entries.length === 0) return;
      await supabase.from("history").insert(
        entries.map((entry) => ({
          id: newId("h"),
          movie_id: entry.movieId,
          field: entry.field,
          old_value: entry.oldValue,
          new_value: entry.newValue,
          user_id: currentUser.id,
        })),
      );
    },
    [currentUser.id],
  );

  const addMovie = useCallback(
    (draft: MovieDraft, sheetOwnerId = currentUser.id) => {
      if (!supabase) return null;
      // Только в свой лист: чужой лист не пополняется, даже если он открыт
      // на редактирование главному владельцу.
      void sheetOwnerId;
      const ownerId = currentUser.id;
      const id = newId("m");
      // Тайтл сразу появляется в интерфейсе: так добавление работает и без
      // сети, а при онлайне просто подтверждается сервером.
      setState((prev) => ({
        ...prev,
        movies: [
          draftToMovie(draft, id, ownerId, currentUser.id),
          ...prev.movies,
        ],
      }));

      const op: PendingOp = {
        id: newId("op"),
        kind: "add",
        movieId: id,
        ownerId,
        draft,
        at: new Date().toISOString(),
      };

      if (!isBrowserOnline()) {
        pushPending(op);
        return id;
      }

      void (async () => {
        const row = movieDraftToRow(draft, ownerId, currentUser.id);
        const result = await insertMovieRow(id, row);
        if (result.message) {
          // Сеть может «пропасть» без события offline — тогда не выбрасываем
          // тайтл, а ставим его в очередь на отправку.
          if (!isBrowserOnline() || isNetworkFailure(result.message)) {
            pushPending(op);
            return;
          }
          setState((prev) => ({
            ...prev,
            movies: prev.movies.filter((item) => item.id !== id),
          }));
          setDataError(result.message);
          return;
        }
        if (result.missingColumns) setCreditsWarning(true);
        await addHistory([
          {
            movieId: id,
            field: "created",
            oldValue: null,
            newValue: draft.title,
          },
        ]);
        scheduleRefresh();
      })();
      return id;
    },
    [addHistory, currentUser.id, pushPending, scheduleRefresh],
  );

  const updateMovie = useCallback(
    (id: string, patch: Partial<Movie>, options?: { history?: boolean }) => {
      if (!supabase) return;
      const movie = state.movies.find((item) => item.id === id);
      if (!movie) return;

      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        movies: prev.movies.map((item) =>
          item.id === id
            ? { ...item, ...patch, updatedAt: now, updatedBy: currentUser.id }
            : item,
        ),
      }));

      const history: PendingHistoryEntry[] = [];
      if (options?.history !== false) {
        const ignored = new Set([
          "id",
          "createdAt",
          "createdBy",
          "updatedAt",
          "updatedBy",
        ]);
        for (const [field, nextValue] of Object.entries(patch)) {
          if (ignored.has(field)) continue;
          const oldValue = (movie as unknown as Record<string, unknown>)[field];
          if (JSON.stringify(oldValue) === JSON.stringify(nextValue)) continue;
          history.push({ field, oldValue, newValue: nextValue });
        }
      }

      const op: PendingOp = {
        id: newId("op"),
        kind: "update",
        movieId: id,
        ownerId: movie.createdBy,
        patch,
        history,
        at: now,
      };

      if (!isBrowserOnline()) {
        pushPending(op);
        return;
      }

      void (async () => {
        const row = moviePatchToRow(patch, currentUser.id);
        const result = await updateMovieRow(id, row);
        if (result.message) {
          if (!isBrowserOnline() || isNetworkFailure(result.message)) {
            pushPending(op);
            return;
          }
          setDataError(result.message);
          return;
        }
        if (result.missingColumns) setCreditsWarning(true);
        await addHistory(history.map((entry) => ({ movieId: id, ...entry })));
        scheduleRefresh();
      })();
    },
    [addHistory, currentUser.id, pushPending, scheduleRefresh, state.movies],
  );

  const deleteMovie = useCallback(
    (id: string) => {
      if (!supabase) return;
      const movie = state.movies.find((item) => item.id === id);
      if (!movie) return;

      setState((prev) => ({
        ...prev,
        movies: prev.movies.filter((item) => item.id !== id),
        history: prev.history.filter((entry) => entry.movieId !== id),
      }));

      const op: PendingOp = {
        id: newId("op"),
        kind: "delete",
        movieId: id,
        ownerId: movie.createdBy,
        at: new Date().toISOString(),
      };

      if (!isBrowserOnline()) {
        pushPending(op);
        return;
      }

      void (async () => {
        const { error } = await supabase.from("movies").delete().eq("id", id);
        if (error) {
          if (!isBrowserOnline() || isNetworkFailure(error.message)) {
            pushPending(op);
            return;
          }
          setDataError(error.message);
          return;
        }
        scheduleRefresh();
      })();
    },
    [pushPending, scheduleRefresh, state.movies],
  );

  // Создание тега в облаке. Тег попадает в общий реестр: его увидят все
  // участники после обновления данных и смогут поставить своим тайтлам.
  const createTag = useCallback(
    async (
      rawName: string,
      source: "tmdb" | "user" = "user",
      tmdbId?: number | null,
    ): Promise<TagDef | null> => {
      if (!supabase) return null;
      const name = normalizeTagName(rawName);
      if (!name) return null;
      const existing = (state.tags ?? []).find(
        (tag) => tagKey(tag.name) === tagKey(name),
      );
      if (existing) return existing;

      const payload = {
        name,
        source,
        tmdb_id: tmdbId ?? null,
        created_by: source === "user" ? currentUser.id : null,
      };
      const inserted = await supabase
        .from("tags")
        .insert(payload)
        .select("*")
        .maybeSingle();
      if (!inserted.error && inserted.data) {
        const tag = mapTag(inserted.data as TagRow);
        setState((prev) => ({
          ...prev,
          tags: [...(prev.tags ?? []), tag],
        }));
        return tag;
      }
      if (inserted.error && !/duplicate|unique/i.test(inserted.error.message)) {
        setDataError(
          `Не удалось создать тег: ${inserted.error.message}. Проверьте, что выполнена supabase/migration-v9.sql.`,
        );
        return null;
      }

      // Тег уже есть (например, встроенный) — возвращаем его, а не дубликат.
      const found = await supabase.from("tags").select("*").limit(2000);
      if (found.error) {
        setDataError(found.error.message);
        return null;
      }
      const match = ((found.data ?? []) as TagRow[]).find(
        (row) => tagKey(row.name) === tagKey(name),
      );
      if (!match) return null;
      const tag = mapTag(match);
      setState((prev) =>
        (prev.tags ?? []).some((item) => tagKey(item.name) === tagKey(name))
          ? prev
          : { ...prev, tags: [...(prev.tags ?? []), tag] },
      );
      return tag;
    },
    [currentUser.id, state.tags],
  );

  const addCustomType = useCallback(
    (label: string, episodic: boolean) => {
      if (!supabase) return null;
      const clean = label.trim();
      if (!clean) return null;
      // Одинаковые названия бывают у разных людей — «своё» ищем только среди
      // собственных типов.
      const existing = state.customTypes.find(
        (type) =>
          type.createdBy === currentUser.id &&
          type.label.toLowerCase() === clean.toLowerCase(),
      );
      if (existing) return existing.id;
      const id = `custom:${newId("type")}`;
      void (async () => {
        const { error } = await supabase.from("custom_types").insert({
          id,
          label: clean,
          episodic,
          created_by: currentUser.id,
        });
        if (error) {
          setDataError(error.message);
          return;
        }
        await refresh();
      })();
      return id;
    },
    [currentUser.id, refresh, state.customTypes],
  );

  const deleteCustomType = useCallback(
    (id: string) => {
      if (!supabase) return false;
      if (!id.startsWith("custom:")) return false;
      // Удалять можно только свои типы: чужие используются на чужих листах.
      const type = state.customTypes.find((item) => item.id === id);
      if (!type || type.createdBy !== currentUser.id) return false;
      void (async () => {
        const { error } = await supabase
          .from("custom_types")
          .delete()
          .eq("id", id)
          .eq("created_by", currentUser.id);
        if (error) {
          setDataError(error.message);
          return;
        }
        await refresh();
      })();
      return true;
    },
    [currentUser.id, refresh, state.customTypes],
  );

  // Сохраняет весь набор статусов пользователя. Набор небольшой, поэтому
  // проще заменить его целиком: так одинаково работают переименование
  // встроенного статуса, удаление и смена порядка.
  const persistStatuses = useCallback(
    async (next: StatusDef[]) => {
      if (!supabase) return;
      const del = await supabase
        .from("status_defs")
        .delete()
        .eq("owner_id", currentUser.id);
      if (del.error) {
        setDataError(del.error.message);
        return;
      }
      const rows = next.map((status, order) => ({
        id: status.id,
        owner_id: currentUser.id,
        label: status.label,
        color: status.color,
        sort_order: order,
        built_in: Boolean(status.builtIn),
      }));
      if (rows.length === 0) return;
      const ins = await supabase.from("status_defs").insert(rows);
      if (ins.error) setDataError(ins.error.message);
    },
    [currentUser.id],
  );

  const replaceLocalStatuses = useCallback(
    (next: StatusDef[]) => {
      setState((prev) => ({
        ...prev,
        statuses: [
          ...(prev.statuses ?? []).filter(
            (status) => status.ownerId !== currentUser.id,
          ),
          ...next,
        ],
      }));
    },
    [currentUser.id],
  );

  const addStatus = useCallback(
    (label: string, color: string) => {
      if (!supabase) return null;
      const clean = label.trim().slice(0, 40);
      if (!clean) return null;
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const status: StatusDef = {
        id: `status:${newId("s")}`,
        ownerId: currentUser.id,
        label: clean,
        color:
          color ||
          STATUS_COLOR_CHOICES[effective.length % STATUS_COLOR_CHOICES.length],
        order: effective.length,
        builtIn: false,
      };
      const next = [...effective, status];
      replaceLocalStatuses(next);
      void persistStatuses(next);
      return status;
    },
    [currentUser.id, persistStatuses, replaceLocalStatuses, state.statuses],
  );

  const updateStatus = useCallback(
    (id: string, patch: { label?: string; color?: string }) => {
      if (!supabase) return false;
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const target = effective.find((status) => status.id === id);
      if (!target || target.ownerId !== currentUser.id) return false;
      const label =
        patch.label === undefined ? target.label : patch.label.trim().slice(0, 40);
      if (!label) return false;
      const next = effective.map((status) =>
        status.id === id
          ? { ...status, label, color: patch.color ?? status.color }
          : status,
      );
      replaceLocalStatuses(next);
      void persistStatuses(next);
      return true;
    },
    [currentUser.id, persistStatuses, replaceLocalStatuses, state.statuses],
  );

  const deleteStatus = useCallback(
    (id: string) => {
      if (!supabase) return false;
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const target = effective.find((status) => status.id === id);
      if (!target || target.ownerId !== currentUser.id) return false;
      if (effective.length <= 1) return false;
      const next = effective
        .filter((status) => status.id !== id)
        .map((status, order) => ({ ...status, order }));
      const fallback = next[0].id;
      replaceLocalStatuses(next);
      setState((prev) => ({
        ...prev,
        movies: prev.movies.map((movie) =>
          movie.createdBy === currentUser.id && movie.status === id
            ? { ...movie, status: fallback }
            : movie,
        ),
      }));
      void (async () => {
        const now = new Date().toISOString();
        const result = await supabase
          .from("movies")
          .update({
            status: fallback,
            updated_at: now,
            updated_by: currentUser.id,
          })
          .eq("owner_id", currentUser.id)
          .eq("status", id);
        if (result.error) setDataError(result.error.message);
        await persistStatuses(next);
      })();
      return true;
    },
    [
      currentUser.id,
      persistStatuses,
      replaceLocalStatuses,
      state.statuses,
    ],
  );

  const moveStatus = useCallback(
    (id: string, direction: "up" | "down") => {
      if (!supabase) return false;
      const effective = statusesForOwner(state.statuses, currentUser.id);
      const index = effective.findIndex((status) => status.id === id);
      if (index < 0) return false;
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= effective.length) return false;
      const next = [...effective];
      [next[index], next[target]] = [next[target], next[index]];
      const reordered = next.map((status, order) => ({ ...status, order }));
      replaceLocalStatuses(reordered);
      void persistStatuses(reordered);
      return true;
    },
    [currentUser.id, persistStatuses, replaceLocalStatuses, state.statuses],
  );

  // Совет другу: получателю уходит снимок тайтла, а не ссылка на чужой лист.
  const sendRecommendation = useCallback(
    (movie: Movie, toUserIds: string[], comment: string) => {
      if (!supabase) return 0;
      // Советуем только свои тайтлы: чужой лист — не повод говорить от его имени.
      if (movie.createdBy !== currentUser.id || movie.listOnly) return 0;
      const recipients = [...new Set(toUserIds)].filter(
        (userId) => userId !== currentUser.id,
      );
      if (recipients.length === 0) return 0;
      // Если тайтл у человека уже есть — совет ему не нужен, иначе получатель
      // увидит уведомление о том, что у него и так есть.
      const hasTitle = (userId: string) =>
        state.movies.some(
          (item) =>
            item.createdBy === userId &&
            !item.listOnly &&
            sameMovieTitle(item, movie),
        );
      const targets = recipients.filter((userId) => !hasTitle(userId));
      if (targets.length === 0) return 0;
      const now = new Date().toISOString();
      const clean = comment.trim().slice(0, 2000);
      const existing = state.recommendations ?? [];
      const fresh: Recommendation[] = [];
      for (const toUserId of targets) {
        const duplicate = existing.some(
          (item) =>
            item.status === "new" &&
            item.fromUserId === currentUser.id &&
            item.toUserId === toUserId &&
            item.movieId === movie.id,
        );
        if (duplicate) continue;
        fresh.push({
          id: newId("rec"),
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
      if (fresh.length === 0) return 0;
      setState((prev) => ({
        ...prev,
        recommendations: [...(prev.recommendations ?? []), ...fresh],
      }));
      void supabase
        .from("recommendations")
        .insert(
          fresh.map((item) => ({
            id: item.id,
            from_user_id: item.fromUserId,
            to_user_id: item.toUserId,
            movie_id: item.movieId,
            title: item.title,
            original_title: item.originalTitle,
            type: item.type,
            year: item.year,
            genres: item.genres,
            country: item.country,
            overview: item.overview,
            poster_url: item.posterUrl,
            duration_min: item.durationMin,
            tmdb_id: item.tmdbId,
            tmdb_kind: item.tmdbKind,
            comment: item.comment,
            status: item.status,
          })),
        )
        .then(({ error }) => {
          if (error) setDataError(error.message);
        });
      return fresh.length;
    },
    [currentUser.id, state.recommendations, state.movies],
  );

  const respondRecommendation = useCallback(
    (id: string, status: Exclude<RecommendationStatus, "new">) => {
      if (!supabase) return;
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        recommendations: (prev.recommendations ?? []).map((item) =>
          item.id === id && item.toUserId === currentUser.id
            ? { ...item, status, respondedAt: now }
            : item,
        ),
      }));
      void supabase
        .from("recommendations")
        .update({ status, responded_at: now })
        .eq("id", id)
        .eq("to_user_id", currentUser.id)
        .then(({ error }) => {
          if (error) setDataError(error.message);
        });
    },
    [currentUser.id],
  );

  const deleteRecommendation = useCallback(
    (id: string) => {
      if (!supabase) return;
      setState((prev) => ({
        ...prev,
        recommendations: (prev.recommendations ?? []).filter(
          (item) => item.id !== id,
        ),
      }));
      void supabase
        .from("recommendations")
        .delete()
        .eq("id", id)
        .then(({ error }) => {
          if (error) setDataError(error.message);
        });
    },
    [],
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
      if (!supabase) return null;
      const id = newId("list");
      const shared = Boolean(input.shared);
      const editors = (input.editors ?? []).filter(
        (userId) => userId !== currentUser.id,
      );
      void (async () => {
        const row: Record<string, unknown> = {
          id,
          owner_id: currentUser.id,
          title: input.title,
          description: input.description,
          color: input.color ?? "#e8b45a",
          emoji: input.emoji ?? "",
          kind: shared ? "shared" : "personal",
        };
        let { error } = await supabase.from("lists").insert(row);
        // Пока migration-v3.sql не применена, колонки kind нет. Список всё
        // равно создаём — он будет личным, пока база не обновится.
        if (error && isMissingColumnError(error)) {
          delete row.kind;
          ({ error } = await supabase.from("lists").insert(row));
        }
        if (error) {
          setDataError(error.message);
          return;
        }
        if (shared && editors.length > 0) {
          const withFlag = editors.map((userId) => ({
            list_id: id,
            user_id: userId,
            can_edit: true,
          }));
          let members = await supabase
            .from("list_members")
            .upsert(withFlag, { onConflict: "list_id,user_id" });
          if (members.error && isMissingColumnError(members.error)) {
            members = await supabase.from("list_members").upsert(
              editors.map((userId) => ({ list_id: id, user_id: userId })),
              { onConflict: "list_id,user_id" },
            );
          }
          if (members.error) setDataError(members.error.message);
        }
        await refresh();
      })();
      return id;
    },
    [currentUser.id, refresh],
  );

  const updateList = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          ListDef,
          "title" | "description" | "color" | "emoji" | "shared" | "editors"
        >
      >,
    ) => {
      if (!supabase) return;
      const list = state.lists.find((item) => item.id === id);
      if (!list) return;
      void (async () => {
        const row: Record<string, unknown> = {};
        if (patch.title !== undefined) row.title = patch.title;
        if (patch.description !== undefined) row.description = patch.description;
        if (patch.color !== undefined) row.color = patch.color;
        if (patch.emoji !== undefined) row.emoji = patch.emoji;
        if (patch.shared !== undefined) {
          row.kind = patch.shared ? "shared" : "personal";
        }
        if (Object.keys(row).length > 0) {
          let { error } = await supabase
            .from("lists")
            .update(row)
            .eq("id", id);
          if (error && patch.shared !== undefined && isMissingColumnError(error)) {
            delete row.kind;
            ({ error } = await supabase.from("lists").update(row).eq("id", id));
            if (!error) setCreditsWarning(true);
          }
          if (error) {
            setDataError(error.message);
            return;
          }
        }

        if (patch.editors !== undefined) {
          const editors = patch.editors.filter(
            (userId) => userId !== list.ownerId,
          );
          if (editors.length > 0) {
            const rows = editors.map((userId) => ({
              list_id: id,
              user_id: userId,
              can_edit: true,
            }));
            let result = await supabase
              .from("list_members")
              .upsert(rows, { onConflict: "list_id,user_id" });
            if (result.error && isMissingColumnError(result.error)) {
              result = await supabase.from("list_members").upsert(
                editors.map((userId) => ({ list_id: id, user_id: userId })),
                { onConflict: "list_id,user_id" },
              );
            }
            if (result.error) {
              setDataError(result.error.message);
              return;
            }
          }
          const removed = list.sharedWith.filter(
            (userId) => !editors.includes(userId) && userId !== list.ownerId,
          );
          if (removed.length > 0) {
            // Оставляем человеку просмотр, но снимаем право наполнять список.
            const result = await supabase
              .from("list_members")
              .update({ can_edit: false })
              .eq("list_id", id)
              .in("user_id", removed);
            if (result.error && !isMissingColumnError(result.error)) {
              setDataError(result.error.message);
              return;
            }
          }
        }
        await refresh();
      })();
    },
    [refresh, state.lists],
  );

  // Разрешить или запретить участнику совместного списка добавлять свои тайтлы.
  const setListEditor = useCallback(
    (listId: string, userId: string, canEdit: boolean) => {
      if (!supabase) return;
      const list = state.lists.find((item) => item.id === listId);
      if (!list || userId === list.ownerId) return;
      void (async () => {
        let result = await supabase
          .from("list_members")
          .upsert(
            { list_id: listId, user_id: userId, can_edit: canEdit },
            { onConflict: "list_id,user_id" },
          );
        if (result.error && isMissingColumnError(result.error)) {
          result = await supabase
            .from("list_members")
            .upsert(
              { list_id: listId, user_id: userId },
              { onConflict: "list_id,user_id" },
            );
          if (!result.error) setCreditsWarning(true);
        }
        if (result.error) {
          setDataError(result.error.message);
          return;
        }
        await refresh();
      })();
    },
    [refresh, state.lists],
  );

  const blacklistTmdb = useCallback(
    (input: { tmdbId: number; kind: "movie" | "tv"; title: string }) => {
      if (!supabase) return;
      const entry = {
        owner_id: currentUser.id,
        tmdb_id: input.tmdbId,
        kind: input.kind,
        title: input.title,
      };
      setState((prev) => {
        if (
          (prev.blacklist ?? []).some(
            (item) =>
              item.ownerId === currentUser.id &&
              item.tmdbId === input.tmdbId &&
              item.kind === input.kind,
          )
        ) {
          return prev;
        }
        return {
          ...prev,
          blacklist: [
            ...(prev.blacklist ?? []),
            {
              id: newId("bl"),
              ownerId: currentUser.id,
              tmdbId: input.tmdbId,
              kind: input.kind,
              title: input.title,
              createdAt: new Date().toISOString(),
            },
          ],
        };
      });
      void supabase
        .from("tmdb_blacklist")
        .upsert(entry, { onConflict: "owner_id,tmdb_id,kind" })
        .then(({ error }) => {
          if (error) setDataError(error.message);
        });
    },
    [currentUser.id],
  );

  const unblacklistTmdb = useCallback(
    (tmdbId: number, kind: "movie" | "tv") => {
      if (!supabase) return;
      setState((prev) => ({
        ...prev,
        blacklist: (prev.blacklist ?? []).filter(
          (item) =>
            !(
              item.ownerId === currentUser.id &&
              item.tmdbId === tmdbId &&
              item.kind === kind
            ),
        ),
      }));
      void supabase
        .from("tmdb_blacklist")
        .delete()
        .eq("owner_id", currentUser.id)
        .eq("tmdb_id", tmdbId)
        .eq("kind", kind)
        .then(({ error }) => {
          if (error) setDataError(error.message);
        });
    },
    [currentUser.id],
  );

  const shareList = useCallback(async (listId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase.rpc("ensure_list_share_token", {
      p_list_id: listId,
    });
    if (error) {
      setDataError(error.message);
      return null;
    }
    // Ссылка делает список совместным: приглашённый сможет добавлять тайтлы.
    await refresh();
    return typeof data === "string" ? data : null;
  }, [refresh]);

  // Вернуть список в личный: убрать ссылку-приглашение и участников.
  // Нужно, если список случайно стал совместным.
  const makeListPrivate = useCallback(
    async (listId: string) => {
      if (!supabase) return;
      let { error } = await supabase
        .from("lists")
        .update({ kind: "personal", share_token: null })
        .eq("id", listId);
      if (error && isMissingColumnError(error)) {
        ({ error } = await supabase
          .from("lists")
          .update({ kind: "personal" })
          .eq("id", listId));
      }
      if (error) {
        setDataError(dbErrorMessage(error.message));
        return;
      }
      // Личный список не должен оставаться у приглашённых.
      const members = await supabase
        .from("list_members")
        .delete()
        .eq("list_id", listId);
      if (members.error && !isMissingColumnError(members.error)) {
        setDataError(dbErrorMessage(members.error.message));
      }
      await refresh();
    },
    [refresh],
  );

  const joinListByToken = useCallback(
    async (token: string) => {
      if (!supabase) {
        return { listId: null, error: "Supabase не настроен" };
      }
      const { data, error } = await supabase.rpc("join_list_by_token", {
        p_token: token.trim(),
      });
      if (error) return { listId: null, error: error.message };
      if (!data) {
        return {
          listId: null,
          error: "Ссылка не найдена или уже не действует",
        };
      }
      if (data === "pending") {
        // Заявка отправлена. Доступ выдаст главный владелец полки в окне
        // «Люди и роли», после чего «Проверить доступ» откроет список.
        await refresh();
        return {
          listId: null,
          error: null,
          pending: true,
        };
      }
      await refresh();
      // Ссылка могла выдать роль editor — перечитываем профиль, иначе
      // приложение останется на экране «Нужен доступ».
      if (session) {
        const { data: nextProfile } = await supabase
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .eq("id", session.user.id)
          .maybeSingle();
        if (nextProfile) {
          setProfile(nextProfile as ProfileRow);
          // После выдачи роли перечитываем участников, чтобы свой лист сразу
          // появился в боковой панели.
          await refresh();
        }
      }
      return { listId: String(data), error: null };
    },
    [refresh, session],
  );

  const deleteList = useCallback(
    (id: string) => {
      if (!supabase) return;
      void (async () => {
        const { error } = await supabase.from("lists").delete().eq("id", id);
        if (error) {
          setDataError(error.message);
          return;
        }
        await refresh();
      })();
    },
    [refresh],
  );

  const toggleMovieInList = useCallback(
    (movieId: string, listId: string) => {
      const movie = state.movies.find((item) => item.id === movieId);
      const list = state.lists.find((item) => item.id === listId);
      if (!movie || !list) return;
      // В личный список добавляет только владелец. В совместный — ещё и его
      // редакторы, но лишь свои тайтлы.
      const canEdit =
        list.ownerId === currentUser.id ||
        list.editors.includes(currentUser.id);
      if (!canEdit) return;
      if (movie.createdBy !== currentUser.id) return;
      const hasList = movie.listIds.includes(listId);
      const nextListIds = hasList
        ? movie.listIds.filter((id) => id !== listId)
        : [...movie.listIds, listId];
      // Участник чужого совместного списка хранит добавленный тайтл только в
      // списке. У владельца списка тайтл остаётся и в личном листе.
      const listOnly = nextListIds.some((id) => {
        const item = state.lists.find((candidate) => candidate.id === id);
        return Boolean(
          item && item.shared && item.ownerId !== currentUser.id,
        );
      });
      updateMovie(movieId, { listIds: nextListIds, listOnly });
    },
    [state.movies, state.lists, currentUser.id, updateMovie],
  );

  const bulkUpdateMovies = useCallback(
    (ids: string[], patch: Partial<Movie>) => {
      const wanted = new Set(ids);
      const targets = state.movies.filter((movie) => wanted.has(movie.id));
      const watched =
        patch.status === "watched" ||
        patch.status === "watched_continue" ||
        patch.status === "rewatch";
      for (const movie of targets) {
        // Массовое «Просмотрено» тоже доводит сериалы до последней серии.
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
    [state.movies, updateMovie],
  );

  const bulkDeleteMovies = useCallback(
    (ids: string[]) => {
      const wanted = new Set(ids);
      const targets = state.movies.filter((movie) => wanted.has(movie.id));
      for (const movie of targets) deleteMovie(movie.id);
      return targets.length;
    },
    [state.movies, deleteMovie],
  );

  const bulkAddToList = useCallback(
    (ids: string[], listId: string) => {
      const list = state.lists.find((item) => item.id === listId);
      if (!list) return 0;
      // В совместный список редактор добавляет только свои тайтлы. Владелец
      // полки может добавлять любые — как и при обычном редактировании.
      const canEditList =
        list.ownerId === currentUser.id ||
        list.editors.includes(currentUser.id);
      if (!canEditList) return 0;
      const wanted = new Set(ids);
      const targets = state.movies.filter(
        (movie) =>
          wanted.has(movie.id) &&
          !movie.listIds.includes(listId) &&
          (movie.createdBy === currentUser.id || currentUser.role === "owner"),
      );
      const listOnly =
        list.shared && list.ownerId !== currentUser.id;
      for (const movie of targets) {
        updateMovie(movie.id, {
          listIds: [...movie.listIds, listId],
          listOnly: listOnly || Boolean(movie.listOnly),
        });
      }
      return targets.length;
    },
    [currentUser.id, currentUser.role, state.lists, state.movies, updateMovie],
  );

  // Повторяем накопленные офлайн-операции по порядку. Пока сеть недоступна,
  // очередь остаётся в localStorage и не теряется.
  const syncPending = useCallback(async () => {
    if (!supabase || !profileId) return;
    if (syncingRef.current) return;
    if (!isBrowserOnline()) return;
    const ops = pendingRef.current;
    if (ops.length === 0) return;

    syncingRef.current = true;
    setSyncing(true);
    const remaining: PendingOp[] = [];
    let missingColumns = false;

    for (const op of ops) {
      if (!isBrowserOnline()) {
        remaining.push(op);
        continue;
      }
      let ok = true;
      if (op.kind === "add" && op.draft) {
        const row = movieDraftToRow(op.draft, op.ownerId, currentUser.id);
        const result = await insertMovieRow(op.movieId, row);
        ok = !result.message;
        if (result.missingColumns) missingColumns = true;
        if (ok) {
          await addHistory([
            {
              movieId: op.movieId,
              field: "created",
              oldValue: null,
              newValue: op.draft.title,
            },
          ]);
        }
      } else if (op.kind === "update" && op.patch) {
        const row = moviePatchToRow(op.patch, currentUser.id);
        const result = await updateMovieRow(op.movieId, row);
        ok = !result.message;
        if (result.missingColumns) missingColumns = true;
        if (ok && op.history?.length) {
          await addHistory(
            op.history.map((entry) => ({ movieId: op.movieId, ...entry })),
          );
        }
      } else if (op.kind === "delete") {
        const { error } = await supabase
          .from("movies")
          .delete()
          .eq("id", op.movieId);
        ok = !error;
      }
      if (!ok) remaining.push(op);
    }

    applyPending(remaining);
    syncingRef.current = false;
    setSyncing(false);
    if (missingColumns) setCreditsWarning(true);
    await refresh();
  }, [addHistory, applyPending, currentUser.id, profileId, refresh]);

  // Убрать операцию из очереди (например, ошибочно добавленный тайтл).
  const discardPending = useCallback(
    (id: string) => {
      const op = pendingRef.current.find((item) => item.id === id);
      applyPending(pendingRef.current.filter((item) => item.id !== id));
      if (op?.kind === "add") {
        setState((prev) => ({
          ...prev,
          movies: prev.movies.filter((item) => item.id !== op.movieId),
        }));
      }
    },
    [applyPending],
  );

  // Сопоставление с TMDb: заменяем черновик в очереди и в локальном списке.
  const updatePendingDraft = useCallback(
    (id: string, draft: MovieDraft) => {
      const op = pendingRef.current.find((item) => item.id === id);
      if (!op || op.kind !== "add") return;
      applyPending(
        pendingRef.current.map((item) =>
          item.id === id ? { ...item, draft } : item,
        ),
      );
      setState((prev) => ({
        ...prev,
        movies: prev.movies.map((item) =>
          item.id === op.movieId
            ? {
                ...draftToMovie(draft, item.id, item.createdBy, currentUser.id),
                createdAt: item.createdAt,
              }
            : item,
        ),
      }));
    },
    [applyPending, currentUser.id],
  );

  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    const backOnline = !wasOnlineRef.current && isOnline;
    wasOnlineRef.current = isOnline;
    if (!isOnline || !profileId) return;
    // Очередь не отправляем молча: после офлайна человек должен увидеть список
    // изменений, при желании сверить тайтлы с TMDb и отправить их сам.
    if (backOnline) void refresh();
  }, [isOnline, profileId, refresh]);

  const toggleListMember = useCallback(
    (listId: string, userId: string) => {
      if (!supabase) return;
      const list = state.lists.find((item) => item.id === listId);
      if (!list || userId === list.ownerId) return;
      const shared = list.sharedWith.includes(userId);
      void (async () => {
        const result = shared
          ? await supabase
              .from("list_members")
              .delete()
              .eq("list_id", listId)
              .eq("user_id", userId)
          : await supabase
              .from("list_members")
              .insert({ list_id: listId, user_id: userId });
        if (result.error) {
          setDataError(result.error.message);
          return;
        }
        await refresh();
      })();
    },
    [refresh, state.lists],
  );

  const setGrant = useCallback(
    (sheetOwnerId: string, viewerId: string, patch: Partial<SheetGrant>) => {
      if (!supabase) return;
      // Доступ к листу настраивает главный владелец полки или сам владелец
      // листа. Та же проверка продублирована в RLS.
      if (sheetOwnerId !== currentUser.id && currentUser.role !== "owner") {
        return;
      }
      if (sheetOwnerId === viewerId || viewerId === currentUser.id) return;
      const current =
        state.access[sheetOwnerId]?.[viewerId] ?? {
          index: false,
          view: false,
          hidden: false,
        };
      const next: SheetGrant = {
        index: patch.index ?? current.index,
        view: patch.view ?? current.view,
        hidden: patch.hidden ?? current.hidden ?? false,
      };
      if (next.view) next.index = true;
      if (!next.index) next.view = false;
      if (next.hidden) {
        next.index = false;
        next.view = false;
      }
      void (async () => {
        const payload = {
          sheet_owner_id: sheetOwnerId,
          viewer_id: viewerId,
          can_index: next.index,
          can_view: next.view,
          hidden: next.hidden,
          updated_at: new Date().toISOString(),
        };
        const base = {
          sheet_owner_id: sheetOwnerId,
          viewer_id: viewerId,
          can_index: next.index,
          can_view: next.view,
          updated_at: payload.updated_at,
        };
        let result;
        if (!next.index && !next.view && !next.hidden) {
          result = await supabase
            .from("sheet_grants")
            .delete()
            .eq("sheet_owner_id", sheetOwnerId)
            .eq("viewer_id", viewerId);
        } else {
          result = await supabase
            .from("sheet_grants")
            .upsert(payload, { onConflict: "sheet_owner_id,viewer_id" });
          // Колонка hidden появилась в migration-v2.sql. Пока её нет в базе,
          // сохраняем остальные права и подсказываем выполнить миграцию.
          if (
            result.error &&
            /hidden|schema cache|column/i.test(result.error.message)
          ) {
            result = await supabase
              .from("sheet_grants")
              .upsert(base, { onConflict: "sheet_owner_id,viewer_id" });
            if (!result.error) setCreditsWarning(true);
          }
        }
        if (result.error) {
          setDataError(result.error.message);
          return;
        }
        await refresh();
      })();
    },
    [refresh, state.access, currentUser.role, currentUser.id],
  );

  const revertHistory = useCallback(
    (entryId: string) => {
      const entry = state.history.find((item) => item.id === entryId);
      if (!entry || entry.field === "created" || entry.oldValue === null) {
        return;
      }
      updateMovie(entry.movieId, {
        [entry.field]: entry.oldValue,
      } as Partial<Movie>);
    },
    [state.history, updateMovie],
  );

  // Очистка истории за диапазон дат. RLS разрешает удаление только владельцу
  // полки (policy history_delete из migration-v10.sql).
  const deleteHistoryRange = useCallback(
    async (from: string, to: string) => {
      if (!supabase) return 0;
      if (currentUser.role !== "owner") {
        setDataError("Очищать историю может только владелец полки");
        return 0;
      }
      const start = new Date(`${from}T00:00:00`);
      const end = new Date(`${to}T23:59:59.999`);
      if (
        !from ||
        !to ||
        from > to ||
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime())
      ) {
        return 0;
      }
      const startIso = start.toISOString();
      const endIso = end.toISOString();
      const { data, error } = await supabase
        .from("history")
        .delete()
        .gte("at", startIso)
        .lte("at", endIso)
        .select("id");
      if (error) {
        setDataError(
          `Не удалось очистить историю: ${error.message}. Если таблица ещё без политики, выполните supabase/migration-v10.sql.`,
        );
        return 0;
      }
      const removed = (data ?? []).length;
      setState((prev) => ({
        ...prev,
        history: prev.history.filter((entry) => {
          const time = new Date(entry.at).getTime();
          return Number.isNaN(time) || time < start.getTime() || time > end.getTime();
        }),
      }));
      scheduleRefresh();
      return removed;
    },
    [currentUser.role, scheduleRefresh],
  );

  // Заметки в облаке: одна запись на пользователя. Ошибку не скрываем:
  // NotesView покажет, что синхронизация недоступна, и не станет затирать
  // серверную заметку локальным черновиком. Пустая запись — это null.
  const loadNote = useCallback(async (userId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from("notes")
      .select("html")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const html = (data as { html?: unknown } | null)?.html;
    return typeof html === "string" ? html : null;
  }, []);

  const saveNote = useCallback(async (userId: string, html: string) => {
    if (!supabase) return false;
    if (userId !== currentUser.id) return false;
    const { error } = await supabase.from("notes").upsert(
      {
        user_id: userId,
        html,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    return !error;
  }, [currentUser.id]);

  const importState = useCallback(
    async (next: unknown) => {
      if (!supabase) return false;
      if (!next || typeof next !== "object") return false;
      const candidate = next as Partial<DemoState>;
      if (!Array.isArray(candidate.movies) || !Array.isArray(candidate.lists)) {
        return false;
      }

      const ownMovies = candidate.movies.filter(
        (movie) => movie.createdBy === currentUser.id,
      );
      const ownLists = candidate.lists.filter(
        (list) => list.ownerId === currentUser.id,
      );

      if (ownMovies.length) {
        const rows = ownMovies.map((movie) => ({
          id: movie.id,
          ...movieDraftToRow(movie, currentUser.id, currentUser.id),
          created_at: movie.createdAt,
        }));
        const result = await upsertMovieRows(rows);
        if (result.message) {
          setDataError(result.message);
          return false;
        }
        if (result.missingColumns) setCreditsWarning(true);
      }

      if (ownLists.length) {
        const { error } = await supabase.from("lists").upsert(
          ownLists.map((list) => ({
            id: list.id,
            owner_id: currentUser.id,
            title: list.title,
            description: list.description,
            color: list.color,
            emoji: list.emoji,
            created_at: list.createdAt,
          })),
          { onConflict: "id" },
        );
        if (error) {
          setDataError(error.message);
          return false;
        }
      }

      if (Array.isArray(candidate.customTypes)) {
        for (const type of candidate.customTypes) {
          if (!type?.id?.startsWith("custom:")) continue;
          await supabase.from("custom_types").upsert(
            {
              id: type.id,
              label: type.label,
              episodic: type.episodic,
              created_by: currentUser.id,
            },
            { onConflict: "id" },
          );
        }
      }

      const ownMovieIds = new Set(ownMovies.map((movie) => movie.id));
      const importedHistory = (candidate.history ?? []).filter((entry) =>
        ownMovieIds.has(entry.movieId),
      );
      if (importedHistory.length) {
        await supabase.from("history").upsert(
          importedHistory.map((entry) => ({
            id: entry.id,
            movie_id: entry.movieId,
            field: entry.field,
            old_value: entry.oldValue,
            new_value: entry.newValue,
            user_id: currentUser.id,
            at: entry.at,
          })),
          { onConflict: "id" },
        );
      }

      await refresh();
      return true;
    },
    [currentUser.id, refresh],
  );

  const resetDemo = useCallback(async () => {
    if (!supabase) return;
    await supabase.from("movies").delete().eq("owner_id", currentUser.id);
    await supabase.from("lists").delete().eq("owner_id", currentUser.id);
    await supabase
      .from("custom_types")
      .delete()
      .eq("created_by", currentUser.id);
    await refresh();
  }, [currentUser.id, refresh]);

  const createInvite = useCallback(
    async (role: "editor" | "reader", sheetOwnerId: string) => {
      if (!supabase) return null;
      // Приглашать новых людей может только главный владелец полки.
      if (currentUser.role !== "owner") return null;
      const code = newInviteCode();
      const { error } = await supabase.from("invites").insert({
        code,
        role,
        created_by: currentUser.id,
        sheet_owner_id: sheetOwnerId,
      });
      if (error) {
        setDataError(error.message);
        return null;
      }
      await refresh();
      return `${window.location.origin}/?invite=${code}`;
    },
    [currentUser.id, currentUser.role, refresh],
  );

  const removeInvite = useCallback(
    async (id: string) => {
      if (!supabase) return;
      const { error } = await supabase.from("invites").delete().eq("id", id);
      if (error) {
        setDataError(error.message);
        return;
      }
      await refresh();
    },
    [refresh],
  );

  // Сменить роль может только главный владелец. Роль owner не выдаётся и не
  // снимается: у полки ровно один владелец.
  const setUserRole = useCallback(
    async (userId: string, role: Exclude<UserRole, "owner">) => {
      if (!supabase) return false;
      if (currentUser.id === userId) return false;
      const target =
        users.find((user) => user.id === userId) ??
        pendingUsers.find((user) => user.id === userId);
      if (target?.role === "owner") return false;
      const { error } = await supabase
        .from("profiles")
        .update({ role })
        .eq("id", userId);
      if (error) {
        setDataError(error.message);
        return false;
      }
      // Если человек уже просился в совместный список по ссылке, одобрение
      // роли одновременно открывает ему этот список.
      if (role !== "none") {
        const approved = await supabase.rpc("approve_list_join_requests", {
          p_user_id: userId,
          p_can_edit: role === "editor",
        });
        if (approved.error) {
          // Не валим смену роли: заявку можно одобрить и вручную.
          setDataError(
            `Роль сохранена, но заявки в списки не открылись: ${approved.error.message}`,
          );
        }
      }
      await refresh();
      return true;
    },
    [currentUser.id, pendingUsers, refresh, users],
  );

  const renameUser = useCallback(
    async (userId: string, name: string) => {
      if (!supabase) return false;
      // Переименовать может главный владелец или сам пользователь.
      if (currentUser.role !== "owner" && currentUser.id !== userId) return false;
      const clean = name.trim().slice(0, 40);
      if (!clean) return false;
      const { error } = await supabase
        .from("profiles")
        .update({ name: clean, initials: initialsFromName(clean) })
        .eq("id", userId);
      if (error) {
        setDataError(error.message);
        return false;
      }
      await refresh();
      return true;
    },
    [currentUser.id, currentUser.role, refresh],
  );

  const changeEmail = useCallback(
    async (userId: string, email: string) => {
      if (!supabase) return { error: "Supabase не настроен" };
      if (currentUser.role !== "owner" && currentUser.id !== userId) {
        return { error: "Менять чужую почту может только владелец полки" };
      }
      const clean = email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
        return { error: "Почта выглядит неправильно" };
      }
      const { error } = await supabase.rpc("change_user_email", {
        p_user_id: userId,
        p_email: clean,
      });
      if (error) return { error: error.message };
      // Профиль обновляет триггер sync_profile_email. Перечитываем его, чтобы
      // новая почта сразу появилась в меню и в окне «Люди и роли».
      if (session && userId === session.user.id) {
        const { data } = await supabase
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .eq("id", userId)
          .maybeSingle();
        if (data) setProfile(data as ProfileRow);
      }
      await refresh();
      return { error: null };
    },
    [currentUser.id, currentUser.role, refresh, session],
  );

  const changeUsername = useCallback(
    async (userId: string, username: string) => {
      if (!supabase) return { error: "Supabase не настроен" };
      if (currentUser.role !== "owner" && currentUser.id !== userId) {
        return { error: "Менять логин можно только у себя" };
      }
      const clean = username.trim().toLowerCase().replace(/^@/, "");
      if (!/^[a-z0-9_.-]{3,24}$/.test(clean)) {
        return {
          error:
            "Логин: 3–24 символа, только латинские буквы, цифры, точка, дефис или подчёркивание.",
        };
      }
      if (clean === (currentUser.username ?? "").toLowerCase()) {
        return { error: "Это уже ваш логин." };
      }
      // Проверяем занятость заранее. Если функция ещё не установлена,
      // пробуем сохранить — уникальный индекс всё равно не даст дубль.
      const available = await supabase.rpc("username_available", {
        p_username: clean,
      });
      if (!available.error && available.data === false) {
        return { error: "Этот логин уже занят — выберите другой." };
      }
      const { error } = await supabase
        .from("profiles")
        .update({ username: clean })
        .eq("id", userId);
      if (error) {
        if (/duplicate|unique/i.test(error.message)) {
          return { error: "Этот логин уже занят — выберите другой." };
        }
        return { error: error.message };
      }
      if (session && userId === session.user.id) {
        const { data } = await supabase
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .eq("id", userId)
          .maybeSingle();
        if (data) setProfile(data as ProfileRow);
      }
      await refresh();
      return { error: null };
    },
    [currentUser.id, currentUser.role, currentUser.username, refresh, session],
  );

  const deleteUser = useCallback(
    async (userId: string) => {
      if (!supabase) return false;
      if (currentUser.role !== "owner") return false;
      if (userId === currentUser.id) return false;
      const target =
        users.find((user) => user.id === userId) ??
        pendingUsers.find((user) => user.id === userId);
      if (target?.role === "owner") return false;
      // Удаляем аккаунт входа целиком, чтобы человек не смог вернуться на
      // полку без нового приглашения. Нужна функция public.delete_member.
      const { data, error } = await supabase.rpc("delete_member", {
        p_id: userId,
      });
      if (error) {
        // Показываем настоящую причину, а не общую фразу: чаще всего это
        // неприменённая миграция или попытка удалить владельца.
        setDataError(
          `Не удалось удалить пользователя: ${error.message}. Если функция устарела, выполните supabase/migration-v3.sql в SQL Editor.`,
        );
        return false;
      }
      if (!data) {
        setDataError(
          "Сервер не подтвердил удаление. Возможно, пользователь уже удалён — обновите страницу.",
        );
        return false;
      }
      await refresh();
      return true;
    },
    [currentUser.id, currentUser.role, pendingUsers, refresh, users],
  );

  // Раз в сутки (или вручную кнопкой) убираем аккаунты, которые
  // зарегистрировались, но так и не получили доступ (роль none).
  const cleanupPendingUsers = useCallback(async () => {
    if (!supabase) return 0;
    if (currentUser.role !== "owner") return 0;
    const { data, error } = await supabase.rpc("cleanup_pending_users");
    if (error) {
      setDataError(
        `Не удалось удалить непринятые аккаунты: ${error.message}. Выполните supabase/migration-v3.sql.`,
      );
      return 0;
    }
    await refresh();
    return typeof data === "number" ? data : 0;
  }, [currentUser.role, refresh]);

  return {
    state,
    hydrated,
    currentUser,
    users,
    pendingUsers,
    mode: "cloud" as const,
    session,
    profile,
    authReady,
    profileReady,
    profileError,
    dataError,
    invites,
    joinRequests,
    signIn,
    signUp,
    verifySignup,
    resendConfirmation,
    signOut,
    deleteMyAccount,
    dbUsage,
    requestPasswordReset,
    sendLoginLink,
    signInWithCode,
    loginCode,
    loginCodeBusy,
    ensureLoginCode,
    regenerateLoginCode,
    updatePassword,
    recoveryMode,
    redeemInvite,
    refresh,
    refreshProfile,
    switchUser: () => {},
    setUserRole,
    renameUser,
    changeEmail,
    changeUsername,
    deleteUser,
    cleanupPendingUsers,
    addMovie,
    updateMovie,
    deleteMovie,
    bulkUpdateMovies,
    bulkDeleteMovies,
    bulkAddToList,
    isOnline,
    pendingCount: pendingOps.length,
    pendingItems: pendingOps,
    discardPending,
    updatePendingDraft,
    syncing,
    syncPending,
    creditsWarning,
    dismissCreditsWarning: () => setCreditsWarning(false),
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
    makeListPrivate,
    joinListByToken,
    createInvite,
    removeInvite,
  };
}
