"use client";

import { useState } from "react";
import {
  Check,
  CloudOff,
  CloudUpload,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import type { PendingItem } from "@/lib/store-types";
import type { MovieDraft } from "@/lib/types";
import type { TmdbDetails, TmdbSearchItem } from "@/lib/tmdb";
import { plural, relativeTime } from "@/lib/utils";
import { Badge, Button, Modal, useToast } from "./ui";

// Список того, что не ушло в облако, пока не было интернета. Здесь же можно
// сверить тайтл с TMDb: постер и поля подтянутся, а статус и заметки останутся.
export function SyncModal({
  open,
  onClose,
  items,
  syncing,
  isOnline,
  onSyncAll,
  onDiscard,
  onApplyDraft,
}: {
  open: boolean;
  onClose: () => void;
  items: PendingItem[];
  syncing: boolean;
  isOnline: boolean;
  onSyncAll: () => void;
  onDiscard: (id: string) => void;
  onApplyDraft: (id: string, draft: MovieDraft) => void;
}) {
  const toast = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbSearchItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);

  const startMatch = (item: PendingItem) => {
    setOpenId((prev) => (prev === item.id ? null : item.id));
    setQuery(item.draft?.title ?? "");
    setResults(null);
  };

  const search = async () => {
    const clean = query.trim();
    if (!clean) return;
    setSearching(true);
    try {
      const response = await fetch(`/api/tmdb?q=${encodeURIComponent(clean)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
      setResults((data.items ?? []) as TmdbSearchItem[]);
    } catch (event) {
      toast(
        event instanceof Error ? event.message : "Поиск в TMDb не сработал",
        "error",
      );
    } finally {
      setSearching(false);
    }
  };

  const applyMatch = async (item: PendingItem, hit: TmdbSearchItem) => {
    if (!item.draft) return;
    setApplying(item.id);
    try {
      const response = await fetch(
        `/api/tmdb?kind=${hit.kind}&id=${hit.tmdbId}`,
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
      const details = data.item as TmdbDetails;
      onApplyDraft(item.id, {
        ...item.draft,
        title: details.title,
        originalTitle: details.originalTitle,
        type: details.type,
        year: details.year,
        genres: details.genres,
        country: details.country,
        description: details.overview,
        posterUrl: details.posterUrl,
        directors: details.directors,
        actors: details.actors,
        ageRating: details.ageRating,
        durationMin: details.durationMin,
        seasonsTotal: details.seasonsTotal,
        episodesTotal: details.episodesTotal,
        episodeDurationMin: details.episodeDurationMin,
      });
      toast("Тайтл сопоставлен с TMDb");
      setOpenId(null);
      setResults(null);
    } catch (event) {
      toast(
        event instanceof Error ? event.message : "Не удалось получить данные",
        "error",
      );
    } finally {
      setApplying(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Очередь синхронизации"
      description="Эти изменения сделаны без интернета и ещё не попали в облако. Можно сверить тайтлы с TMDb, убрать лишнее или отправить всё сразу."
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[9.5px] text-faint">
            {isOnline ? (
              <>
                <CloudUpload className="h-3 w-3 text-positive" /> интернет есть —
                можно отправлять
              </>
            ) : (
              <>
                <CloudOff className="h-3 w-3 text-[#e8b45a]" /> сети нет — очередь
                сохранится
              </>
            )}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={onClose}>
              Закрыть
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!isOnline || syncing || items.length === 0}
              onClick={onSyncAll}
            >
              {syncing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {syncing
                ? "Отправляем…"
                : `Отправить ${items.length} ${plural(
                    items.length,
                    "изменение",
                    "изменения",
                    "изменений",
                  )}`}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-2 px-5 py-4 sm:px-6">
        {items.length === 0 && (
          <div className="rounded-xl border border-dashed border-line bg-surface-2/40 px-4 py-8 text-center">
            <Check className="mx-auto mb-2 h-5 w-5 text-positive" />
            <p className="text-[11.5px] font-semibold text-ink">
              Всё синхронизировано
            </p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
              Неотправленных изменений нет. Если что-то добавите без интернета,
              оно появится здесь.
            </p>
          </div>
        )}

        {items.map((item) => {
          const expanded = openId === item.id;
          const title =
            item.draft?.title ??
            (item.kind === "delete" ? "Удаление тайтла" : "Правка тайтла");
          return (
            <div
              key={item.id}
              className="rounded-xl border border-line bg-surface-2/40"
            >
              <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-ink">
                    {title}
                  </span>
                  <span className="mt-0.5 block text-[9.5px] text-faint">
                    {item.kind === "add"
                      ? `новый тайтл · ${relativeTime(item.at)}`
                      : item.kind === "update"
                        ? `изменение · ${relativeTime(item.at)}`
                        : `удаление · ${relativeTime(item.at)}`}
                  </span>
                </span>
                <Badge tone={item.kind === "delete" ? "negative" : "neutral"}>
                  {item.kind === "add"
                    ? "добавление"
                    : item.kind === "update"
                      ? "правка"
                      : "удаление"}
                </Badge>
                {item.kind === "add" && item.draft && (
                  <button
                    type="button"
                    onClick={() => startMatch(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[9.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
                  >
                    <Search className="h-3 w-3" />
                    {expanded ? "Свернуть" : "Найти в TMDb"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDiscard(item.id)}
                  title="Убрать из очереди. Для добавленного тайтла он будет удалён с полки."
                  className="rounded-lg p-1.5 text-faint transition hover:bg-negative/10 hover:text-negative"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {expanded && item.draft && (
                <div className="space-y-2 border-t border-line px-3 py-2.5">
                  <div className="flex gap-1.5">
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") void search();
                      }}
                      placeholder="Название для поиска"
                      className="field min-w-0 flex-1 text-[11.5px]"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={searching}
                      onClick={() => void search()}
                    >
                      {searching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Search className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                  {results && results.length === 0 && (
                    <p className="text-[10px] text-faint">
                      Ничего не нашлось. Попробуйте оригинальное название.
                    </p>
                  )}
                  <div className="max-h-[220px] space-y-1 overflow-y-auto">
                    {(results ?? []).map((hit) => (
                      <button
                        key={hit.key}
                        type="button"
                        disabled={applying === item.id}
                        onClick={() => void applyMatch(item, hit)}
                        className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-left transition hover:border-accent/40"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11px] font-semibold text-ink">
                            {hit.title}
                          </span>
                          <span className="block text-[9px] text-faint">
                            {hit.year || "—"} ·{" "}
                            {hit.kind === "tv" ? "сериал" : "фильм"}
                          </span>
                        </span>
                        {applying === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                        ) : (
                          <Check className="h-3.5 w-3.5 text-accent" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        <p className="px-1 text-[9.5px] leading-relaxed text-faint">
          Удаление из очереди не удаляет тайтл из облака, если он уже был
          отправлен. У добавленных без сети тайтлов удаление убирает их и с
          полки.
        </p>
      </div>
    </Modal>
  );
}
