// Автоподбор видео для карточки: поиск сразу по нескольким открытым
// источникам (Rutube, Internet Archive) и выбор лучшего совпадения.

export type WatchHitSource = "rutube" | "archive";

export interface WatchHit {
  source: WatchHitSource;
  /** id ролика на площадке (для Rutube — 32 hex, для Archive — identifier). */
  id: string;
  title: string;
  year: number | null;
  durationSec: number | null;
  author: string;
  thumbnail: string;
  /** Готовая ссылка для блока «Смотреть». */
  url: string;
}

const STOP_WORDS = new Set(
  "the a an of and or in on to for with from film фильм сериал мультфильм мультсериал аниме".split(
    " ",
  ),
);

// Ролики-«обёртки»: трейлеры, обзоры, реакции, нарезки и музыка. Раньше они
// получали такую же оценку, как полный фильм, и всплывали первыми.
const JUNK_RE =
  /(трейлер|тизер|обзор|реакц|разбор|клип|ost|саундтрек|музык[аи]|топ[\s-]|все фильмы|все части|эволюци[яи]|ретроспектив|подборк|момент[ы]?|сцен[аы]|фрагмент|отзыв|рецензи|объяснени|факты|ошибк|shorts|мем[ы]?|прикол|нарезк|лучшие|сравнени|интервью|пресс-конференц|съ[её]мк|за кадром|backstage|trailer|teaser|review|reaction|compilation|best of|soundtrack|music video|пересказ|краткий сюжет|сюжет за|что было|концовк|жизнь после|все серии подряд|сборник)/i;

// Полноценный фильм/сериал — от 40 минут. 10-минутная «эволюция» — не он.
const FULL_FROM_SEC = 40 * 60;

function words(value: string): string[] {
  return value
    .toLocaleLowerCase("ru")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .map((word) => word.trim())
    .filter(
      (word) =>
        word.length > 1 && /\p{L}/u.test(word) && !STOP_WORDS.has(word),
    );
}

/** Доля слов запроса, найденных в названии ролика (0..1). */
export function titleOverlap(query: string, candidate: string): number {
  const want = words(query);
  if (want.length === 0) return 0;
  const have = new Set(words(candidate));
  if (have.size === 0) return 0;
  let matched = 0;
  for (const word of want) {
    if (have.has(word)) {
      matched += 1;
      continue;
    }
    // Лёгкие словоформы: «матрица» / «матрицу», «титан» / «титанов».
    const stem = word.slice(0, Math.max(4, word.length - 2));
    if ([...have].some((item) => item.startsWith(stem))) matched += 1;
  }
  return matched / want.length;
}

/**
 * Доля слов НАЗВАНИЯ ролика, которые действительно относятся к запросу.
 * «Матрица Гаряева для Очистки ДНК» содержит слово «матрица» (overlap = 1),
 * но из семи слов заголовка к нашему тайтлу относится одно — это мусор.
 */
export function titlePrecision(query: string, candidate: string): number {
  const want = words(query);
  if (want.length === 0) return 0;
  const have = words(candidate);
  if (have.length === 0) return 0;
  let matched = 0;
  for (const word of have) {
    if (want.includes(word)) {
      matched += 1;
      continue;
    }
    const stem = word.slice(0, Math.max(4, word.length - 2));
    if (want.some((item) => item.startsWith(stem) || word.startsWith(item.slice(0, Math.max(4, item.length - 2))))) {
      matched += 1;
    }
  }
  return matched / have.length;
}

export interface RankedHit extends WatchHit {
  score: number;
  /** Доля слов названия, найденных в ролике (0..1). */
  overlap: number;
  /** Доля слов заголовка ролика, совпавших с запросом (0..1): точность. */
  precision: number;
  /** Заголовок начинается с названия запроса (а не с «Антенная матрица…»). */
  startsWithTitle: boolean;
  fullLength: boolean;
  /** Похоже на трейлер/обзор/реакцию, а не на сам тайтл. */
  junk: boolean;
  /** Хронометраж сильно расходится с длиной тайтла (например, чужой фильм). */
  durationMismatch: boolean;
}

/**
 * Ранжирование результатов: название, год, длительность (полный ролик
 * важнее трейлера), штраф за трейлеры и обзоры. Возвращает отсортированный
 * список.
 */
export function rankHits(
  query: string,
  year: number | null | undefined,
  hits: WatchHit[],
  expectedMinutes?: number | null,
): RankedHit[] {
  const expectedSec =
    expectedMinutes && expectedMinutes > 0 ? expectedMinutes * 60 : null;
  return hits
    .map((hit) => {
      const overlap = titleOverlap(query, hit.title);
      const precision = titlePrecision(query, hit.title);
      // Название стоит В НАЧАЛЕ заголовка: «Матрица (фильм, 1999)» — да,
      // «Москвич 2010 (Начало 05.12.2026)» или «Антенная матрица: Ретро» — нет.
      const wantWords = words(query);
      const haveWords = words(hit.title);
      const firstWord = wantWords[0] ?? "";
      const firstHitWord = haveWords[0] ?? "";
      const startsWithTitle = Boolean(
        firstWord &&
          (firstHitWord === firstWord ||
            firstHitWord.startsWith(firstWord.slice(0, Math.max(4, firstWord.length - 2)))),
      );
      const yearBonus = year && hit.year ? (hit.year === year ? 0.35 : -0.15) : 0;
      const duration = hit.durationSec ?? 0;
      const fullLength = duration >= FULL_FROM_SEC;
      const durationBonus = fullLength ? 0.35 : 0;
      // Если известен хронометраж тайтла — ролик близкой длины вероятнее.
      const matchBonus =
        expectedSec && duration > 0
          ? Math.abs(duration - expectedSec) <= expectedSec * 0.3
            ? 0.3
            : Math.abs(duration - expectedSec) <= expectedSec * 0.6
              ? 0.1
              : 0
          : 0;
      const junk = JUNK_RE.test(hit.title);
      const junkPenalty = junk ? -0.8 : 0;
      // Шумный заголовок: много лишних слов при совпавшем названии.
      const noisePenalty = precision < 0.45 && overlap >= 0.5 ? -0.7 : 0;
      // Если название стоит не в начале заголовка — это вероятнее чужой ролик.
      const startPenalty = startsWithTitle ? 0 : -0.4;
      const archivePenalty = hit.source === "archive" ? -0.05 : 0;
      // Если известна длина тайтла, а ролик радикально короче (или сильно
      // длиннее) — это чаще другой фильм или нарезка.
      const durationMismatch = Boolean(
        expectedSec && duration > 0 && Math.abs(duration - expectedSec) > expectedSec * 0.45,
      );
      const mismatchPenalty = durationMismatch ? -0.6 : 0;
      return {
        ...hit,
        overlap,
        precision,
        startsWithTitle,
        fullLength,
        junk,
        durationMismatch,
        score:
          overlap +
          yearBonus +
          durationBonus +
          matchBonus +
          junkPenalty +
          mismatchPenalty +
          noisePenalty +
          startPenalty +
          archivePenalty,
      };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Уверенное совпадение, которое можно сразу показать без выбора вручную:
 * название совпало, это полный ролик, а не трейлер/обзор, и оценка высокая.
 */
export function autoPick(hits: RankedHit[]): RankedHit | null {
  const top = hits.find(
    (hit) =>
      hit.fullLength &&
      !hit.junk &&
      !hit.durationMismatch &&
      hit.startsWithTitle &&
      hit.precision >= 0.4,
  );
  if (!top) return null;
  // Год и длительность не спасают: название должно действительно совпасть.
  if (top.overlap < 0.5) return null;
  return top.score >= 0.75 ? top : null;
}

/** Настолько уверенно, что можно сразу записать ссылку в карточку. */
export function isConfident(hit: RankedHit | null): boolean {
  return Boolean(
    hit &&
      hit.overlap >= 0.85 &&
      hit.precision >= 0.4 &&
      hit.startsWithTitle &&
      hit.fullLength &&
      !hit.junk &&
      !hit.durationMismatch &&
      hit.score >= 1.1,
  );
}
