"use client";

import { useMemo } from "react";
import { Play, Trash2, Tv } from "lucide-react";
import type { Movie, StatusDef } from "@/lib/types";
import { continueMovies, progressLabel } from "@/lib/watch-progress";
import { formatDate, plural, relativeTime } from "@/lib/utils";
import { Poster } from "./poster";
import { Badge, Button, useToast } from "./ui";

// Вкладка «Продолжить просмотр»: тайтлы, у которых есть отметка места
// просмотра на сайте (сезон, серия или минута). Статус тайтла никак не
// влияет на список: человек сам решает, что смотреть дальше, и сам убирает
// отсюда тайтл кнопкой «убрать».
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

  const list = useMemo(() => continueMovies(movies), [movies]);

  if (list.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-16 text-center">
        <Tv className="h-6 w-6 text-faint" />
        <p className="text-[12px] font-semibold text-muted">
          Здесь появятся тайтлы, у которых отмечено место просмотра
        </p>
        <p className="max-w-[420px] text-[10.5px] leading-relaxed text-faint">
          Откройте тайтл, нажмите «Смотреть» и укажите, на какой минуте,
          серии или сезоне вы остановились, — и он появится здесь. Статус
          тайтла при этом не меняется: его вы ставите сами.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-muted">
          {plural(list.length, "тайтл", "тайтла", "тайтлов")} с отметкой места
          просмотра
        </p>
      </div>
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
              className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5"
            >
              <Poster movie={movie} variant="xs" />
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
                  {status && <Badge tone="neutral">{status.label}</Badge>}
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
                <p className="mt-1 text-[10.5px] font-medium text-accent">
                  {label || "место не указано"}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Button size="sm" variant="primary" onClick={() => onPlay(movie)}>
                  <Play className="h-3.5 w-3.5" />
                  {viaWparty ? "Продолжить в wparty" : "Продолжить"}
                </Button>
                {editable(movie) && (
                  <button
                    type="button"
                    onClick={() => {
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
      <p className="text-[9.5px] text-faint">
        Отметки места сохраняются в окне просмотра. Статус тайтла здесь не
        меняется — его вы ставите сами.
      </p>
    </div>
  );
}
