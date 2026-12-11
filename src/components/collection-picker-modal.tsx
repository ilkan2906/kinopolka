"use client";

import { useMemo, useState } from "react";
import { Check, Layers3, Search } from "lucide-react";
import type { Movie, TypeDef } from "@/lib/types";
import { matchesSmartQuery, plural, typeLabel } from "@/lib/utils";
import { Poster } from "./poster";
import { Button, Modal } from "./ui";

// Один и тот же редактор коллекции: создание с нуля, переименование и выбор
// состава. Название задаётся прямо здесь, чтобы не открывать второе окно.
export function CollectionPickerModal({
  open,
  initialName = "",
  movies,
  customTypes,
  existingNames = [],
  onClose,
  onApply,
}: {
  open: boolean;
  initialName?: string;
  movies: Movie[];
  customTypes: TypeDef[];
  existingNames?: string[];
  onClose: () => void;
  onApply: (name: string, ids: string[], originalName: string) => void;
}) {
  const original = initialName.trim();
  const [name, setName] = useState(original);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>(() =>
    movies
      .filter((movie) => movie.collection.trim() === original && original)
      .map((movie) => movie.id),
  );
  const [error, setError] = useState("");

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

  const submit = () => {
    const clean = name.trim();
    if (!clean) {
      setError("Дайте коллекции название.");
      return;
    }
    const clash = existingNames.some(
      (item) =>
        item.trim().toLowerCase() === clean.toLowerCase() &&
        item.trim().toLowerCase() !== original.toLowerCase(),
    );
    if (clash) {
      setError("Коллекция с таким названием уже есть. Выберите другое имя.");
      return;
    }
    onApply(clean, picked, original);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Layers3 className="h-4 w-4 text-accent" />
          {original ? "Изменить коллекцию" : "Новая коллекция"}
        </span>
      }
      description="Название можно поменять в любой момент. Отметьте тайтлы из своего листа: снятая отметка убирает тайтл из коллекции, но оставляет его на полке."
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-[10px] text-faint">
            Выбрано {picked.length}{" "}
            {plural(picked.length, "тайтл", "тайтла", "тайтлов")}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={onClose}>
              Отмена
            </Button>
            <Button variant="primary" size="md" onClick={submit}>
              <Check className="h-4 w-4" />
              Сохранить
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3 px-5 py-4 sm:px-6">
        <label className="block">
          <span className="label">Название коллекции</span>
          <input
            autoFocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError("");
            }}
            placeholder="Например, Гарри Поттер"
            className="field bg-surface text-[12.5px]"
            maxLength={80}
          />
          {error && (
            <span className="mt-1 block text-[10.5px] text-negative">
              {error}
            </span>
          )}
        </label>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по моему листу…"
            className="field bg-surface pl-8 text-[12.5px]"
          />
        </div>

        {movies.length === 0 && (
          <p className="rounded-xl border border-dashed border-line bg-surface-2/50 px-3 py-6 text-center text-[11.5px] leading-relaxed text-faint">
            В вашем листе пока нет тайтлов. Добавьте первый — и сможете собрать
            из них коллекцию.
          </p>
        )}

        {movies.length > 0 && filtered.length === 0 && (
          <p className="px-1 py-6 text-center text-[11.5px] text-faint">
            По запросу «{query}» в вашем листе ничего нет.
          </p>
        )}

        <div className="max-h-[46vh] space-y-1 overflow-y-auto pr-1">
          {filtered.map((movie) => {
            const active = picked.includes(movie.id);
            const current = movie.collection.trim();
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
                    {current && current !== name.trim()
                      ? ` · сейчас в «${current}»`
                      : ""}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
