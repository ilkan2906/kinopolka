"use client";

import { useState } from "react";
import {
  ExternalLink,
  Loader2,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  formatDuration,
  isFullLength,
  parseRutubeId,
  rutubeEmbedUrl,
} from "@/lib/rutube";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

interface RutubeHit {
  id: string;
  title: string;
  durationSec: number | null;
  author: string;
  year: number | null;
}

// Видео с Rutube прямо в карточке тайтла. Ссылка хранится в movies.rutube_id,
// поэтому ролик находится в один клик и у друзей, у которых открыт доступ.
export function RutubePlayer({
  movieId,
  rutubeId,
  title,
  year,
  editable,
  onSave,
  className,
}: {
  movieId: string;
  rutubeId: string | null | undefined;
  title: string;
  year?: number;
  editable: boolean;
  onSave: (patch: { rutubeId: string | null }) => void;
  className?: string;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState(year ? `${title} ${year}` : title);
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<RutubeHit[] | null>(null);
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState("");

  const embedUrl = rutubeEmbedUrl(rutubeId);
  const cleanId = parseRutubeId(rutubeId);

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

  const saveManual = () => {
    const id = parseRutubeId(manual);
    if (!id) {
      setManualError("Нужна ссылка rutube.ru/video/… или 32-символьный id");
      return;
    }
    setManualError("");
    onSave({ rutubeId: id });
    setManual("");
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
          Смотреть на Rutube
        </h3>
        <div className="ml-auto flex items-center gap-1.5">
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
                  {cleanId ? "Найти другой" : "Найти в Rutube"}
                </>
              )}
            </button>
          )}
          {cleanId && editable && (
            <button
              type="button"
              onClick={() => onSave({ rutubeId: null })}
              title="Убрать ролик"
              aria-label="Убрать ролик"
              className="rounded-md border border-line bg-surface p-1 text-faint transition hover:text-negative"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {embedUrl ? (
        <div className="aspect-video overflow-hidden rounded-lg border border-line bg-black">
          <iframe
            key={movieId + cleanId}
            src={embedUrl}
            title={`${title} — Rutube`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            className="h-full w-full"
          />
        </div>
      ) : (
        <p className="text-[10px] leading-relaxed text-faint">
          {editable
            ? "Ролик ещё не выбран. Нажмите «Найти в Rutube» — сайт поищет фильм или сериал и встроит плеер."
            : "Ролик ещё не выбран."}
        </p>
      )}

      {cleanId && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[9.5px] text-faint">
          <a
            href={`https://rutube.ru/video/${cleanId}/`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-muted transition hover:text-accent"
          >
            <ExternalLink className="h-2.5 w-2.5" />
            Открыть на Rutube
          </a>
        </div>
      )}

      {editable && searchOpen && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div className="flex gap-1.5">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void runSearch();
                }
              }}
              placeholder="Название фильма или сериала"
              className="field flex-1 bg-surface text-[11.5px]"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void runSearch()}
            >
              {busy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Search className="h-3 w-3" />
              )}
              Найти
            </Button>
          </div>

          {error && (
            <p className="text-[9.5px] leading-relaxed text-negative">{error}</p>
          )}

          {hits && hits.length === 0 && (
            <p className="text-[9.5px] leading-relaxed text-faint">
              Ничего не нашлось. Можно вставить ссылку на ролик вручную ниже.
            </p>
          )}

          {hits && hits.length > 0 && (
            <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
              {hits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => {
                    onSave({ rutubeId: hit.id });
                    setSearchOpen(false);
                  }}
                  className="flex w-full items-start gap-2 rounded-lg border border-line bg-surface px-2.5 py-2 text-left transition hover:border-accent/50 hover:bg-surface-2"
                >
                  <span
                    className={cn(
                      "mt-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold",
                      isFullLength(hit.durationSec)
                        ? "bg-accent-soft text-accent"
                        : "bg-surface-3 text-faint",
                    )}
                  >
                    {isFullLength(hit.durationSec) ? "полный" : "короткий"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] font-semibold text-ink">
                      {hit.title}
                    </span>
                    <span className="block truncate text-[9.5px] text-faint">
                      {[
                        hit.year ? String(hit.year) : "",
                        formatDuration(hit.durationSec),
                        hit.author,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-1.5">
            <input
              value={manual}
              onChange={(event) => {
                setManual(event.target.value);
                setManualError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  saveManual();
                }
              }}
              placeholder="Или ссылка rutube.ru/video/…"
              className="field flex-1 bg-surface text-[11px]"
            />
            <Button size="sm" variant="outline" onClick={saveManual}>
              Вставить
            </Button>
          </div>
          {manualError && (
            <p className="text-[9.5px] text-negative">{manualError}</p>
          )}
        </div>
      )}
    </section>
  );
}
