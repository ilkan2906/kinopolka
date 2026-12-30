"use client";

import { useMemo, useState } from "react";
import { Play, Trash2, Tv } from "lucide-react";
import type { Movie, StatusDef } from "@/lib/types";
import { progressLabel, sortContinueMovies } from "@/lib/watch-progress";
import { formatDate, plural, relativeTime } from "@/lib/utils";
import { Poster } from "./poster";
import { Badge, Button, useToast } from "./ui";

// Вкладка «Продолжить просмотр»: тайтлы, которые смотрели прямо на сайте
// (у них есть watchMinute/watchEpisode/watchedAt) и ещё не завершены.
export function ContinueView({
  movies,
  statuses,
  editable,
  onOpenMovie,
  onPlay,
  onStopTracking,
}: {
  movies: Movie[];
  statuses: StatusDef[];
  editable: (movie: Movie) => boolean;
  onOpenMovie: (movie: Movie) => void;
  onPlay: (movie: Movie) => void;
  onStopTracking: (movie: Movie) => void;
}) {
  const toast = useToast();
  const [showFinished, setShowFinished] = useState(false);

  const sorted = useMemo(() => {
    const all = movies.filter(
      (movie) => Boolean(movie.watchedAt) || Boolean(movie.watchMinute) || Boolean(movie.watchEpisode),
    );
    const active = sortContinueMovies(all.filter((movie) => {
      if (movie.status === "watched" || movie.status === "rewatch") return false;
      return true;
    }));
    const finished = [...all]
      .filter((movie) => movie.status === "watched" || movie.status === "rewatch")
      .sort((a, b) => (b.watchedAt ?? "").localeCompare(a.watchedAt ?? ""));
    return { active, finished };
  }, [movies]);

  const list = showFinished ? sorted.finished : sorted.active;

  if (sorted.active.length === 0 && sorted.finished.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-16 text-center">
        <Tv className="h-6 w-6 text-faint" />
        <p className="text-[12px] font-semibold text-muted">
          Здесь появятся тайтлы, которые вы смотрите на сайте
        </p>
        <p className="max-w-[420px] text-[10.5px] leading-relaxed text-faint">
          Откройте карточку тайтла, нажмите «Смотреть» в большом окне и укажите
          сезон, серию или минуту — после сохранения тайтл окажется здесь, чтобы
          можно было продолжить с того же места.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowFinished(false)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              !showFinished ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2"
            }`}
          >
            В процессе {sorted.active.length > 0 ? `(${sorted.active.length})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setShowFinished(true)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              showFinished ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2"
            }`}
          >
            Завершённые {sorted.finished.length > 0 ? `(${sorted.finished.length})` : ""}
          </button>
        </div>
        <p className="text-[10px] text-faint">
          {showFinished
            ? "Тайтлы, отмеченные просмотренными после просмотра на сайте."
            : "Сначала — что смотрели недавно."}
        </p>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-10 text-center text-[11px] text-muted">
          {showFinished
            ? "Пока нет завершённых тайтлов с просмотром на сайте."
            : "Нет начатых тайтлов. Смотреть можно прямо в карточке — тогда место сохранения появится здесь."}
        </div>
      ) : (
        <div className="space-y-2">
          {list.map((movie) => {
            const episodic = Boolean(
              movie.seasonsTotal ||
                movie.episodesTotal ||
                movie.seasonEpisodes?.length ||
                movie.type === "series" ||
                movie.type === "anime",
            );
            const label = progressLabel(movie, episodic);
            const status = statuses.find((item) => item.id === movie.status);
            const viaWparty = movie.watchMode === "wparty";
            return (
              <div
                key={movie.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5 shadow-soft"
              >
                <button
                  type="button"
                  onClick={() => onOpenMovie(movie)}
                  className="shrink-0 cursor-pointer"
                  title="Открыть карточку"
                >
                  <Poster movie={movie} variant="xs" />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenMovie(movie)}
                    className="block max-w-full truncate text-left text-[12.5px] font-semibold text-ink transition hover:text-accent"
                  >
                    {movie.title}
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-faint">
                    {movie.year > 0 && <span>{movie.year}</span>}
                    {status && (
                      <Badge tone="neutral">{status.label}</Badge>
                    )}
                    {movie.watchedAt && (
                      <span title={formatDate(movie.watchedAt)}>
                        смотрели {relativeTime(movie.watchedAt)}
                      </span>
                    )}
                    {viaWparty && (
                      <span className="rounded bg-accent-soft px-1.5 py-0.5 font-semibold text-accent">
                        wparty
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-accent">
                    {label || "место не указано"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => onPlay(movie)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {viaWparty ? "Продолжить в wparty" : "Продолжить"}
                  </Button>
                  {editable(movie) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!movie.watchedAt && !movie.watchMinute && !movie.watchEpisode) {
                          toast("У этого тайтла нет отметки о просмотре", "error");
                          return;
                        }
                        onStopTracking(movie);
                        toast("Тайтл убран из «Продолжить просмотр»");
                      }}
                      className="inline-flex items-center gap-1 text-[9.5px] text-faint transition hover:text-negative"
                      title="Убрать отметку места просмотра"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                      убрать
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="text-[9.5px] text-faint">
        {plural(sorted.active.length, "тайтл", "тайтла", "тайтлов")} в процессе.
        Отметки места сохраняются в карточке («Смотреть» → большое окно).
      </p>
    </div>
  );
}
