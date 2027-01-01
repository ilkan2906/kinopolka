"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ExternalLink,
  Loader2,
  Maximize,
  Maximize2,
  Minimize,
  Minimize2,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  Star,
  Tv,
  UsersRound,
  X,
} from "lucide-react";
import type { HistoryEntry, Movie, StatusDef } from "@/lib/types";
import { parseWatchSource } from "@/lib/watch-source";
import {
  parseRutubeMessage,
  formatPlayerTime,
  rutubeMessage,
  steppedTime,
} from "@/lib/rutube-control";
import { progressLabel } from "@/lib/watch-progress";
import { cn } from "@/lib/utils";
import { HistoryPanel } from "./history-panel";
import { Button, useToast } from "./ui";

// Страница просмотра на весь экран: слева плеер (Rutube/YouTube/VK/файл/iframe)
// или комната wparty, справа — оценка, статус, даты, комментарий и место,
// где досмотрели. Сворачивается в маленький плавающий мини-плеер.

export interface TheaterOpenTarget {
  movie: Movie;
  wpartyUrl?: string | null;
  autoplayTab?: "player" | "wparty";
  startMini?: boolean;
}

const SOURCE_KIND_HINT: Record<string, string> = {
  rutube: "Rutube — официальный плеер",
  youtube: "YouTube — официальный плеер",
  vk: "VK Видео — официальный плеер",
  archive: "Internet Archive — официальный плеер",
  video: "Прямая ссылка на видеофайл",
  iframe: "Встраивание как iframe",
};

export function WatchTheater({
  target,
  statuses,
  editable,
  onClose,
  onUpdate,
  onProgress,
  onMiniChange,
  history = [],
  onRevert,
}: {
  target: TheaterOpenTarget | null;
  statuses: StatusDef[];
  editable: boolean;
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Movie>) => void;
  /** Тихая запись позиции без добавления в историю. */
  onProgress?: (id: string, patch: Partial<Movie>) => void;
  /** Мини-режим меняется: чтобы адрес /watch/<id>?mini=1 был актуален. */
  onMiniChange?: (mini: boolean) => void;
  /** История изменений этого тайтла — показывается справа внизу. */
  history?: HistoryEntry[];
  /** Вернуть старое значение из истории (кнопка «Вернуть это значение»). */
  onRevert?: (entryId: string) => void;
}) {
  const toast = useToast();
  const movie = target?.movie ?? null;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedMinuteRef = useRef<number | null>(null);
  const [tab, setTab] = useState<"player" | "wparty">("player");
  const [mini, setMini] = useState(false);
  // Панель оценки/дат/комментария справа: можно спрятать, чтобы плеер был шире.
  const [panelOpen, setPanelOpen] = useState(true);
  // Полноэкранный режим плеера: на телефоне для wparty включается сам, для
  // обычного плеера — кнопкой. Шапка, вкладки и панель оценки скрываются,
  // iframe получает весь экран.
  const [immersive, setImmersive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  // Позиция мини-плеера после перетаскивания (null — угол по умолчанию).
  const [miniPos, setMiniPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  // Идёт перетаскивание: на это время iframe не перехватывает мышь.
  const [dragging, setDragging] = useState(false);
  // Позиция и длительность ролика в плеере (для кнопок ±5 сек).
  const [playerTime, setPlayerTime] = useState(0);
  const [playerDuration, setPlayerDuration] = useState(0);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const isNarrowScreen = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 1023px)").matches;

  const toggleFullscreenApi = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
      return;
    }
    void el.requestFullscreen?.().then(() => {
      // На Android пробуем повернуть в горизонтальный режим (может быть запрещено — не критично).
      try {
        const orientation = window.screen?.orientation as
          | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
          | undefined;
        void orientation?.lock?.("landscape");
      } catch {
        // Игнорируем: блокировка ориентации не везде разрешена.
      }
    }).catch(() => {
      // Нет Fullscreen API (iOS Safari) — остаётся обычный полноэкранный режим.
    });
  };
  const [wpartyUrl, setWpartyUrl] = useState<string | null>(null);
  const [wpartyBusy, setWpartyBusy] = useState(false);
  const [wpartyError, setWpartyError] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [comment, setComment] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [season, setSeason] = useState("");
  const [episode, setEpisode] = useState("");
  const [minute, setMinute] = useState("");

  /** Окно открылось на другой тайтл. */
  const movieId = movie?.id ?? "";
  const hasHistory = history.length > 0 || Boolean(onRevert);
  // partyTriedFor не даёт запускать создание комнаты дважды подряд.
  const [partyTriedFor, setPartyTriedFor] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect -- окно открывается на другой тайтл: подтягиваем его поля */
  useEffect(() => {
    if (!movie) return;
    setPartyTriedFor("");
    const initialWparty = target?.wpartyUrl ?? movie.wpartyUrl ?? null;
    setWpartyUrl(initialWparty);
    setWpartyError("");
    const initialTab =
      target?.autoplayTab ??
      (movie.watchMode === "wparty" ? "wparty" : "player");
    setTab(initialTab);
    // На телефоне wparty открывается на весь экран: в узкой рамке (между
    // шапкой, вкладками и панелью) его интерфейсу не хватает места. Но если
    // тайтл открыли сразу в мини-плеере (?mini=1), остаёмся в мини.
    setImmersive(
      initialTab === "wparty" && !target?.startMini && isNarrowScreen(),
    );
    // Наш мини-плеер — только для обычного плеера (Rutube/видео). У wparty
    // внутри комнаты уже есть свой мини-плеер (картинка в картинке) в его
    // плеере — поэтому на вкладке wparty ours не включаем.
    setMini(Boolean(target?.startMini) && initialTab !== "wparty");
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
  }, [movieId]);

  // Если открыли wparty-вкладку, а комнаты ещё нет (или её потеряли) —
  // создаём новую и сразу сохраняем ссылку на комнату в тайтл.
  const partyKey = movie ? `${movie.id}:${tab}` : "";
  useEffect(() => {
    if (!movie) return;
    if (tab !== "wparty") return;
    if (wpartyUrl) return;
    if (partyTriedFor === partyKey) return;
    setPartyTriedFor(partyKey);
    setWpartyBusy(true);
    setWpartyError("");
    void (async () => {
      try {
        const response = await fetch("/api/wparty", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: movie.title,
            year: movie.year || null,
          }),
        });
        const data = (await response.json()) as {
          url?: string;
          error?: string;
        };
        if (!response.ok || !data.url) {
          throw new Error(data.error ?? "wparty недоступен");
        }
        setWpartyUrl(data.url);
        onUpdate(movie.id, { wpartyUrl: data.url, watchMode: "wparty" });
      } catch (cause) {
        setWpartyError(
          cause instanceof Error ? cause.message : "Не удалось открыть wparty",
        );
      } finally {
        setWpartyBusy(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, wpartyUrl, movieId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // При повороте/смене ширины экрана: на телефоне wparty — на весь экран,
  // на широком экране immersive выключается. Хуки — до раннего return.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const onChange = () =>
      setImmersive(tab === "wparty" && !mini && mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [tab, mini]);

  // Esc в полноэкранном режиме — выйти из него, а не закрывать всё окно.
  useEffect(() => {
    if (!immersive) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        if (document.fullscreenElement) void document.exitFullscreen?.();
        setImmersive(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [immersive]);

  const source = useMemo(
    () => parseWatchSource(movie?.watchUrl),
    [movie?.watchUrl],
  );

  // Rutube-плеер сам шлёт текущее время и длительность в родительскую
  // страницу. Ловим их, чтобы показывать позицию и перематывать на ±5 сек.
  useEffect(() => {
    if (tab !== "player") return;
    if (source?.kind !== "rutube") return;
    const onMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const message = parseRutubeMessage(event.data);
      if (!message) return;
      if (message.type === "player:currentTime") {
        const current = Number(message.data.currentTime ?? message.data.time);
        const duration = Number(message.data.duration);
        if (Number.isFinite(current)) setPlayerTime(current);
        if (Number.isFinite(duration) && duration > 0) setPlayerDuration(duration);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [tab, source?.kind, movieId]);

  // Перемотка на ±5 секунд: <video> двигаем напрямую, Rutube — сообщением.
  // У YouTube/VK/Archive/wparty публичной команды перемотки нет — там кнопки
  // не показываем.
  const canSeekFive = tab === "player" && (source?.kind === "video" || source?.kind === "rutube");
  const seekBy = (delta: number) => {
    if (!movie) return;
    if (source?.kind === "video" && videoRef.current) {
      const element = videoRef.current;
      const next = steppedTime(element.currentTime, delta, element.duration);
      element.currentTime = next;
      setPlayerTime(next);
      return;
    }
    if (source?.kind === "rutube" && iframeRef.current?.contentWindow) {
      // relativelySeek: положительное время — вперёд, отрицательное — назад.
      iframeRef.current.contentWindow.postMessage(
        rutubeMessage("player:relativelySeek", { time: delta }),
        "*",
      );
    }
  };

  // Перетаскивание мини-плеера за шапку. Слушаем pointermove на window:
  // иначе курсор над iframe «съедает» события и окно замирает.
  useEffect(() => {
    if (!mini) return;
    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      setDragging(true);
      const box = rootRef.current?.getBoundingClientRect();
      const width = box?.width ?? 420;
      const height = box?.height ?? 300;
      const maxX = Math.max(0, window.innerWidth - width);
      const maxY = Math.max(0, window.innerHeight - height);
      setMiniPos({
        x: Math.min(Math.max(0, drag.originX + dx), maxX),
        y: Math.min(Math.max(0, drag.originY + dy), maxY),
      });
    };
    const onUp = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [mini]);

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    // Нажатие на кнопки (свернуть/закрыть) — не перетаскивание.
    if ((event.target as HTMLElement).closest("button")) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const box = rootRef.current?.getBoundingClientRect();
    if (!box) return;
    // Захватываем указатель: иначе, когда курсор уезжает над iframe,
    // события перестают приходить и окно «застревает».
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Без pointer capture тоже работает — есть дублирующий pointer-events-none на iframe.
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: miniPos?.x ?? box.left,
      originY: miniPos?.y ?? box.top,
      moved: false,
    };
  };

  if (!movie) return null;

  const episodic = Boolean(
    movie.seasonsTotal ||
      movie.episodesTotal ||
      movie.seasonEpisodes?.length ||
      movie.type === "series" ||
      movie.type === "anime",
  );

  const parsedInt = (value: string) => {
    const number = Number(value);
    return Number.isFinite(number) && value.trim() !== ""
      ? Math.max(0, Math.floor(number))
      : null;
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
      watchMode: tab,
      wpartyUrl: wpartyUrl ?? movie.wpartyUrl ?? null,
      ...extra,
    });
  };

  const saveAndMarkWatching = () => {
    // «Продолжить позже» только сохраняет место просмотра.
    // Статус тайтла человек ставт сам — отсюда он не меняется.
    save({
      watchedAt: new Date().toISOString(),
    });
    toast("Место сохранено — тайтл в «Продолжить просмотр»");
  };

  const markWatched = () => {
    save({
      status: "watched",
      endDate: endDate || new Date().toISOString().slice(0, 10),
      watchedAt: new Date().toISOString(),
    });
    toast("Отмечено просмотренным");
  };

  // Мини-плеер: плавающее окошко поверх страницы для «Плеера» (Rutube, YouTube,
  // VK, видеофайл). Воспроизведение не сбрасывается — плеер остаётся в том же
  // месте дерева. Для wparty он не используется: у wparty есть свой мини-плеер
  // внутри его собственного плеера (наш брал бы всё iframe целиком — с шапкой и
  // чатом wparty, что человеку не нужно).
  const enterMini = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    setImmersive(false);
    setMini(true);
    onMiniChange?.(true);
  };

  const exitMini = () => {
    setMini(false);
    onMiniChange?.(false);
  };

  const changeTab = (next: "player" | "wparty") => {
    setTab(next);
    // Переход на wparty в нашем мини-режиме — разворачиваем: wparty нужна
    // полная рамка (у него своя раскладка и свой мини-плеер).
    if (next === "wparty" && mini) {
      setMini(false);
      onMiniChange?.(false);
    }
    setImmersive(next === "wparty" && isNarrowScreen());
  };

  const stage = () =>
    tab === "wparty" ? (
      wpartyUrl ? (
        <iframe
          src={wpartyUrl}
          title={`${movie.title} — совместный просмотр wparty`}
          allow="autoplay; fullscreen; clipboard-write; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
          className="h-full w-full border-0 bg-black"
        />
      ) : (
        <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 bg-black/60 px-6 text-center text-[12px] text-muted">
          {wpartyBusy ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
              Создаём комнату wparty для «{movie.title}»…
            </>
          ) : wpartyError ? (
            <>
              <p className="text-negative">{wpartyError}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPartyTriedFor("");
                  setWpartyUrl(null);
                }}
              >
                Попробовать снова
              </Button>
            </>
          ) : (
            "Комната wparty ещё не создана"
          )}
        </div>
      )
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
            (onProgress ?? onUpdate)(movie.id, {
              watchMinute: minute,
              watchedAt: new Date().toISOString(),
            });
          }}
          className="h-full w-full bg-black"
        />
      ) : (
        <iframe
          key={movie.id + source.embedUrl}
          ref={iframeRef}
          src={source.embedUrl}
          title={`${movie.title} — ${source.label}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="origin"
          className="h-full w-full border-0 bg-black"
        />
      )
    ) : (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 bg-black/60 px-6 text-center text-[12px] text-muted">
        <p>Видео для этого тайтла ещё не выбрано.</p>
        <p className="text-[10.5px] text-faint">
          Закройте окно и в карточке нажмите «Найти видео» или вставьте ссылку.
        </p>
      </div>
    );

  // Одна разметка на два режима: развёрнутый и мини-плеер. Плеер (iframe или
  // <video>) всегда в одном месте дерева, поэтому при сворачивании он не
  // перезагружается и воспроизведение не сбрасывается.
  return (
    <div
      ref={rootRef}
      className={cn(
        mini
          ? "fixed z-[90] w-[min(420px,92vw)] overflow-hidden rounded-2xl border border-line bg-surface shadow-pop"
          : "fixed inset-0 z-[80] flex flex-col bg-canvas text-ink",
      )}
      style={
        mini
          ? miniPos
            ? { left: miniPos.x, top: miniPos.y }
            : { bottom: 16, right: 16 }
          : undefined
      }
      role="dialog"
      aria-modal="true"
      aria-label={mini ? `Мини-плеер: ${movie.title}` : `Просмотр: ${movie.title}`}
    >
      {/* Верхняя полоса развёрнутого режима */}
      {!mini && !immersive && (
        <header className="flex flex-wrap items-center gap-2 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-muted transition hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
            Закрыть
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[15px] font-semibold leading-tight text-ink">
              {movie.title}
            </p>
            <p className="mt-0.5 truncate text-[10.5px] text-faint">
              {[
                movie.year || null,
                statuses.find((item) => item.id === movie.status)?.label,
                source?.label,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPanelOpen((prev) => !prev)}
              title={panelOpen ? "Скрыть панель оценки" : "Показать оценку и детали"}
              aria-label={panelOpen ? "Скрыть панель оценки" : "Показать оценку и детали"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[10.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
            >
              <Star className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {panelOpen ? "Скрыть панель" : "Оценка и детали"}
              </span>
            </button>
            {movie.watchUrl && source && (
              <a
                href={movie.watchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[10.5px] font-semibold text-muted transition hover:text-accent"
              >
                <ExternalLink className="h-3 w-3" />
                <span className="hidden sm:inline">Открыть на сайте</span>
              </a>
            )}
            {/* Мини-плеер — только для обычного плеера. У wparty свой мини-плеер
                внутри его плеера (картинка в картинке), наш брал бы всё iframe
                вместе с шапкой и чатом wparty. */}
            {tab === "player" && (
              <button
                type="button"
                onClick={enterMini}
                title="Свернуть в мини-плеер"
                aria-label="Свернуть в мини-плеер"
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[10.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">В мини-плеер</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setImmersive(true);
                toggleFullscreenApi();
              }}
              title="Во весь экран"
              aria-label="Во весь экран"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[10.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
            >
              <Maximize className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>
      )}

      {/* В полноэкранном режиме — тонкая верхняя полоса: слева «Выйти»,
          справа настоящий fullscreen телефона (он же блокирует поворот
          в ландшафт). iframe забирает всё остальное место и не перекрыт. */}
      {!mini && immersive && (
        <div className="flex shrink-0 items-center gap-1.5 border-b border-white/10 bg-black px-2 pt-[max(6px,env(safe-area-inset-top))] pb-1.5 sm:px-3">
          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen?.();
              // «Выйти» — из полноэкранного режима к оценке и датам.
              setImmersive(false);
              // На телефоне wparty в обычной рамке обрезается (ему нужно всё
              // место), поэтому выходим на вкладку «Плеер» — там обычный
              // плеер и панель оценки. Вернуться в полноэкранный wparty
              // можно одним нажатием на вкладку «wparty» сверху.
              if (tab === "wparty" && isNarrowScreen()) changeTab("player");
            }}
            title="Выйти из полноэкранного режима к оценке и датам"
            aria-label="Выйти из полноэкранного режима"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-white/90 transition hover:bg-white/15"
          >
            <Minimize className="h-3.5 w-3.5" />
            <span>Оценка и даты</span>
          </button>
          {tab === "player" && (
            <button
              type="button"
              onClick={enterMini}
              title="Свернуть в мини-плеер"
              aria-label="Свернуть в мини-плеер"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-white/90 transition hover:bg-white/15"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">В мини-плеер</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleFullscreenApi()}
            title={isFullscreen ? "Выйти из полноэкранного режима телефона" : "Полноэкранный режим телефона (и поворот в ландшафт)"}
            aria-label={isFullscreen ? "Выйти из полноэкранного режима телефона" : "Полноэкранный режим телефона"}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-white/90 transition hover:bg-white/15"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize className="h-3.5 w-3.5" />
            )}
            <span>{isFullscreen ? "Свернуть" : "Во весь экран"}</span>
          </button>
        </div>
      )}

      {/* Шапка мини-плеера: за неё можно таскать окно по экрану. */}
      {mini && (
        <div
          onPointerDown={startDrag}
          className={cn(
            "flex touch-none select-none items-center gap-2 border-b border-line bg-surface-2/70 px-3 py-2",
            dragging ? "cursor-grabbing" : "cursor-grab",
          )}
          title="Перетащить окно"
        >
          <Play className="h-3.5 w-3.5 shrink-0 text-accent" />
          <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink">
            {movie.title}
          </p>
          {movie.year ? (
            <span className="text-[10px] text-faint">{movie.year}</span>
          ) : null}
          {editable && dirty && (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
              title="Есть несохранённые изменения"
            />
          )}
          <button
            type="button"
            onClick={exitMini}
            title="Развернуть"
            aria-label="Развернуть плеер"
            className="rounded-md border border-line bg-surface p-1 text-muted transition hover:text-accent"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Закрыть"
            aria-label="Закрыть плеер"
            className="rounded-md border border-line bg-surface p-1 text-muted transition hover:text-negative"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div
        className={cn(
          mini
            ? ""
            : immersive
              ? "flex min-h-0 flex-1 flex-col overflow-hidden"
              : "flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden",
        )}
      >
        {/* Плеер/комната: на телефоне — фиксированная высота (панель оценки
            под ним, вся колонка прокручивается), на компьютере — две колонки. В мини -
            маленькое окно 16:9. В полноэкранном режиме — всё доступное место. */}
        <div
          className={cn(
            mini
              ? "aspect-video w-full overflow-hidden bg-black"
              : immersive
                ? "flex min-h-0 flex-1 flex-col overflow-hidden bg-black"
                : cn(
                    "flex shrink-0 flex-col overflow-hidden bg-black",
                    panelOpen
                      ? "h-[58dvh] min-h-[300px] lg:h-auto lg:min-h-0 lg:flex-1"
                      : "min-h-0 flex-1",
                  ),
          )}
        >
          {!mini && !immersive && (
            <div className="flex items-center gap-1.5 px-3 py-2 sm:px-4">
              <button
                type="button"
                onClick={() => changeTab("player")}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold transition sm:px-3 sm:text-[11px]",
                  tab === "player"
                    ? "bg-accent text-accent-ink"
                    : "bg-white/5 text-muted hover:bg-white/10 hover:text-ink",
                )}
              >
                <Play className="h-3.5 w-3.5" />
                Плеер
              </button>
              <button
                type="button"
                onClick={() => changeTab("wparty")}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold transition sm:px-3 sm:text-[11px]",
                  tab === "wparty"
                    ? "bg-accent text-accent-ink"
                    : "bg-white/5 text-muted hover:bg-white/10 hover:text-ink",
                )}
                title="Совместный просмотр на wparty.net"
              >
                <UsersRound className="h-3.5 w-3.5" />
                wparty
              </button>
              {tab === "wparty" && wpartyUrl && (
                <a
                  href={wpartyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto inline-flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-muted transition hover:text-accent"
                  title="Открыть в новой вкладке"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span className="hidden sm:inline">Открыть в новой вкладке</span>
                </a>
              )}
            </div>
          )}
          <div
            className={cn(
              mini
                ? "h-full w-full"
                : "min-h-0 flex-1 overflow-hidden bg-black",
              // Пока тащим окно, iframe не должен перехватывать мышь — иначе
              // pointermove теряется и мини-плеер «застревает».
              dragging && "pointer-events-none",
            )}
          >
            {stage()}
          </div>
          {mini && canSeekFive && (
            <div className="flex items-center justify-center gap-2 border-t border-line bg-surface px-2 py-1.5">
              <button
                type="button"
                onClick={() => seekBy(-5)}
                title="Назад на 5 секунд"
                aria-label="Назад на 5 секунд"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[10.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>5 сек</span>
              </button>
              <span className="text-[10px] tabular-nums text-faint">
                {formatPlayerTime(playerTime)}
                {playerDuration > 0 ? ` / ${formatPlayerTime(playerDuration)}` : ""}
              </span>
              <button
                type="button"
                onClick={() => seekBy(5)}
                title="Вперёд на 5 секунд"
                aria-label="Вперёд на 5 секунд"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[10.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
              >
                <span>5 сек</span>
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {!mini && !immersive && (
            <p className="border-t border-white/10 px-4 py-1.5 text-[9.5px] leading-relaxed text-faint">
              {tab === "wparty"
                ? "Комната создана на wparty.net (сторонний сервис, свои условия использования). Видео идёт через wparty, а не через наш сайт." +
                  (wpartyUrl ? " Ссылка на комнату: " + wpartyUrl : "")
                : source
                  ? SOURCE_KIND_HINT[source.kind] ?? ""
                  : ""}
            </p>
          )}
        </div>

        {/* Панель оценки/дат/комментария: на компьютере справа, на телефоне —
            ниже плеера (прокручивается вместе с колонкой), сворачивается кнопкой */}
        {!mini && !immersive && panelOpen && (
          <aside className="w-full shrink-0 space-y-3 border-t border-line bg-surface px-4 py-4 sm:px-5 lg:w-[340px] lg:overflow-y-auto lg:border-l lg:border-t-0">
            <div className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
                  Оценка
                </p>
                {rating !== null && editable && (
                  <button
                    type="button"
                    onClick={() => setRating(null)}
                    className="text-[9.5px] font-semibold text-faint transition hover:text-negative"
                  >
                    снять
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: 10 }, (_, index) => index + 1).map(
                  (value) => (
                    <button
                      key={value}
                      type="button"
                      disabled={!editable}
                      onClick={() =>
                        setRating((prev) => (prev === value ? null : value))
                      }
                      className={cn(
                        "h-7 w-7 rounded-md border text-[11px] font-semibold transition",
                        rating === value
                          ? "border-accent bg-accent text-accent-ink"
                          : "border-line bg-surface text-muted hover:border-accent/40 hover:text-ink",
                      )}
                    >
                      {value}
                    </button>
                  ),
                )}
              </div>
              <p className="flex items-center gap-1 text-[10px] text-muted">
                <Star className="h-3 w-3 text-accent" />
                {rating ? `${rating} из 10` : "без оценки"}
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
                Просмотр
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="flex items-center gap-1 text-[10px] text-muted">
                  <CalendarDays className="h-3 w-3" />
                  <span>начал</span>
                  <input
                    type="date"
                    value={startDate}
                    disabled={!editable}
                    onChange={(event) => setStartDate(event.target.value)}
                    className="field w-[130px] bg-surface px-2 py-1 text-[10.5px]"
                    title="Начало"
                  />
                </label>
                <label className="flex items-center gap-1 text-[10px] text-muted">
                  <span>закончил</span>
                  <input
                    type="date"
                    value={endDate}
                    disabled={!editable}
                    onChange={(event) => setEndDate(event.target.value)}
                    className="field w-[130px] bg-surface px-2 py-1 text-[10.5px]"
                    title="Конец"
                  />
                </label>
              </div>
              <label className="flex items-center gap-1.5 text-[10px] text-muted">
                <span>статус</span>
                <select
                  value={status}
                  disabled={!editable}
                  onChange={(event) => setStatus(event.target.value)}
                  className="field flex-1 bg-surface px-2 py-1 text-[10.5px]"
                >
                  {statuses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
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
                        disabled={!editable}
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
                        disabled={!editable}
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
                    disabled={!editable}
                    onChange={(event) => setMinute(event.target.value)}
                    className="field w-16 bg-surface px-1.5 py-1 text-[11px]"
                  />
                </label>
              </div>
              {progressLabel(
                {
                  watchSeason: parsedInt(season),
                  watchEpisode: parsedInt(episode),
                  watchMinute: parsedInt(minute),
                },
                episodic,
              ) && (
                <p className="text-[10px] text-muted">
                  {progressLabel(
                    {
                      watchSeason: parsedInt(season),
                      watchEpisode: parsedInt(episode),
                      watchMinute: parsedInt(minute),
                    },
                    episodic,
                  )}
                </p>
              )}
              <p className="text-[9.5px] leading-relaxed text-faint">
                Место сохраняется по кнопке «Сохранить и продолжить позже» и
                видно во вкладке «Продолжить просмотр». Для файла по прямой
                ссылке минута записывается сама.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
                Комментарий
              </p>
              <textarea
                value={comment}
                disabled={!editable}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Комментарий: что запомнилось, кому советовать?"
                rows={3}
                className="field w-full resize-y bg-surface text-[11px]"
              />
            </div>

            {editable && (
              <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                <Button
                  variant="primary"
                  size="md"
                  aria-label="Сохранить и продолжить позже"
                  data-testid="watch-save-continue"
                  onClick={saveAndMarkWatching}
                >
                  <Save className="h-3.5 w-3.5" />
                  Сохранить и продолжить позже
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  aria-label="Отметить просмотренным"
                  data-testid="watch-mark-watched"
                  onClick={markWatched}
                >
                  <Check className="h-3.5 w-3.5" />
                  Отметить просмотренным
                </Button>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  {dirty ? (
                    <span className="text-[10px] text-accent">
                      есть несохранённые изменения
                    </span>
                  ) : (
                    <span className="text-[10px] text-faint">
                      всё сохранено
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => save()}
                    disabled={!dirty}
                    className="rounded-md border border-line bg-surface px-2.5 py-1 text-[10.5px] font-semibold text-muted transition hover:text-ink disabled:opacity-40"
                  >
                    Сохранить поля
                  </button>
                </div>
              </div>
            )}

            {hasHistory && (
              <div className="space-y-1.5 rounded-xl border border-line bg-surface-2/40 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
                    История изменений
                  </p>
                  <span className="text-[10px] text-faint">{history.length}</span>
                </div>
                <HistoryPanel
                  entries={history}
                  onRevert={editable ? onRevert : undefined}
                  showField
                  limit={12}
                  emptyText="Этот тайтл ещё не меняли после добавления."
                />
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
