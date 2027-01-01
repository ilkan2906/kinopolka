"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ExternalLink,
  Loader2,
  Maximize2,
  Play,
  RefreshCw,
  Search,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { formatDuration, isFullLength, parseRutubeId } from "@/lib/rutube";
import { parseWatchSource } from "@/lib/watch-source";
import type { WatchHit } from "@/lib/watch-search";
import { isConfident } from "@/lib/watch-search";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

type SearchHit = WatchHit & {
  score: number;
  overlap: number;
  precision: number;
  startsWithTitle: boolean;
  fullLength: boolean;
  junk: boolean;
  durationMismatch: boolean;
};

const SOURCE_LABEL: Record<string, string> = {
  rutube: "Rutube",
  archive: "Internet Archive",
};

const KIND_HINT: Record<string, string> = {
  rutube: "Rutube — официальный плеер",
  youtube: "YouTube — официальный плеер",
  vk: "VK Видео — официальный плеер",
  archive:
    "Internet Archive — официальный плеер (общественное достояние)",
  video: "Прямая ссылка на видеофайл",
  iframe: "Встраивание как iframe: сайт должен разрешать показ в рамке",
};

// «минут» → «2 ч 49 мин» для предупреждения о хронометраже.
function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours <= 0) return `${minutes} мин`;
  return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`;
}

// «Смотреть» в карточке тайтла. Если ссылка ещё не сохранена — сайт сам ищет
// ролик по названию и году (Rutube + Internet Archive) и сразу показывает
// плеер; если уверенного совпадения нет — предлагает выбрать из найденного.
export function WatchPlayer({
  movieId,
  watchUrl,
  title,
  year,
  editable,
  onSave,
  onOpenTheater,
  durationMin,
  className,
}: {
  movieId: string;
  watchUrl: string | null | undefined;
  title: string;
  year?: number;
  editable: boolean;
  onSave: (patch: { watchUrl: string | null }) => void;
  /** Открыть большое окно просмотра (театр). Без него всё работает прямо в карточке. */
  onOpenTheater?: (options?: {
    wpartyUrl?: string;
    autoplayTab?: "player" | "wparty";
  }) => void;
  /** Хронометраж тайтла в минутах: помогает выбрать полный фильм, а не обзор. */
  durationMin?: number | null;
  className?: string;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [autoMiss, setAutoMiss] = useState(false);
  // iframe wparty.net — совместный просмотр в стороннем сервисе.
  const [party, setParty] = useState<{ url: string } | null>(null);
  const [partyHint, setPartyHint] = useState("");
  const [partyBusy, setPartyBusy] = useState(false);
  const [partyError, setPartyError] = useState("");
  const openParty = async () => {
    setPartyError("");
    setPartyHint("");
    setPartyBusy(true);
    try {
      // Название и год уходят на сервер: wparty сам найдёт тайтл в своём
      // поиске и откроет комнату сразу с ним (параметр ?kp=).
      const response = await fetch("/api/wparty", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, year: year || null }),
      });
      const data = (await response.json()) as {
        url?: string;
        error?: string;
        matched?: boolean;
      };
      if (!response.ok || !data.url) {
        throw new Error(data.error ?? "wparty недоступен");
      }
      if (onOpenTheater) {
        // Владелец карточки сам решит, как открыть wparty (у нас — большое окно).
        onOpenTheater({ wpartyUrl: data.url, autoplayTab: "wparty" });
        return;
      }
      setParty({ url: data.url });
      setPartyHint(data.matched ? "" : "wparty не нашёл это название — выберите вручную");
    } catch (cause) {
      setPartyError(
        cause instanceof Error ? cause.message : "Не удалось открыть wparty",
      );
    } finally {
      setPartyBusy(false);
    }
  };
  const [query, setQuery] = useState(year ? `${title} ${year}` : title);
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");
  const autoTried = useRef("");
  // Найденное автоматически показываем сразу (только уверенное совпадение).
  const [autoHit, setAutoHit] = useState<SearchHit | null>(null);
  // Сохранённая ссылка Rutube может вести на обрывок/трейлер (так бывало,
  // когда автопоиск ещё не проверял длительность). Проверяем её один раз
  // через /api/rutube?id=… и честно предупреждаем, если это не фильм.
  // Ключ (id + хронометраж) не даёт старому результату прилипнуть к другой ссылке.
  const savedRutubeId = parseRutubeId(watchUrl);
  const shortKey = savedRutubeId && durationMin ? `${savedRutubeId}:${durationMin}` : "";
  const [shortInfo, setShortInfo] = useState<{
    key: string;
    title: string;
    durationSec: number | null;
  } | null>(null);
  const savedShort = shortInfo && shortInfo.key === shortKey ? shortInfo : null;
  // Кандидат на замену короткого ролика полным фильмом (ищется один раз).
  const [replacement, setReplacement] = useState<{
    key: string;
    hit: SearchHit;
  } | null>(null);
  const replacementHit =
    replacement && replacement.key === shortKey ? replacement.hit : null;
  useEffect(() => {
    if (!savedRutubeId || !durationMin || durationMin <= 0) return;
    const key = `${savedRutubeId}:${durationMin}`;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/rutube?id=${savedRutubeId}`);
        if (!response.ok) return;
        const data = (await response.json()) as {
          title?: string;
          durationSec?: number | null;
        };
        if (cancelled) return;
        const sec = data.durationSec ?? null;
        // Полноценным считаем ролик не короче половины хронометража
        // (сериал в одной серии — короче, поэтому запас большой).
        if (!sec || sec >= durationMin * 60 * 0.5) {
          setShortInfo(null);
          return;
        }
        setShortInfo({ key, title: data.title ?? "", durationSec: sec });
        // Сразу ищем полноценную замену — с тем же хронометражем.
        const searchResponse = await fetch(
          `/api/video-search?q=${encodeURIComponent(title)}${year ? `&year=${year}` : ""}&duration=${durationMin}`,
        );
        if (!searchResponse.ok) return;
        const searchData = (await searchResponse.json()) as {
          hits?: SearchHit[];
          best?: SearchHit | null;
        };
        if (cancelled) return;
        const top = searchData.best ?? null;
        if (top && isConfident(top) && top.id !== savedRutubeId) {
          setReplacement({ key, hit: top });
        }
      } catch {
        // Проверка не критична — плеер всё равно показываем.
      }
    })();
    return () => {
      cancelled = true;
    };
    // title/year участвуют только в поиске замены, перезапуск от них не нужен.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedRutubeId, durationMin]);
  const autoUrl = autoHit
    ? autoHit.source === "rutube"
      ? `https://rutube.ru/video/${autoHit.id}/`
      : `https://archive.org/details/${encodeURIComponent(autoHit.id)}`
    : null;
  const effectiveSource = useMemo(
    () => parseWatchSource(watchUrl) ?? parseWatchSource(autoUrl),
    [watchUrl, autoUrl],
  );

  const runSearch = async (silent = false) => {
    const q = query.trim();
    if (q.length < 2) {
      setError("Введите название тайтла");
      return;
    }
    setBusy(true);
    setError("");
    if (!silent) setHits(null);
    try {
      const response = await fetch(
        `/api/video-search?q=${encodeURIComponent(q)}${year ? `&year=${year}` : ""}${durationMin ? `&duration=${durationMin}` : ""}`,
      );
      const data = (await response.json()) as {
        hits?: SearchHit[];
        best?: SearchHit | null;
        error?: string;
      };
      if (!response.ok || data.error) {
        setError(data.error ?? "Поиск недоступен");
        return;
      }
      const found = data.hits ?? [];
      setHits(found);
      // В карточку сразу встаёт только уверенное совпадение (совпало
      // название, высокая оценка). Если совпало одно слово из двух или
      // только год — открываем список на выбор, а не чужой ролик.
      const top = data.best ?? null;
      if (!watchUrl && top && isConfident(top)) {
        setAutoHit(top);
        // Владелец листа — запоминаем сразу, чтобы не искать при каждом заходе.
        if (editable) {
          const parsed = parseWatchSource(
            top.source === "rutube"
              ? `https://rutube.ru/video/${top.id}/`
              : `https://archive.org/details/${encodeURIComponent(top.id)}`,
          );
          if (parsed) onSave({ watchUrl: parsed.url });
        }
      } else if (!watchUrl && editable) {
        // Ссылки нет, а уверенного совпадения нет — раскрываем список,
        // чтобы человек выбрал сам или вставил ссылку.
        setSearchOpen(true);
        setAutoMiss(true);
      }
    } catch {
      setError("Не удалось связаться с сервером");
    } finally {
      setBusy(false);
    }
  };

  // Автопоиск при открытии карточки, если ссылки ещё нет. Один раз на тайтл.
  useEffect(() => {
    if (watchUrl) return;
    if (title.trim().length < 2) return;
    if (autoTried.current === movieId) return;
    autoTried.current = movieId;
    void runSearch(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movieId, watchUrl, title]);

  const saveLink = () => {
    const parsed = parseWatchSource(link);
    if (!parsed) {
      setLinkError(
        "Нужна ссылка: rutube.ru, youtube.com, youtu.be, vk.com/video…, archive.org/details/… или прямая на .mp4/.m3u8",
      );
      return;
    }
    setLinkError("");
    onSave({ watchUrl: parsed.url });
    setLink("");
    setSearchOpen(false);
  };

  const pickHit = (hit: SearchHit) => {
    const parsed = parseWatchSource(
      hit.source === "rutube"
        ? `https://rutube.ru/video/${hit.id}/`
        : `https://archive.org/details/${encodeURIComponent(hit.id)}`,
    );
    if (!parsed) return;
    onSave({ watchUrl: parsed.url });
    setSearchOpen(false);
  };

  return (
    <section
      className={cn(
        "rounded-xl border border-line bg-surface-2/50 p-3.5",
        className,
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Play className="h-3.5 w-3.5 text-accent" />
        <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
          Смотреть
        </h3>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {editable && (
            <button
              type="button"
              onClick={() => {
                if (!searchOpen && hits === null) void runSearch();
                setSearchOpen((prev) => !prev);
                setError("");
              }}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[10px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
            >
              {searchOpen ? (
                <>
                  <X className="h-3 w-3" />
                  Свернуть
                </>
              ) : (
                <>
                  <Search className="h-3 w-3" />
                  {effectiveSource ? "Другой источник" : "Найти видео"}
                </>
              )}
            </button>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => void runSearch()}
              disabled={busy}
              title="Искать заново"
              aria-label="Искать заново"
              className="rounded-md border border-line bg-surface p-1 text-faint transition hover:text-accent disabled:opacity-50"
            >
              <RefreshCw className={busy ? "h-3 w-3 animate-spin" : "h-3 w-3"} />
            </button>
          )}
          {autoHit && !watchUrl && editable && (
            <button
              type="button"
              onClick={() => {
                const parsed = parseWatchSource(autoUrl ?? "");
                if (parsed) onSave({ watchUrl: parsed.url });
              }}
              className="rounded-md border border-accent/40 bg-accent-soft px-2 py-1 text-[10px] font-semibold text-accent transition hover:bg-accent hover:text-accent-ink"
            >
              Запомнить
            </button>
          )}
          {onOpenTheater && (effectiveSource || party) && (
            <button
              type="button"
              onClick={() =>
                onOpenTheater(
                  party
                    ? { wpartyUrl: party.url, autoplayTab: "wparty" }
                    : undefined,
                )
              }
              className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-soft px-2 py-1 text-[10px] font-semibold text-accent transition hover:bg-accent hover:text-accent-ink"
              title="Открыть большое окно просмотра"
            >
              <Maximize2 className="h-3 w-3" />
              Во всё окно
            </button>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => void openParty()}
              disabled={partyBusy}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[10px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent disabled:opacity-50"
              title="Открыть совместный просмотр на wparty.net"
            >
              {partyBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <UsersRound className="h-3 w-3" />
              )}
              wparty
            </button>
          )}
          {effectiveSource && editable && (
            <button
              type="button"
              onClick={() => onSave({ watchUrl: null })}
              title="Убрать видео"
              aria-label="Убрать видео"
              className="rounded-md border border-line bg-surface p-1 text-faint transition hover:text-negative"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {autoHit && !watchUrl && !editable && (
        <p className="mb-1.5 text-[9.5px] text-faint">
          Видео подобрано автоматически, но не сохранено в карточке — владелец
          листа может закрепить его кнопкой «Запомнить».
        </p>
      )}

      {effectiveSource ? (
        <>
          {effectiveSource.kind === "video" ? (
            // Прямая ссылка на видеофайл: обычный <video>.
            <video
              key={movieId + effectiveSource.embedUrl}
              src={effectiveSource.embedUrl}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full rounded-lg border border-line bg-black"
            />
          ) : (
            <div className="aspect-video overflow-hidden rounded-lg border border-line bg-black">
              <iframe
                key={movieId + effectiveSource.embedUrl}
                src={effectiveSource.embedUrl}
                title={`${title} — ${effectiveSource.label}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="origin"
                className="h-full w-full"
              />
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9.5px] text-faint">
            <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-semibold text-muted">
              {effectiveSource.label}
            </span>
            <a
              href={effectiveSource.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-muted transition hover:text-accent"
            >
              <ExternalLink className="h-2.5 w-2.5" />
              Открыть на сайте
            </a>
            <span>{KIND_HINT[effectiveSource.kind] ?? ""}</span>
          </div>
          {savedShort && (
            <div className="mt-2 rounded-lg border border-negative/40 bg-negative/5 px-2.5 py-2 text-[10px] leading-relaxed">
              <p className="font-semibold text-negative">
                Это не полный фильм: ролик длится всего {formatDuration(savedShort.durationSec)}
                {durationMin ? ` при хронометраже тайтла ${formatMinutes(durationMin)}` : ""}.
              </p>
              {savedShort.title && (
                <p className="mt-0.5 text-muted">Найдено на Rutube: «{savedShort.title}»</p>
              )}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {editable && replacementHit && (
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = parseWatchSource(
                        replacementHit.source === "rutube"
                          ? `https://rutube.ru/video/${replacementHit.id}/`
                          : `https://archive.org/details/${encodeURIComponent(replacementHit.id)}`,
                      );
                      if (!parsed) return;
                      setReplacement(null);
                      setShortInfo(null);
                      onSave({ watchUrl: parsed.url });
                    }}
                    className="rounded-md border border-accent/40 bg-accent-soft px-2 py-1 text-[10px] font-semibold text-accent transition hover:bg-accent hover:text-accent-ink"
                  >
                    Заменить на полный фильм
                  </button>
                )}
                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      setShortInfo(null);
                      setReplacement(null);
                      onSave({ watchUrl: null });
                      setHits(null);
                      setSearchOpen(true);
                      void runSearch(true);
                    }}
                    className="rounded-md border border-line bg-surface px-2 py-1 text-[10px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
                  >
                    Найти полный фильм
                  </button>
                )}
              </div>
              {editable && replacementHit && (
                <p className="mt-1 text-[9.5px] text-muted">
                  Найден полноценный вариант: «{replacementHit.title}» ({formatDuration(replacementHit.durationSec)}).
                </p>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center">
          {busy ? (
            <span className="inline-flex items-center gap-1.5 text-[10.5px] text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
              Ищем «{title}» на Rutube и в Internet Archive…
            </span>
          ) : (
            <p className="text-[10.5px] leading-relaxed text-muted">
              {autoMiss && editable
                ? hits && hits.length > 0
                  ? `Полного фильма «${title}» на Rutube и в Internet Archive не нашлось — только трейлеры и короткие ролики. Выберите подходящий ролик из списка ниже или вставьте ссылку вручную.`
                  : `«${title}» не нашёлся на Rutube и в Internet Archive. Вставьте ссылку вручную или попробуйте другое название в поиске.`
                : editable
                  ? "Видео пока не найдено. Нажмите «Найти видео» — поищем на Rutube и в Internet Archive, — или вставьте ссылку сами."
                  : "Видео пока не добавлено."}
            </p>
          )}
        </div>
      )}

      {party && (
        <div className="mt-3 space-y-1.5 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold text-muted">
              Совместный просмотр wparty
            </span>
            <a
              href={party.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent hover:underline"
            >
              <ExternalLink className="h-3 w-3" />
              Открыть в новой вкладке
            </a>
            <button
              type="button"
              onClick={() => setParty(null)}
              className="ml-auto text-[10px] text-faint hover:text-ink"
            >
              Закрыть
            </button>
          </div>
          <div className="aspect-video overflow-hidden rounded-lg border border-line bg-black">
            <iframe
              src={party.url}
              title={`${title} — совместный просмотр wparty`}
              allow="autoplay; fullscreen; clipboard-write; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="origin"
              className="h-full w-full"
            />
          </div>
          {partyHint && (
            <p className="text-[9.5px] text-negative">{partyHint}</p>
          )}
          <p className="text-[9px] leading-relaxed text-faint">
            Комната создана на wparty.net (сторонний сервис, свои условия
            использования). Видео идёт через wparty, а не через наш сайт.
          </p>
        </div>
      )}
      {partyError && (
        <p className="mt-2 text-[10px] text-negative">{partyError}</p>
      )}

      {editable && searchOpen && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div className="flex gap-1.5">
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void runSearch();
                }
              }}
              placeholder="Название для поиска"
              className="field flex-1 bg-surface text-[11px]"
            />
            <Button size="sm" variant="outline" onClick={() => void runSearch()} disabled={busy}>
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Найти
            </Button>
          </div>
          {error && <p className="text-[10px] text-negative">{error}</p>}
          {busy && (
            <p className="flex items-center gap-1.5 text-[10px] text-faint">
              <Loader2 className="h-3 w-3 animate-spin" />
              Ищем на Rutube и в Internet Archive…
            </p>
          )}
          {hits && hits.length === 0 && !busy && (
            <p className="rounded-lg border border-dashed border-line px-3 py-3 text-center text-[10.5px] text-faint">
              Ничего не нашлось. Проверьте название или вставьте ссылку вручную.
            </p>
          )}
          {hits && hits.length > 0 && (
            <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {hits.map((hit) => (
                <button
                  key={`${hit.source}:${hit.id}`}
                  type="button"
                  onClick={() => pickHit(hit)}
                  className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-left transition hover:border-accent/40 hover:bg-surface-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- миниатюра с площадки */}
                  <img
                    src={hit.thumbnail}
                    alt=""
                    loading="lazy"
                    className="h-10 w-16 shrink-0 rounded object-cover"
                    onError={(event) => {
                      event.currentTarget.style.visibility = "hidden";
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 block text-[11px] font-medium text-ink">
                      {hit.title}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[9.5px] text-faint">
                      <span className="rounded bg-surface-2 px-1 font-semibold text-muted">
                        {SOURCE_LABEL[hit.source]}
                      </span>
                      {hit.year ? <span>{hit.year}</span> : null}
                      {isFullLength(hit.durationSec) ? (
                        <span className="font-semibold text-positive">
                          полный · {formatDuration(hit.durationSec)}
                        </span>
                      ) : hit.durationSec ? (
                        <span>короткий · {formatDuration(hit.durationSec)}</span>
                      ) : null}
                      {hit.author ? <span className="line-clamp-1 max-w-[9rem]">{hit.author}</span> : null}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-1.5">
            <input
              value={link}
              onChange={(event) => {
                setLink(event.target.value);
                setLinkError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  saveLink();
                }
              }}
              placeholder="Ссылка: Rutube, YouTube, VK Видео, archive.org, .mp4…"
              className="field flex-1 bg-surface text-[11px]"
            />
            <Button size="sm" variant="outline" onClick={saveLink}>
              Вставить
            </Button>
          </div>
          {linkError && (
            <p className="text-[9.5px] text-negative">{linkError}</p>
          )}
          {parseRutubeId(link) && (
            <p className="text-[9.5px] text-faint">
              Похоже на ссылку Rutube — будет встроен официальный плеер.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
