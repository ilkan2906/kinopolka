import type { Movie, MovieDraft, User } from "./types";
import { normalizeTitle } from "./utils";

export type RecommendationMode =
  | "hybrid"
  | "embeddings"
  | "content"
  | "collab"
  | "cold";

export interface Recommendation {
  movie: Movie;
  // 0..1: насколько тайтл подходит. В интерфейсе показываем относительно
  // лучшего результата, чтобы проценты не выглядели случайными.
  score: number;
  // Почему рекомендация появилась: похожий тайтл, общий режиссёр, тег,
  // совпадение вкусов с другим участником.
  reasons: string[];
  // Сколько людей держат этот тайтл в доступных листах.
  owners: number;
}

export interface RecommendationResult {
  items: Recommendation[];
  profileMovies: number;
  similarUsers: number;
  // Есть ли у других участников достаточно данных для коллаборативного
  // подхода. Если нет — интерфейс честно предлагает контентный режим.
  collabReady: boolean;
}

interface UserTaste {
  id: string;
  name: string;
  prefs: Map<string, number>;
  norm: number;
}

interface Candidate {
  movie: Movie;
  key: string;
  owners: number;
}

const STOP_WORDS = new Set([
  "этот",
  "эта",
  "это",
  "эти",
  "который",
  "которая",
  "которое",
  "которые",
  "свой",
  "своя",
  "своё",
  "свои",
  "себя",
  "весь",
  "вся",
  "всё",
  "все",
  "также",
  "после",
  "перед",
  "между",
  "через",
  "около",
  "против",
  "вокруг",
  "только",
  "очень",
  "более",
  "менее",
  "когда",
  "где",
  "потом",
  "потому",
  "чтобы",
  "будет",
  "было",
  "были",
  "есть",
  "быть",
  "может",
  "можно",
  "нужно",
  "становится",
  "оказывается",
  "the",
  "and",
  "with",
  "from",
  "that",
  "this",
  "they",
  "their",
  "when",
  "into",
  "after",
  "before",
  "while",
  "about",
  "which",
  "there",
  "where",
  "have",
  "has",
  "his",
  "her",
  "its",
]);

function movieKey(movie: Movie) {
  if (movie.tmdbId) return `t:${movie.tmdbId}`;
  return titleKey(movie);
}

function titleKey(movie: Movie) {
  return `n:${normalizeTitle(movie.title)}:${movie.year || 0}`;
}

function descriptionWords(text: string) {
  return text
    .toLocaleLowerCase("ru")
    .split(/[^a-zа-яё0-9]+/i)
    .filter((word) => word.length >= 4 && !STOP_WORDS.has(word))
    .slice(0, 120);
}

// Набор признаков тайтла. Жанры, режиссёр и теги весят больше, чем страна и
// десятилетие: так рекомендации не превращаются в «всё из 2010-х».
function rawFeatures(movie: Movie) {
  const features = new Map<string, number>();
  const add = (token: string, weight: number) => {
    if (!token) return;
    features.set(token, (features.get(token) ?? 0) + weight);
  };

  for (const genre of movie.genres) add(`g:${genre.toLocaleLowerCase("ru")}`, 3);
  for (const director of movie.directors) {
    add(`d:${director.toLocaleLowerCase("ru")}`, 5);
  }
  for (const actor of (movie.cast ?? []).map((person) => person.name)) {
    add(`a:${actor.toLocaleLowerCase("ru")}`, 1.5);
  }
  if ((movie.cast ?? []).length === 0) {
    for (const actor of movie.actors) {
      add(`a:${actor.toLocaleLowerCase("ru")}`, 1.5);
    }
  }
  for (const tag of movie.tags ?? []) {
    add(`t:${tag.toLocaleLowerCase("ru")}`, 3);
  }
  for (const company of movie.companies ?? []) {
    add(`c:${company.toLocaleLowerCase("ru")}`, 1);
  }
  if (movie.collection.trim()) {
    add(`col:${movie.collection.trim().toLocaleLowerCase("ru")}`, 2);
  }
  for (const country of movie.country.split(",").map((part) => part.trim())) {
    if (country) add(`s:${country.toLocaleLowerCase("ru")}`, 0.8);
  }
  add(`k:${movie.type}`, 1.2);
  if (movie.year > 0) {
    add(`y:${movie.year}`, 1);
    add(`dec:${Math.floor(movie.year / 10) * 10}`, 0.8);
  }
  for (const word of descriptionWords(movie.description)) {
    add(`w:${word}`, 0.7);
  }
  return features;
}

function preferenceOf(movie: Movie) {
  if (typeof movie.rating === "number" && movie.rating > 0) {
    return Math.min(1, Math.max(0.1, movie.rating / 10));
  }
  switch (movie.status) {
    case "watched":
    case "rewatch":
      return 0.95;
    case "watched_continue":
      return 0.85;
    case "watching":
      return 0.7;
    case "want":
      return 0.4;
    case "postponed":
      return 0.3;
    case "dropped":
      return 0.15;
    default:
      return 0.4;
  }
}

function collectCandidates(
  movies: Movie[],
  ownKeys: Set<string>,
): Candidate[] {
  const map = new Map<string, Candidate>();
  for (const movie of movies) {
    const key = movieKey(movie);
    // Тайтл уже на своей полке, даже если у одной записи есть номер TMDb,
    // а у другой только название с годом.
    if (ownKeys.has(key) || ownKeys.has(titleKey(movie))) continue;
    const current = map.get(key);
    if (current) {
      current.owners += 1;
      // Показываем более свежую запись: у владельца мог быть заполнен постер
      // или описание, которых нет у другого.
      if (movie.updatedAt > current.movie.updatedAt) current.movie = movie;
    } else {
      map.set(key, { movie, key, owners: 1 });
    }
  }
  return [...map.values()];
}

function featureLabel(token: string): {
  order: number;
  text: string;
} | null {
  const [kind, ...rest] = token.split(":");
  const value = rest.join(":");
  if (!value) return null;
  if (kind === "d") return { order: 0, text: `Тот же режиссёр: ${value}` };
  if (kind === "a") return { order: 1, text: `Общий актёр: ${value}` };
  if (kind === "t") return { order: 2, text: `Общий тег: #${value}` };
  if (kind === "col") return { order: 3, text: `Та же коллекция: ${value}` };
  if (kind === "g") return { order: 4, text: `Общий жанр: ${value}` };
  if (kind === "s") return { order: 5, text: `Страна: ${value}` };
  if (kind === "dec") return { order: 6, text: `Десятилетие: ${value}-е` };
  return null;
}

function contentReasons(
  candidate: Movie,
  candidateRaw: Map<string, number>,
  ownMovies: Movie[],
  ownRaw: Map<string, Map<string, number>>,
) {
  let bestMovie: Movie | null = null;
  let bestScore = -1;
  let bestShared: string[] = [];

  for (const movie of ownMovies) {
    const other = ownRaw.get(movie.id);
    if (!other) continue;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    const shared: string[] = [];
    for (const [token, weight] of candidateRaw) {
      normA += weight * weight;
      const otherWeight = other.get(token);
      if (otherWeight) {
        dot += weight * otherWeight;
        shared.push(token);
      }
    }
    for (const weight of other.values()) normB += weight * weight;
    if (dot <= 0 || normA === 0 || normB === 0) continue;
    const score = dot / Math.sqrt(normA * normB);
    if (score > bestScore) {
      bestScore = score;
      bestMovie = movie;
      bestShared = shared;
    }
  }

  if (!bestMovie || bestScore < 0.01) return [];
  const reasons = [`Похоже на «${bestMovie.title}»`];
  const labels = bestShared
    .map(featureLabel)
    .filter((value): value is { order: number; text: string } => Boolean(value))
    .sort((a, b) => a.order - b.order)
    .slice(0, 2)
    .map((value) => value.text);
  if (labels.length > 0) reasons.push(labels.join(" · "));
  return reasons;
}

// ---------------------------------------------------------------------------
// «Эмбеддинги и нейросети»: TF-IDF-вектор + косинусная близость.
// ---------------------------------------------------------------------------
function embeddingRecommendations(
  candidates: Candidate[],
  ownMovies: Movie[],
): Recommendation[] {
  if (ownMovies.length === 0 || candidates.length === 0) return [];

  const ownRaw = new Map<string, Map<string, number>>();
  for (const movie of ownMovies) ownRaw.set(movie.id, rawFeatures(movie));
  const candidateRaw = new Map<string, Map<string, number>>();
  for (const candidate of candidates) {
    candidateRaw.set(candidate.movie.id, rawFeatures(candidate.movie));
  }

  // IDF по всем документам: редкие слова вроде «антиутопия» важнее частых.
  const documentFrequency = new Map<string, number>();
  let documents = 0;
  const bump = (features: Map<string, number>) => {
    documents += 1;
    for (const token of features.keys()) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  };
  for (const features of ownRaw.values()) bump(features);
  for (const features of candidateRaw.values()) bump(features);
  const idf = (token: string) =>
    Math.log(1 + documents / (1 + (documentFrequency.get(token) ?? 0)));

  const tfidf = (features: Map<string, number>) => {
    const vector = new Map<string, number>();
    let norm = 0;
    for (const [token, weight] of features) {
      const value = weight * idf(token);
      if (value <= 0) continue;
      vector.set(token, value);
      norm += value * value;
    }
    const length = Math.sqrt(norm) || 1;
    for (const [token, value] of vector) vector.set(token, value / length);
    return vector;
  };

  const ownVectors = ownMovies.map((movie) => ({
    movie,
    vector: tfidf(ownRaw.get(movie.id) ?? new Map<string, number>()),
  }));

  // Профиль вкуса — взвешенная сумма векторов своих тайтлов. Оценка 10
  // значит «очень нравится», «хочу посмотреть» — слабее, «брошено» — почти
  // не влияет.
  const profile = new Map<string, number>();
  for (const { movie, vector } of ownVectors) {
    const weight = preferenceOf(movie);
    for (const [token, value] of vector) {
      profile.set(token, (profile.get(token) ?? 0) + value * weight);
    }
  }
  let profileNorm = 0;
  for (const value of profile.values()) profileNorm += value * value;
  profileNorm = Math.sqrt(profileNorm);
  if (profileNorm === 0) return [];

  const scored: { candidate: Candidate; score: number }[] = [];
  for (const candidate of candidates) {
    const vector = tfidf(
      candidateRaw.get(candidate.movie.id) ?? new Map<string, number>(),
    );
    let dot = 0;
    for (const [token, value] of vector) {
      const profileValue = profile.get(token);
      if (profileValue) dot += value * profileValue;
    }
    const score = dot / profileNorm;
    // Берём всё, что хоть немного пересекается по вектору. Раньше порог 0.02
    // отсекал почти весь каталог и категория выглядела пустой.
    if (score > 0) scored.push({ candidate, score });
  }

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, 60).map(({ candidate, score }) => ({
    movie: candidate.movie,
    score: Math.min(1, score * 1.6),
    reasons: contentReasons(
      candidate.movie,
      candidateRaw.get(candidate.movie.id) ?? new Map(),
      ownMovies,
      ownRaw,
    ),
    owners: candidate.owners,
  }));
}

// ---------------------------------------------------------------------------
// «Контентные рекомендации»: явные признаки — жанры, год, режиссёр, актёры,
// ключевые слова и слова из описания. Без TF-IDF и векторной модели.
// ---------------------------------------------------------------------------
function contentRecommendations(
  candidates: Candidate[],
  ownMovies: Movie[],
): Recommendation[] {
  if (ownMovies.length === 0 || candidates.length === 0) return [];

  const ownRaw = new Map<string, Map<string, number>>();
  for (const movie of ownMovies) ownRaw.set(movie.id, rawFeatures(movie));
  const candidateRaw = new Map<string, Map<string, number>>();
  for (const candidate of candidates) {
    candidateRaw.set(candidate.movie.id, rawFeatures(candidate.movie));
  }

  const scored: {
    candidate: Candidate;
    score: number;
    best: Movie | null;
    shared: string[];
  }[] = [];

  for (const candidate of candidates) {
    const features = candidateRaw.get(candidate.movie.id);
    if (!features) continue;
    let candidateTotal = 0;
    for (const weight of features.values()) candidateTotal += weight;

    let bestScore = 0;
    let bestMovie: Movie | null = null;
    let bestShared: string[] = [];

    for (const movie of ownMovies) {
      const other = ownRaw.get(movie.id);
      if (!other) continue;
      let ownTotal = 0;
      for (const weight of other.values()) ownTotal += weight;
      if (ownTotal === 0) continue;

      let shared = 0;
      const sharedTokens: string[] = [];
      for (const [token, weight] of features) {
        const ownWeight = other.get(token);
        if (!ownWeight) continue;
        shared += Math.min(weight, ownWeight);
        sharedTokens.push(token);
      }
      let score = shared / Math.sqrt(candidateTotal * ownTotal);
      // Близкие годы — отдельный бонус: «фильм того же времени» часто важнее
      // случайного общего актёра.
      if (candidate.movie.year > 0 && movie.year > 0) {
        const diff = Math.abs(candidate.movie.year - movie.year);
        score += Math.max(0, 0.22 * (1 - diff / 25));
      }
      if (score > bestScore) {
        bestScore = score;
        bestMovie = movie;
        bestShared = sharedTokens;
      }
    }

    if (bestScore > 0.025) {
      scored.push({
        candidate,
        score: Math.min(1, bestScore * 1.7),
        best: bestMovie,
        shared: bestShared,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, 60).map(({ candidate, score, best, shared }) => {
    const reasons: string[] = [];
    if (best) reasons.push(`Похоже на «${best.title}»`);
    const labels = shared
      .map(featureLabel)
      .filter(
        (value): value is { order: number; text: string } => Boolean(value),
      )
      .sort((a, b) => a.order - b.order)
      .slice(0, 2)
      .map((value) => value.text);
    if (labels.length > 0) reasons.push(labels.join(" · "));
    if (reasons.length === 0) reasons.push("Совпадают жанр и время выхода");
    return {
      movie: candidate.movie,
      score,
      reasons,
      owners: candidate.owners,
    };
  });
}

// ---------------------------------------------------------------------------
// «Холодный старт»: новичку показываем популярное на доступных полках, а
// если он выбрал жанры — только их.
// ---------------------------------------------------------------------------
function coldStartRecommendations(
  candidates: Candidate[],
  coldGenres: string[],
): Recommendation[] {
  const wanted = new Set(
    coldGenres.map((genre) => genre.toLocaleLowerCase("ru")),
  );
  const pool = wanted.size
    ? candidates.filter((candidate) =>
        candidate.movie.genres.some((genre) =>
          wanted.has(genre.toLocaleLowerCase("ru")),
        ),
      )
    : candidates;
  if (pool.length === 0) return [];

  return [...pool]
    .sort((a, b) => {
      if (b.owners !== a.owners) return b.owners - a.owners;
      const ratingA = typeof a.movie.rating === "number" ? a.movie.rating : 0;
      const ratingB = typeof b.movie.rating === "number" ? b.movie.rating : 0;
      if (ratingB !== ratingA) return ratingB - ratingA;
      return b.movie.year - a.movie.year;
    })
    .slice(0, 60)
    .map((candidate, index) => {
      const reasons: string[] = [];
      reasons.push(
        candidate.owners > 1
          ? `Популярно на полке: у ${candidate.owners} человек`
          : "Есть в доступных листах",
      );
      const matched = candidate.movie.genres.filter((genre) =>
        wanted.has(genre.toLocaleLowerCase("ru")),
      );
      if (matched.length > 0) {
        reasons.push(`Выбранный жанр: ${matched.slice(0, 2).join(", ")}`);
      }
      return {
        movie: candidate.movie,
        score: Math.min(1, 0.9 - index * 0.01 + candidate.owners * 0.02),
        reasons,
        owners: candidate.owners,
      };
    });
}

function buildTastes(
  movies: Movie[],
  currentUserId: string,
  users: User[],
): { own: Map<string, number>; others: UserTaste[] } {
  const own = new Map<string, number>();
  const byUser = new Map<string, Map<string, number>>();
  for (const movie of movies) {
    const key = movieKey(movie);
    const pref = preferenceOf(movie);
    if (movie.createdBy === currentUserId) {
      own.set(key, pref);
    } else {
      const bucket = byUser.get(movie.createdBy) ?? new Map<string, number>();
      bucket.set(key, pref);
      byUser.set(movie.createdBy, bucket);
    }
  }

  const nameById = new Map(users.map((user) => [user.id, user.name]));
  const others: UserTaste[] = [];
  for (const [id, prefs] of byUser) {
    let norm = 0;
    for (const value of prefs.values()) norm += value * value;
    others.push({
      id,
      name: nameById.get(id) ?? "Участник полки",
      prefs,
      norm: Math.sqrt(norm),
    });
  }
  return { own, others };
}

function collabRecommendations(
  candidates: Candidate[],
  own: Map<string, number>,
  others: UserTaste[],
): Recommendation[] {
  if (own.size === 0 || others.length === 0) return [];
  let ownNorm = 0;
  for (const value of own.values()) ownNorm += value * value;
  ownNorm = Math.sqrt(ownNorm);
  if (ownNorm === 0) return [];

  const similarities = others
    .map((user) => {
      let dot = 0;
      let shared = 0;
      for (const [key, pref] of own) {
        const otherPref = user.prefs.get(key);
        if (otherPref === undefined) continue;
        dot += pref * otherPref;
        shared += 1;
      }
      if (dot <= 0 || user.norm === 0) {
        return { user, similarity: 0, shared };
      }
      // Мало общих тайтлов — мало доверия: один случайный фильм не должен
      // определять весь вкус.
      const confidence = Math.min(1, shared / 3);
      return {
        user,
        similarity: (dot / (ownNorm * user.norm)) * (0.5 + 0.5 * confidence),
        shared,
      };
    })
    .filter((item) => item.similarity > 0.02)
    .sort((a, b) => b.similarity - a.similarity);

  if (similarities.length === 0) return [];

  const byKey = new Map(
    candidates.map((candidate) => [candidate.key, candidate]),
  );
  const scores = new Map<
    string,
    { numerator: number; denominator: number; supporters: typeof similarities }
  >();

  for (const match of similarities) {
    for (const [key, pref] of match.user.prefs) {
      if (own.has(key)) continue;
      if (!byKey.has(key)) continue;
      const bucket = scores.get(key) ?? {
        numerator: 0,
        denominator: 0,
        supporters: [],
      };
      bucket.numerator += match.similarity * pref;
      bucket.denominator += match.similarity;
      bucket.supporters.push(match);
      scores.set(key, bucket);
    }
  }

  const results: Recommendation[] = [];
  for (const [key, bucket] of scores) {
    const candidate = byKey.get(key);
    if (!candidate || bucket.denominator === 0) continue;
    const predicted = bucket.numerator / bucket.denominator;
    // Чем больше похожих людей, тем выше доверие к прогнозу.
    const confidence = Math.min(1, bucket.denominator / 0.9);
    const score = (predicted / 10) * confidence;
    // На маленькой семейной полке похожих людей немного, поэтому даже один
    // близкий участник — уже сигнал. Прежний порог 0.02 оставлял в режиме
    // одну-две карточки; 0.003 показывает весь круг идей, а сортировка всё
    // равно ставит самые уверенные совпадения первыми.
    if (score <= 0.003) continue;

    const supporters = [...bucket.supporters].sort(
      (a, b) =>
        b.similarity * (b.user.prefs.get(key) ?? 0) -
        a.similarity * (a.user.prefs.get(key) ?? 0),
    );
    const names = supporters
      .slice(0, 2)
      .map((item) => item.user.name)
      .filter(Boolean);
    const reasons: string[] = [];
    if (names.length > 0) {
      reasons.push(
        names.length === 1
          ? `Совпадение вкусов: ${names[0]}`
          : `Совпадение вкусов: ${names.join(", ")}`,
      );
    }
    reasons.push(
      `Похожих участников: ${supporters.length} · общих тайтлов до ${Math.max(
        ...supporters.map((item) => item.shared),
      )}`,
    );
    results.push({
      movie: candidate.movie,
      score: Math.min(1, score * 1.2),
      reasons,
      owners: candidate.owners,
    });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, 30);
}

function normalizeScores(items: Recommendation[]) {
  if (items.length === 0) return new Map<string, number>();
  const max = Math.max(...items.map((item) => item.score)) || 1;
  return new Map(items.map((item) => [item.movie.id, item.score / max]));
}

function mergeReasons(primary: string[], secondary: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const reason of [...primary, ...secondary]) {
    if (!reason || seen.has(reason)) continue;
    seen.add(reason);
    result.push(reason);
    if (result.length >= 3) break;
  }
  return result;
}

export interface RecommendationOptions {
  // Жанры, которые новичок выбрал вручную в режиме «Холодный старт».
  coldGenres?: string[];
}

export function buildRecommendations(
  movies: Movie[],
  currentUserId: string,
  users: User[],
  mode: RecommendationMode,
  options: RecommendationOptions = {},
): RecommendationResult {
  const ownMovies = movies.filter(
    (movie) => movie.createdBy === currentUserId,
  );
  const ownKeys = new Set<string>();
  for (const movie of ownMovies) {
    ownKeys.add(movieKey(movie));
    ownKeys.add(titleKey(movie));
  }
  const candidates = collectCandidates(movies, ownKeys);
  const { own, others } = buildTastes(movies, currentUserId, users);

  const similarUsers = others.filter((user) => {
    let shared = 0;
    for (const key of user.prefs.keys()) if (own.has(key)) shared += 1;
    return shared > 0;
  }).length;

  const base = {
    profileMovies: ownMovies.length,
    similarUsers,
    collabReady: false,
  };

  if (mode === "cold") {
    const cold = coldStartRecommendations(
      candidates,
      options.coldGenres ?? [],
    );
    return { ...base, items: cold };
  }

  const collab = collabRecommendations(candidates, own, others);
  const collabReady = collab.length > 0;

  if (mode === "collab") {
    return { ...base, items: collab, collabReady };
  }

  if (mode === "embeddings") {
    return {
      ...base,
      items: embeddingRecommendations(candidates, ownMovies),
      collabReady,
    };
  }

  if (mode === "content") {
    return {
      ...base,
      items: contentRecommendations(candidates, ownMovies),
      collabReady,
    };
  }

  // Гибрид: контентная часть (эмбеддинги + явные признаки) и коллаборативная
  // часть смешиваются после приведения к 0..1. Если коллаборативных данных
  // нет, вес автоматически уходит контенту — рекомендации не пустеют.
  const embeddings = embeddingRecommendations(candidates, ownMovies);
  const rules = contentRecommendations(candidates, ownMovies);
  const embeddingsNorm = normalizeScores(embeddings);
  const rulesNorm = normalizeScores(rules);
  const collabNorm = normalizeScores(collab);
  const embeddingsById = new Map(
    embeddings.map((item) => [item.movie.id, item]),
  );
  const rulesById = new Map(rules.map((item) => [item.movie.id, item]));
  const collabById = new Map(collab.map((item) => [item.movie.id, item]));

  const contentScore = new Map<string, number>();
  const contentReasonsById = new Map<string, string[]>();
  const contentOwnerById = new Map<string, number>();
  const contentMovieById = new Map<string, Movie>();
  for (const id of new Set([...embeddingsById.keys(), ...rulesById.keys()])) {
    const embeddingItem = embeddingsById.get(id);
    const ruleItem = rulesById.get(id);
    const value =
      (embeddingsNorm.get(id) ?? 0) * 0.6 + (rulesNorm.get(id) ?? 0) * 0.4;
    if (value <= 0) continue;
    contentScore.set(id, value);
    contentReasonsById.set(
      id,
      mergeReasons(embeddingItem?.reasons ?? [], ruleItem?.reasons ?? []),
    );
    contentOwnerById.set(
      id,
      Math.max(embeddingItem?.owners ?? 1, ruleItem?.owners ?? 1),
    );
    const movie = embeddingItem?.movie ?? ruleItem?.movie;
    if (movie) contentMovieById.set(id, movie);
  }

  const contentWeight = collabNorm.size > 0 ? 0.55 : 1;
  const collabWeight = collabNorm.size > 0 ? 0.45 : 0;
  const ids = new Set([...contentScore.keys(), ...collabById.keys()]);

  const hybrid: Recommendation[] = [];
  for (const id of ids) {
    const collabItem = collabById.get(id);
    const score =
      (contentScore.get(id) ?? 0) * contentWeight +
      (collabNorm.get(id) ?? 0) * collabWeight;
    if (score <= 0.02) continue;
    const movie = contentMovieById.get(id) ?? collabItem?.movie;
    if (!movie) continue;
    hybrid.push({
      movie,
      score,
      reasons: mergeReasons(
        contentReasonsById.get(id) ?? [],
        collabItem?.reasons ?? [],
      ),
      owners: Math.max(contentOwnerById.get(id) ?? 1, collabItem?.owners ?? 1),
    });
  }
  hybrid.sort((a, b) => b.score - a.score);
  return { ...base, items: hybrid.slice(0, 40), collabReady };
}

// Копия тайтла на свою полку из рекомендаций. Персональные поля (статус,
// оценка, прогресс) сбрасываются, а описание, теги и постер сохраняются.
export function recommendedToDraft(movie: Movie): MovieDraft {
  return {
    tmdbId: movie.tmdbId,
    tmdbKind: movie.tmdbKind ?? null,
    title: movie.title,
    originalTitle: movie.originalTitle,
    type: movie.type,
    status: "want",
    year: movie.year,
    genres: [...movie.genres],
    country: movie.country,
    companies: [...(movie.companies ?? [])],
    tags: [...(movie.tags ?? [])],
    description: movie.description,
    posterUrl: movie.posterUrl,
    directors: [...movie.directors],
    actors: [...movie.actors],
    cast: [...(movie.cast ?? [])],
    ageRating: movie.ageRating,
    recommended: false,
    durationMin: movie.durationMin,
    seasonsTotal: movie.seasonsTotal,
    seasonCurrent: 1,
    episodesTotal: movie.episodesTotal,
    episodeDurationMin: movie.episodeDurationMin,
    episodeCurrent: 0,
    trackEpisodes: false,
    seasonEpisodes: [...(movie.seasonEpisodes ?? [])],
    rating: null,
    comment: "",
    startDate: "",
    endDate: "",
    collection: movie.collection,
    collectionTmdbId: movie.collectionTmdbId ?? null,
    trailerKey: movie.trailerKey ?? null,
    listOnly: false,
    listIds: [],
  };
}
