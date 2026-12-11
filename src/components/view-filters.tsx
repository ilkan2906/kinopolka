"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  Filter,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge, Button, Popover } from "./ui";

// Упрощённый набор фильтров для «Подборок» и «Рекомендаций». В отличие от
// фильтров основного листа здесь нет статусов, дат, комментариев и связи с
// TMDb: у тайтлов из каталога и рекомендаций этих полей ещё нет.
export interface QuickFilterState {
  types: string[];
  genres: string[];
  yearFrom: string;
  yearTo: string;
  ratingFrom: number | null;
}

export const EMPTY_QUICK_FILTERS: QuickFilterState = {
  types: [],
  genres: [],
  yearFrom: "",
  yearTo: "",
  ratingFrom: null,
};

export function countQuickFilters(filters: QuickFilterState) {
  let count = 0;
  if (filters.types.length) count += 1;
  if (filters.genres.length) count += 1;
  if (filters.yearFrom || filters.yearTo) count += 1;
  if (filters.ratingFrom !== null) count += 1;
  return count;
}

export function matchesQuickFilters(
  item: {
    type?: string;
    genres?: string[];
    year?: number;
    rating?: number | null;
  },
  filters: QuickFilterState,
) {
  if (filters.types.length > 0) {
    if (!item.type || !filters.types.includes(item.type)) return false;
  }
  if (filters.genres.length > 0) {
    const genres = item.genres ?? [];
    if (!filters.genres.some((genre) => genres.includes(genre))) return false;
  }
  const year = item.year ?? 0;
  if (filters.yearFrom && year < Number(filters.yearFrom)) return false;
  if (filters.yearTo && year > Number(filters.yearTo)) return false;
  if (filters.ratingFrom !== null) {
    if (typeof item.rating !== "number" || item.rating < filters.ratingFrom) {
      return false;
    }
  }
  return true;
}

export function QuickFilters({
  filters,
  onChange,
  typeOptions,
  genreOptions,
  ratingLabel = "Оценка",
  hint,
  showRating = true,
}: {
  filters: QuickFilterState;
  onChange: (next: QuickFilterState) => void;
  typeOptions: { value: string; label: string }[];
  genreOptions: string[];
  ratingLabel?: string;
  hint?: string;
  showRating?: boolean;
}) {
  const activeCount = countQuickFilters(filters);

  const toggleType = (value: string) => {
    onChange({
      ...filters,
      types: filters.types.includes(value)
        ? filters.types.filter((item) => item !== value)
        : [...filters.types, value],
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange({ ...filters, types: [] })}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
              filters.types.length === 0
                ? "border-accent bg-accent text-accent-ink"
                : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
            )}
          >
            Все
          </button>
          {typeOptions.map((option) => {
            const active = filters.types.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleType(option.value)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
                  active
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                {active && <Check className="h-3 w-3" />}
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <Popover
            width={380}
            align="end"
            trigger={
              <Button
                variant={activeCount ? "primary" : "outline"}
                size="sm"
                className="relative"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Фильтры
                {activeCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-accent-ink/20 px-1.5 text-[9.5px] font-bold">
                    {activeCount}
                  </span>
                )}
              </Button>
            }
          >
            {(close) => (
              <div className="p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Filter className="h-4 w-4 text-accent" />
                    <div>
                      <p className="font-display text-[14px] font-semibold text-ink">
                        Фильтры
                      </p>
                      <p className="text-[9.5px] text-faint">
                        Без лишних пунктов — только то, что есть у этих тайтлов
                      </p>
                    </div>
                  </div>
                  <Badge tone={activeCount ? "accent" : "neutral"}>
                    {activeCount} активно
                  </Badge>
                </div>

                <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface-2/25">
                  <div className="flex items-center gap-2 px-2.5 py-2">
                    <span className="text-[12px] font-semibold text-ink">
                      {showRating ? `Год и ${ratingLabel.toLowerCase()}` : "Год"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 border-t border-line px-2.5 pb-2.5 pt-2">
                    <label className="block">
                      <span className="label">Год от</span>
                      <input
                        inputMode="numeric"
                        value={filters.yearFrom}
                        placeholder="1990"
                        onChange={(event) =>
                          onChange({
                            ...filters,
                            yearFrom: event.target.value
                              .replace(/\D/g, "")
                              .slice(0, 4),
                          })
                        }
                        className="field py-1.5 text-[12px]"
                      />
                    </label>
                    <label className="block">
                      <span className="label">Год до</span>
                      <input
                        inputMode="numeric"
                        value={filters.yearTo}
                        placeholder="2026"
                        onChange={(event) =>
                          onChange({
                            ...filters,
                            yearTo: event.target.value
                              .replace(/\D/g, "")
                              .slice(0, 4),
                          })
                        }
                        className="field py-1.5 text-[12px]"
                      />
                    </label>
                    {showRating && (
                      <label className="block">
                        <span className="label">{ratingLabel} от</span>
                        <select
                          className="field py-1.5 text-[12px]"
                          value={filters.ratingFrom ?? ""}
                          onChange={(event) =>
                            onChange({
                              ...filters,
                              ratingFrom: event.target.value
                                ? Number(event.target.value)
                                : null,
                            })
                          }
                        >
                          <option value="">Любая</option>
                          {Array.from({ length: 10 }, (_, index) => index + 1).map(
                            (value) => (
                              <option key={value} value={value}>
                                {value}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                    )}
                  </div>
                </div>

                <QuickMultiChoice
                  label="Жанры"
                  options={genreOptions}
                  selected={filters.genres}
                  onChange={(next) => onChange({ ...filters, genres: next })}
                />

                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                  <button
                    type="button"
                    onClick={() => onChange(EMPTY_QUICK_FILTERS)}
                    className="text-[11px] font-semibold text-faint transition hover:text-negative"
                  >
                    Сбросить всё
                  </button>
                  <Button size="sm" variant="secondary" onClick={close}>
                    Готово
                  </Button>
                </div>
              </div>
            )}
          </Popover>
        </div>
      </div>

      {activeCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-wider text-faint">
            Активно
          </span>
          {filters.types.length > 0 && (
            <QuickChip
              label={`Тип: ${summarize(
                filters.types.map(
                  (value) =>
                    typeOptions.find((item) => item.value === value)?.label ??
                    value,
                ),
              )}`}
              onRemove={() => onChange({ ...filters, types: [] })}
            />
          )}
          {filters.genres.length > 0 && (
            <QuickChip
              label={`Жанры: ${summarize(filters.genres)}`}
              onRemove={() => onChange({ ...filters, genres: [] })}
            />
          )}
          {(filters.yearFrom || filters.yearTo) && (
            <QuickChip
              icon={<ChevronDown className="h-3 w-3" />}
              label={`Год: ${filters.yearFrom || "…"}–${filters.yearTo || "…"}`}
              onRemove={() =>
                onChange({ ...filters, yearFrom: "", yearTo: "" })
              }
            />
          )}
          {showRating && filters.ratingFrom !== null && (
            <QuickChip
              icon={<Star className="h-3 w-3" />}
              label={`${ratingLabel}: от ${filters.ratingFrom}`}
              onRemove={() => onChange({ ...filters, ratingFrom: null })}
            />
          )}
          <button
            type="button"
            onClick={() => onChange(EMPTY_QUICK_FILTERS)}
            className="ml-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold text-faint transition hover:text-negative"
          >
            <X className="h-3 w-3" />
            Сбросить ({activeCount})
          </button>
        </div>
      )}

      {hint && activeCount === 0 && (
        <p className="text-[9.5px] leading-relaxed text-faint">{hint}</p>
      )}
    </div>
  );
}

function QuickMultiChoice({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(selected.length > 0);
  const query = search.trim().toLowerCase();
  const matched = useMemo(
    () =>
      query
        ? options.filter((option) => option.toLowerCase().includes(query))
        : options,
    [options, query],
  );
  const visible = matched.slice(0, 200);

  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface-2/25">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-2.5 py-2.5 text-left transition hover:bg-surface-2"
      >
        <span className="text-[12px] font-semibold text-ink">{label}</span>
        {selected.length > 0 && (
          <span className="rounded-full bg-accent-soft px-1.5 text-[9.5px] font-bold text-accent">
            {selected.length}
          </span>
        )}
        <ChevronDown
          className={cn(
            "ml-auto h-3.5 w-3.5 shrink-0 text-faint transition",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="border-t border-line px-2.5 pb-2.5 pt-2">
          {options.length > 6 && (
            <div className="relative mb-1.5">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Поиск по жанрам…"
                className="field py-1 pl-7 text-[11px]"
              />
            </div>
          )}
          <div className="flex max-h-[140px] flex-wrap gap-1 overflow-y-auto pr-1">
            {visible.map((option) => {
              const active = selected.includes(option);
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange(
                      active
                        ? selected.filter((item) => item !== option)
                        : [...selected, option],
                    )
                  }
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-medium transition",
                    active
                      ? "border-accent/40 bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  {active && <Check className="h-2.5 w-2.5 shrink-0" />}
                  {option}
                </button>
              );
            })}
            {visible.length === 0 && (
              <p className="py-1 text-[10px] text-faint">Ничего не найдено</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function summarize(labels: string[]) {
  return labels.length > 2
    ? `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`
    : labels.join(", ");
}

function QuickChip({
  label,
  icon,
  onRemove,
}: {
  label: string;
  icon?: React.ReactNode;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-accent/20 bg-accent-soft py-1 pl-2 pr-1 text-[10.5px] font-medium text-accent">
      {icon}
      <span className="max-w-[220px] truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Убрать фильтр: ${label}`}
        className="flex h-4 w-4 items-center justify-center rounded-full text-accent/70 transition hover:bg-accent/15 hover:text-accent"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}
