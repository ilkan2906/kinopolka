"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import type { ListDef, Movie, TypeDef } from "@/lib/types";
import { matchesSmartQuery, plural, typeLabel } from "@/lib/utils";
import { Poster } from "./poster";
import { Badge, Button, Modal } from "./ui";

export function ListPickerModal({
  open,
  list,
  movies,
  customTypes,
  onClose,
  onAdd,
  onCreateNew,
}: {
  open: boolean;
  list: ListDef | null;
  movies: Movie[];
  customTypes: TypeDef[];
  onClose: () => void;
  onAdd: (ids: string[]) => void;
  onCreateNew: () => void;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return movies;
    return movies.filter((movie) =>
      matchesSmartQuery(
        [movie.title, movie.originalTitle ?? "", movie.collection ?? ""].join(
          " ",
        ),
        q,
      ),
    );
  }, [movies, query]);

  const toggle = (id: string) => {
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id],
    );
  };

  if (!list) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Добавить в «${list.title}»`}
      description="Выберите тайтлы, которые уже есть на вашей полке. Если нужного нет — добавьте новый через TMDb."
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11.5px] font-semibold text-accent transition hover:bg-accent-soft"
          >
            <Plus className="h-3.5 w-3.5" />
            Новый тайтл из TMDb
          </button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={onClose}>
              Отмена
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={picked.length === 0}
              onClick={() => onAdd(picked)}
            >
              <Check className="h-4 w-4" />
              {picked.length === 0
                ? "Добавить в список"
                : `Добавить ${picked.length} ${plural(
                    picked.length,
                    "тайтл",
                    "тайтла",
                    "тайтлов",
                  )}`}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3 px-5 py-4 sm:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по моей полке…"
            className="field bg-surface pl-8 text-[12.5px]"
          />
        </div>

        {movies.length === 0 && (
          <p className="rounded-xl border border-dashed border-line bg-surface-2/50 px-3 py-6 text-center text-[11.5px] leading-relaxed text-faint">
            На вашей полке пока нет тайтлов. Добавьте первый — и он появится
            здесь для выбора.
          </p>
        )}

        {movies.length > 0 && filtered.length === 0 && (
          <p className="px-1 py-6 text-center text-[11.5px] text-faint">
            По запросу «{query}» на вашей полке ничего нет.
          </p>
        )}

        <div className="space-y-1">
          {filtered.map((movie) => {
            const active = picked.includes(movie.id);
            return (
              <button
                key={movie.id}
                type="button"
                onClick={() => toggle(movie.id)}
                className={
                  active
                    ? "flex w-full items-center gap-3 rounded-xl border border-accent/45 bg-accent-soft/40 px-2.5 py-2 text-left"
                    : "flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-line hover:bg-surface-2"
                }
              >
                <span
                  className={
                    active
                      ? "flex h-4 w-4 shrink-0 items-center justify-center rounded border border-accent bg-accent text-black"
                      : "flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line-strong"
                  }
                >
                  {active && <Check className="h-3 w-3" />}
                </span>
                <Poster movie={movie} variant="xs" customTypes={customTypes} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-ink">
                    {movie.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-faint">
                    {movie.year || "—"} · {typeLabel(movie.type, customTypes)}
                    {movie.originalTitle ? ` · ${movie.originalTitle}` : ""}
                  </span>
                </span>
                {movie.status && (
                  <Badge tone="neutral" className="shrink-0">
                    {movie.status}
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
