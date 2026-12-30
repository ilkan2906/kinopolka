// Прогресс просмотра на сайте: где досмотрели (сезон/серия/минута) и когда.
// Чистые функции — чтобы покрыть тестами.
//
// Важно: отметка «смотрел на сайте» — это только место и время; статус
// тайтла («Хочу посмотреть», «Смотрю», «Просмотрено»…) она не меняет.
// Человек ставит статус сам, в карточке или в окне просмотра.

export interface WatchProgress {
  watchSeason?: number | null;
  watchEpisode?: number | null;
  watchMinute?: number | null;
  watchedAt?: string | null;
}

export interface WatchProgressMovie extends WatchProgress {
  id: string;
  status: string;
  seasonCurrent: number;
  episodeCurrent: number;
  durationMin: number | null;
  episodeDurationMin: number | null;
}

export function clampProgress(
  movie: Pick<WatchProgressMovie, "seasonCurrent" | "episodeCurrent">,
  patch: WatchProgress,
): { watchSeason: number | null; watchEpisode: number | null; watchMinute: number | null } {
  const season = patch.watchSeason ?? null;
  const episode = patch.watchEpisode ?? null;
  const minute = patch.watchMinute ?? null;
  return {
    watchSeason:
      season === null || !Number.isFinite(season)
        ? null
        : Math.max(1, Math.floor(season)),
    watchEpisode:
      episode === null || !Number.isFinite(episode)
        ? null
        : Math.max(0, Math.floor(episode)),
    watchMinute:
      minute === null || !Number.isFinite(minute)
        ? null
        : Math.max(0, Math.floor(minute)),
  };
}

/** «Сезон 2 · серия 5 · 37 мин» или «37 мин» — короткая подпись места. */
export function progressLabel(patch: WatchProgress, episodic = false): string {
  const parts: string[] = [];
  if (episodic) {
    if (patch.watchSeason) parts.push(`сезон ${patch.watchSeason}`);
    if (patch.watchEpisode) parts.push(`серия ${patch.watchEpisode}`);
  }
  if (patch.watchMinute) parts.push(`${patch.watchMinute} мин`);
  return parts.join(" · ");
}

/**
 * У тайтла есть отметка места просмотра на сайте — сезон, серия или минута
 * (или время, когда смотрели). Только такие тайтлы попадают в «Продолжить
 * просмотр»; статус при этом ни при чём — человек сам решает, что смотреть
 * дальше, и сам убирает тайтл из списка.
 */
export function hasWatchProgress(movie: WatchProgress): boolean {
  const season = movie.watchSeason ?? 0;
  const episode = movie.watchEpisode ?? 0;
  const minute = movie.watchMinute ?? 0;
  return (
    season > 0 ||
    episode > 0 ||
    minute > 0 ||
    Boolean(movie.watchedAt)
  );
}

/** Сортировка по времени последнего просмотра (новые выше). */
export function continueSortKey(movie: WatchProgress): number {
  const time = movie.watchedAt ? Date.parse(movie.watchedAt) : 0;
  return Number.isFinite(time) ? time : 0;
}

export function sortContinueMovies<T extends WatchProgressMovie>(movies: T[]): T[] {
  return [...movies].sort((a, b) => continueSortKey(b) - continueSortKey(a));
}

/** Список для вкладки «Продолжить просмотр»: все, где есть отметка места. */
export function continueMovies<T extends WatchProgressMovie>(movies: T[]): T[] {
  return sortContinueMovies(movies.filter(hasWatchProgress));
}

export type CleanupPreset = "today" | "7d" | "30d" | "all";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** YYYY-MM-DD в локальном времени. */
export function localDayString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Диапазон дат для быстрой очистки ленты: сегодня, последние 7/30 дней или
 * всё время (от самой ранней записи). Возвращает [с, по].
 */
export function cleanupRange(
  preset: CleanupPreset,
  now: Date = new Date(),
  earliest?: string | null,
): [string, string] {
  const to = localDayString(now);
  if (preset === "all") {
    if (earliest) {
      const date = new Date(earliest);
      if (!Number.isNaN(date.getTime())) return [localDayString(date), to];
    }
    return ["2000-01-01", to];
  }
  if (preset === "today") return [to, to];
  const days = preset === "7d" ? 7 : 30;
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  return [localDayString(from), to];
}
