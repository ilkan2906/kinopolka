// Прогресс просмотра на сайте: где досмотрели (сезон/серия/минута) и когда.
// Чистые функции — чтобы покрыть тестами.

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
 * Тайтл стоит в списке «Продолжить просмотр», если его смотрели на сайте
 * (есть watchedAt) и он не завершён полностью.
 */
export function isContinueWatching(movie: WatchProgressMovie): boolean {
  if (!movie.watchedAt) return false;
  return movie.status !== "watched" && movie.status !== "rewatch";
}

export function continueSortKey(movie: WatchProgress): number {
  const time = movie.watchedAt ? Date.parse(movie.watchedAt) : 0;
  return Number.isFinite(time) ? time : 0;
}

/**
 * Статус после «Сохранить и продолжить позже»: завершённый тайтл снова
 * становится «Смотрю», иначе он не попадёт в активный список «Продолжить
 * просмотр» (туда идут только незавершённые).
 */
export function statusAfterContinue(current: string): string {
  return current === "watched" || current === "rewatch" ? "watching" : current;
}

export function sortContinueMovies<T extends WatchProgressMovie>(movies: T[]): T[] {
  return [...movies].sort(
    (a, b) => continueSortKey(b) - continueSortKey(a),
  );
}
