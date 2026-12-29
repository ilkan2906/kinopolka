"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ExternalLink,
  Loader2,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatDuration, isFullLength, parseRutubeId } from "@/lib/rutube";
import { parseWatchSource } from "@/lib/watch-source";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

interface RutubeHit {
  id: string;
  title: string;
  durationSec: number | null;
  author: string;
  year: number | null;
}

const KIND_HINT: Record<string, string> = {
  rutube: "Rutube — официальный плеер",
  youtube: "YouTube — официальный плеер",
  vk: "VK Видео — официальный плеер",
  video: "Прямая ссылка на видеофайл",
  iframe: "Встраивание как iframe: сайт должен разрешать показ в рамке",
};

// «Смотреть» в карточке тайтла: любая ссылка — Rutube, YouTube, VK Видео,
// прямая ссылка на файл или произвольный адрес (iframe). Всё хранится в
// movies.watch_url, поэтому ролик доступен и друзьям с доступом к листу.
export function WatchPlayer({
  movieId,
  watchUrl,
  title,
  year,
  editable,
  onSave,
  className,
}: {
  movieId: string;
  watchUrl: string | null | undefined;
  title: string;
  year?: number;
  editable: boolean;
  onSave: (patch: { watchUrl: string | null }) => void;
  className?: string;
}) {
  const source = useMemo(() => parseWatchSource(watchUrl), [watchUrl]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState(year ? `${title} ${year}` : title);
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<RutubeHit[] | null>(null);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");

  const runSearch = async () => {
    const q = query.trim();
    if (q.length < 2) {
      setError("Введите название тайтла");
      return;
    }
    setBusy(true);
    setError("");
    setHits(null);
    try {
      const response = await fetch(
        `/api/rutube?q=${encodeURIComponent(q)}${year ? `&year=${year}` : ""}`,
      );
      const data = (await response.json()) as {
        hits?: RutubeHit[];
        error?: string;
      };
      if (!response.ok || data.error) {
        setError(data.error ?? "Поиск на Rutube недоступен");
        return;
      }
      setHits(data.hits ?? []);
    } catch {
      setError("Не удалось связаться с сервером");
    } finally {
      setBusy(false);
    }
  };

  const saveLink = () => {
    const parsed = parseWatchSource(link);
    if (!parsed) {
      setLinkError(
        "Нужна ссылка: rutube.ru, youtube.com, youtu.be, vk.com/video… или прямая на .mp4/.m3u8",
      );
      return;
    }
    setLinkError("");
    onSave({ watchUrl: parsed.url });
    setLink("");
    setSearchOpen(false);
  };

  const pickHit = (hit: RutubeHit) => {
    onSave({ watchUrl: `https://rutube.ru/video/${hit.id}/` });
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
                  {source ? "Другой источник" : "Найти в Rutube"}
                </>
              )}
            </button>
          )}
          {source && editable && (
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

      {source ? (
        <>
          {source.kind === "video" ? (
            // Прямая ссылка на видеофайл: обычный <video>.
            <video
              key={movieId + source.embedUrl}
              src={source.embedUrl}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full rounded-lg border border-line bg-black"
            />
          ) : (
            <div className="aspect-video overflow-hidden rounded-lg border border-line bg-black">
              <iframe
                key={movieId + source.embedUrl}
                src={source.embedUrl}
                title={`${title} — ${source.label}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full"
              />
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[9.5px] text-faint">
            <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-semibold text-muted">
              {source.label}
            </span>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-muted transition hover:text-accent"
            >
              <ExternalLink className="h-2.5 w-2.5" />
              Открыть на сайте
            </a>
            <span>{KIND_HINT[source.kind] ?? ""}</span>
          </div>
        </>
      ) : (
        <p className="text-[10px] leading-relaxed text-faint">
          {editable
            ? "Ссылка ещё не добавлена. Вставьте ссылку на Rutube, YouTube, VK Видео, прямую ссылку на видеофайл или просто нажмите «Найти в Rutube»."
            : "Ссылка ещё не добавлена."}
        </p>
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
              placeholder="Название для поиска на Rutube"
              className="field flex-1 bg-surface text-[11px]"
            />
            <Button
              size="sm"
              variant="primary"
              onClick={() => void runSearch()}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Search className="h-3 w-3" />
              )}
              Найти
            </Button>
          </div>

          {error && <p className="text-[9.5px] text-negative">{error}</p>}

          {busy && (
            <p className="flex items-center gap-1.5 text-[10px] text-faint">
              <Loader2 className="h-3 w-3 animate-spin" />
              Ищем на Rutube…
            </p>
          )}

          {hits && hits.length === 0 && (
            <p className="text-[10px] text-faint">
              На Rutube ничего не нашлось. Вставьте ссылку с другой площадки.
            </p>
          )}

          {hits && hits.length > 0 && (
            <div className="max-h-[220px] space-y-1 overflow-y-auto pr-1">
              {hits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => pickHit(hit)}
                  className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-left transition hover:border-accent/40"
                >
                  <Play className="h-3 w-3 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10.5px] font-semibold text-ink">
                      {hit.title}
                    </span>
                    <span className="block truncate text-[9.5px] text-faint">
                      {[
                        hit.year ? String(hit.year) : "",
                        formatDuration(hit.durationSec),
                        isFullLength(hit.durationSec) ? "полный" : "короткий",
                        hit.author,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronDown className="h-3 w-3 shrink-0 rotate-[-90deg] text-faint" />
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
              placeholder="Ссылка: Rutube, YouTube, VK Видео, .mp4…"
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
