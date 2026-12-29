"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ExternalLink,
  Maximize2,
  Play,
  Save,
  Star,
  Tv,
  UsersRound,
  X,
} from "lucide-react";
import type { Movie, StatusDef } from "@/lib/types";
import { parseWatchSource } from "@/lib/watch-source";
import { progressLabel } from "@/lib/watch-progress";
import { cn } from "@/lib/utils";
import { Button, Modal, useToast } from "./ui";

// Большое окно просмотра: плеер Rutube/YouTube/VK/файла или комната wparty,
// рядом — оценка, комментарий, даты и место, где досмотрели. Сделано, чтобы
// не тыкать в маленькую карточку сбоку.

export interface TheaterOpenTarget {
  movie: Movie;
  wpartyUrl?: string | null;
  autoplayTab?: "player" | "wparty";
}

export function WatchTheater({
  target,
  statuses,
  editable,
  onClose,
  onUpdate,
  onProgress,
}: {
  target: TheaterOpenTarget | null;
  statuses: StatusDef[];
  editable: boolean;
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Movie>) => void;
  /** Тихая запись позиции без добавления в историю. */
  onProgress?: (id: string, patch: Partial<Movie>) => void;
}) {
  const toast = useToast();
  const movie = target?.movie ?? null;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedMinuteRef = useRef<number | null>(null);
  const [tab, setTab] = useState<"player" | "wparty">("player");
  const [rating, setRating] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [comment, setComment] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [season, setSeason] = useState("");
  const [episode, setEpisode] = useState("");
  const [minute, setMinute] = useState("");

  const movieId = movie?.id ?? "";

  /* eslint-disable react-hooks/set-state-in-effect -- окно открывается на другой тайтл: подтягиваем его поля */
  useEffect(() => {
    if (!movie) return;
    setTab(target?.autoplayTab ?? "player");
    setRating(movie.rating);
    setStatus(movie.status);
    setComment(movie.comment ?? "");
    setStartDate(movie.startDate ?? "");
    setEndDate(movie.endDate ?? "");
    setSeason(movie.watchSeason ? String(movie.watchSeason) : "");
    setEpisode(
      movie.watchEpisode !== null && movie.watchEpisode !== undefined
        ? String(movie.watchEpisode)
        : "",
    );
    setMinute(
      movie.watchMinute !== null && movie.watchMinute !== undefined
        ? String(movie.watchMinute)
        : "",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movieId, target?.wpartyUrl]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const source = useMemo(
    () => parseWatchSource(movie?.watchUrl ?? null),
    [movie?.watchUrl],
  );
  const episodic = Boolean(
    movie && (movie.seasonsTotal || movie.episodesTotal || movie.type !== "movie"),
  );
  const wpartyUrl = target?.wpartyUrl ?? null;

  if (!movie) return null;

  const parsedInt = (value: string) => {
    const number = Number(value);
    return Number.isFinite(number) && value.trim() !== "" ? Math.max(0, Math.floor(number)) : null;
  };

  const dirty =
    rating !== movie.rating ||
    status !== movie.status ||
    comment.trim() !== (movie.comment ?? "").trim() ||
    startDate !== (movie.startDate ?? "") ||
    endDate !== (movie.endDate ?? "") ||
    parsedInt(season) !== (movie.watchSeason ?? null) ||
    parsedInt(episode) !== (movie.watchEpisode ?? null) ||
    parsedInt(minute) !== (movie.watchMinute ?? null);

  const save = (extra?: Partial<Movie>) => {
    onUpdate(movie.id, {
      rating,
      status: status as Movie["status"],
      comment: comment.trim(),
      startDate,
      endDate,
      watchSeason: parsedInt(season),
      watchEpisode: parsedInt(episode),
      watchMinute: parsedInt(minute),
      ...extra,
    });
  };

  const saveAndMarkWatching = () => {
    save({ watchedAt: new Date().toISOString() });
    toast("Сохранено — тайтл появится в «Продолжить просмотр»");
  };

  const markWatched = () => {
    save({
      status: "watched",
      endDate: endDate || new Date().toISOString().slice(0, 10),
      watchedAt: new Date().toISOString(),
    });
    toast("Отмечено просмотренным");
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      size="xl"
      title={movie.title}
      description={
        [movie.year || null, statuses.find((item) => item.id === movie.status)?.label]
          .filter(Boolean)
          .join(" · ") || undefined
      }
    >
      <div className="space-y-3 px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("player")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition",
              tab === "player"
                ? "bg-accent-soft text-accent"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Play className="h-3.5 w-3.5" />
            Плеер
          </button>
          {(wpartyUrl || target?.autoplayTab === "wparty") && (
            <button
              type="button"
              onClick={() => setTab("wparty")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition",
                tab === "wparty"
                  ? "bg-accent-soft text-accent"
                  : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <UsersRound className="h-3.5 w-3.5" />
              wparty — вместе
            </button>
          )}
          {movie.watchUrl && (
            <a
              href={movie.watchUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-auto inline-flex items-center gap-1 text-[10.5px] font-semibold text-muted transition hover:text-accent"
            >
              <ExternalLink className="h-3 w-3" />
              Открыть на сайте
            </a>
          )}
        </div>

        {tab === "wparty" && wpartyUrl ? (
          <div className="overflow-hidden rounded-xl border border-line bg-black">
            <iframe
              src={wpartyUrl}
              title={`${movie.title} — совместный просмотр wparty`}
              allow="autoplay; fullscreen; clipboard-write; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="origin"
              className="aspect-video h-[58dvh] max-h-[70dvh] w-full"
            />
          </div>
        ) : source ? (
          source.kind === "video" ? (
            <video
              key={movie.id + source.embedUrl}
              ref={videoRef}
              src={source.embedUrl}
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={(event) => {
                // Продолжаем с сохранённой минуты (если она есть).
                const saved = movie.watchMinute ?? 0;
                if (saved > 5 && event.currentTarget.duration > saved) {
                  event.currentTarget.currentTime = saved;
                }
              }}
              onTimeUpdate={(event) => {
                if (!editable) return;
                const minute = Math.floor(event.currentTarget.currentTime / 60);
                if (minute === lastSavedMinuteRef.current) return;
                if (minute <= 0) return;
                lastSavedMinuteRef.current = minute;
                // Сохраняем без истории — это служебная отметка, а не правка.
                (onProgress ?? onUpdate)(movie.id, {
                  watchMinute: minute,
                  watchedAt: new Date().toISOString(),
                });
              }}
              className="aspect-video max-h-[70dvh] w-full rounded-xl border border-line bg-black"
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-line bg-black">
              <iframe
                key={movie.id + source.embedUrl}
                src={source.embedUrl}
                title={`${movie.title} — ${source.label}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="origin"
                className="aspect-video h-[58dvh] max-h-[70dvh] w-full"
              />
            </div>
          )
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface-2/30 px-4 py-12 text-center">
            <Maximize2 className="h-5 w-5 text-faint" />
            <p className="text-[11.5px] text-muted">
              В карточке пока нет ссылки на видео. Нажмите «Найти видео» в
              карточке тайтла — подберём ролик с Rutube или Internet Archive.
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-3">
            <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
              Оценка
            </p>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(rating === value ? null : value)}
                  className={cn(
                    "h-7 w-7 rounded-md border text-[11px] font-bold tabular-nums transition",
                    rating === value
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface text-muted hover:border-accent/50 hover:text-accent",
                  )}
                  title={`${value} из 10`}
                >
                  {value}
                </button>
              ))}
              {rating !== null && (
                <button
                  type="button"
                  onClick={() => setRating(null)}
                  className="ml-1 text-[10px] text-faint hover:text-negative"
                >
                  снять
                </button>
              )}
            </div>
            <p className="flex items-center gap-1 text-[10px] text-muted">
              <Star className="h-3 w-3 text-accent" />
              {rating ? `${rating} из 10` : "без оценки"}
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-3">
            <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
              Где досмотрел
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {episodic && (
                <>
                  <label className="flex items-center gap-1 text-[10px] text-muted">
                    <Tv className="h-3 w-3" />
                    <span>сезон</span>
                    <input
                      type="number"
                      min={1}
                      value={season}
                      onChange={(event) => setSeason(event.target.value)}
                      className="field w-14 bg-surface px-1.5 py-1 text-[11px]"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[10px] text-muted">
                    <span>серия</span>
                    <input
                      type="number"
                      min={0}
                      value={episode}
                      onChange={(event) => setEpisode(event.target.value)}
                      className="field w-14 bg-surface px-1.5 py-1 text-[11px]"
                    />
                  </label>
                </>
              )}
              <label className="flex items-center gap-1 text-[10px] text-muted">
                <span>минута</span>
                <input
                  type="number"
                  min={0}
                  value={minute}
                  onChange={(event) => setMinute(event.target.value)}
                  className="field w-16 bg-surface px-1.5 py-1 text-[11px]"
                />
              </label>
            </div>
            <p className="text-[9.5px] text-faint">
              {progressLabel(
                {
                  watchSeason: parsedInt(season),
                  watchEpisode: parsedInt(episode),
                  watchMinute: parsedInt(minute),
                },
                episodic,
              ) || "место пока не указано"}
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-3 sm:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
                Даты просмотра
              </p>
              <CalendarDays className="h-3 w-3 text-faint" />
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="field w-[140px] bg-surface px-2 py-1 text-[10.5px]"
                title="Начало"
              />
              <span className="text-[10px] text-faint">—</span>
              <input
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="field w-[140px] bg-surface px-2 py-1 text-[10.5px]"
                title="Конец"
              />
              <label className="ml-auto flex items-center gap-1.5 text-[10px] text-muted">
                <span>статус</span>
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  className="field bg-surface px-2 py-1 text-[10.5px]"
                >
                  {statuses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Комментарий: что запомнилось, кому советовать?"
              rows={2}
              className="field w-full resize-y bg-surface text-[11px]"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          {editable && (
            <>
              <Button variant="secondary" size="sm" onClick={saveAndMarkWatching}>
                <Save className="h-3.5 w-3.5" />
                Сохранить и продолжить позже
              </Button>
              <Button variant="ghost" size="sm" onClick={markWatched}>
                <Check className="h-3.5 w-3.5" />
                Отметить просмотренным
              </Button>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {dirty && editable && (
            <span className="text-[10px] text-faint">есть несохранённое</span>
          )}
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="h-3.5 w-3.5" />
            Закрыть
          </Button>
        </div>
      </div>
    </Modal>
  );
}
