"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarCheck2,
  Check,
  ChevronDown,
  Filter,
  MessageSquareText,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { GENRES } from "@/lib/constants";
import type {
  Filters,
  KeyField,
  Movie,
  SortKey,
  SortState,
  StatusDef,
  TypeDef,
} from "@/lib/types";
import { optionsFromDefs, statusLabelOf } from "@/lib/statuses";
import {
  KEY_FIELD_OPTIONS,
  cn,
  plural,
  typeLabel,
} from "@/lib/utils";
import {
  Badge,
  Button,
  IconButton,
  MenuSelect,
  Popover,
} from "./ui";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "updatedAt", label: "По обновлению" },
  { value: "title", label: "По названию" },
  { value: "rating", label: "По оценке" },
  { value: "year", label: "По году" },
  { value: "episodes", label: "По прогрессу серий" },
  { value: "watched", label: "По времени просмотра" },
];

export function countActiveFilters(filters: Filters) {
  let count = 0;
  if (filters.query.trim()) count += 1;
  if (filters.types.length) count += 1;
  if (filters.statuses.length) count += 1;
  if (filters.genres.length) count += 1;
  if (filters.countries.length) count += 1;
  if (filters.companies.length) count += 1;
  if (filters.collections.length) count += 1;
  if (filters.directors.length) count += 1;
  if (filters.actors.length) count += 1;
  if (filters.missingFields.length) count += 1;
  if (filters.yearFrom || filters.yearTo) count += 1;
  if (filters.ratingFrom !== null || filters.ratingTo !== null) count += 1;
  if (filters.dateMode !== "all") count += 1;
  if (filters.commentMode !== "all") count += 1;
  if (filters.tmdbMode !== "all") count += 1;
  return count;
}

export function FilterBar({
  filters,
  movies,
  shownCount,
  types,
  statuses = [],
  sort,
  onChange,
  onSortChange,
  onReset,
}: {
  filters: Filters;
  movies: Movie[];
  shownCount?: number;
  types: TypeDef[];
  statuses?: StatusDef[];
  sort: SortState;
  onChange: (patch: Partial<Filters>) => void;
  onSortChange: (sort: SortState) => void;
  onReset: () => void;
}) {
  const activeCount = countActiveFilters(filters);
  const statusOptions = useMemo(
    () => optionsFromDefs(statuses),
    [statuses],
  );
  const ownerId = statuses[0]?.ownerId ?? "";

  const {
    genreOptions,
    countryOptions,
    companyOptions,
    collectionOptions,
    directorOptions,
    actorOptions,
  } = useMemo(() => {
    // Собираем варианты без учёта регистра и пробелов: «драма» и «Драма» —
    // один жанр. Показываем один вариант: для жанров — из справочника
    // GENRES, для остального — самый частый.
    type OptionBag = Map<string, Map<string, number>>;
    const add = (bag: OptionBag, raw: string) => {
      const value = raw.trim();
      if (!value) return;
      const key = value.toLocaleLowerCase("ru");
      const forms = bag.get(key) ?? new Map<string, number>();
      forms.set(value, (forms.get(value) ?? 0) + 1);
      bag.set(key, forms);
    };
    const finish = (bag: OptionBag, preferred?: readonly string[]) => {
      const canon = new Map(
        (preferred ?? []).map((item) => [item.toLocaleLowerCase("ru"), item]),
      );
      const values: string[] = [];
      for (const [key, forms] of bag) {
        const known = canon.get(key);
        if (known) {
          values.push(known);
          continue;
        }
        let best = "";
        let bestCount = -1;
        for (const [form, count] of forms) {
          if (
            count > bestCount ||
            (count === bestCount && form.localeCompare(best, "ru") < 0)
          ) {
            best = form;
            bestCount = count;
          }
        }
        values.push(best);
      }
      return values.filter(Boolean).sort((a, b) => a.localeCompare(b, "ru"));
    };

    const genreBag: OptionBag = new Map();
    const countryBag: OptionBag = new Map();
    const companyBag: OptionBag = new Map();
    const collectionBag: OptionBag = new Map();
    const directorBag: OptionBag = new Map();
    const actorBag: OptionBag = new Map();
    for (const genre of GENRES) add(genreBag, genre);

    for (const movie of movies) {
      movie.genres.forEach((genre) => add(genreBag, genre));
      movie.country
        .split(",")
        .forEach((country) => add(countryBag, country));
      (movie.companies ?? []).forEach((company) => add(companyBag, company));
      if (movie.collection.trim()) add(collectionBag, movie.collection);
      movie.directors.forEach((name) => add(directorBag, name));
      movie.actors.forEach((name) => add(actorBag, name));
      (movie.cast ?? []).forEach((person) => add(actorBag, person.name));
    }

    return {
      genreOptions: finish(genreBag, GENRES),
      countryOptions: finish(countryBag),
      companyOptions: finish(companyBag),
      collectionOptions: finish(collectionBag),
      directorOptions: finish(directorBag),
      actorOptions: finish(actorBag),
    };
  }, [movies]);

  return (
    <div className="mb-3.5 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="ml-auto flex items-center gap-1.5">
          <Popover
            width={410}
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
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Filter className="h-4 w-4 text-accent" />
                    <div>
                      <p className="font-display text-[14px] font-semibold text-ink">
                        Фильтры таблицы
                      </p>
                      <p className="text-[9.5px] text-faint">
                        Разделы можно сворачивать — откройте только нужные
                      </p>
                    </div>
                  </div>
                  <Badge tone={activeCount ? "accent" : "neutral"}>
                    {activeCount} активно
                  </Badge>
                </div>

                <FilterSection
                  title="Годы, оценки и служебное"
                  count={
                    (filters.yearFrom || filters.yearTo ? 1 : 0) +
                    (filters.ratingFrom !== null || filters.ratingTo !== null
                      ? 1
                      : 0) +
                    (filters.dateMode !== "all" ? 1 : 0) +
                    (filters.commentMode !== "all" ? 1 : 0) +
                    (filters.tmdbMode !== "all" ? 1 : 0)
                  }
                  defaultOpen={
                    Boolean(filters.yearFrom || filters.yearTo) ||
                    filters.ratingFrom !== null ||
                    filters.ratingTo !== null ||
                    filters.dateMode !== "all" ||
                    filters.commentMode !== "all" ||
                    filters.tmdbMode !== "all"
                  }
                >
                  <div className="grid grid-cols-2 gap-2.5">
                  <label className="col-span-1 block">
                    <span className="label">Год от</span>
                    <input
                      inputMode="numeric"
                      value={filters.yearFrom}
                      placeholder="1990"
                      onChange={(event) =>
                        onChange({
                          yearFrom: event.target.value
                            .replace(/\D/g, "")
                            .slice(0, 4),
                        })
                      }
                      className="field py-1.5 text-[12px]"
                    />
                  </label>
                  <label className="col-span-1 block">
                    <span className="label">Год до</span>
                    <input
                      inputMode="numeric"
                      value={filters.yearTo}
                      placeholder="2026"
                      onChange={(event) =>
                        onChange({
                          yearTo: event.target.value
                            .replace(/\D/g, "")
                            .slice(0, 4),
                        })
                      }
                      className="field py-1.5 text-[12px]"
                    />
                  </label>
                  <label className="col-span-1 block">
                    <span className="label">Оценка от</span>
                    <select
                      className="field py-1.5 text-[12px]"
                      value={filters.ratingFrom ?? ""}
                      onChange={(event) =>
                        onChange({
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
                  <label className="col-span-1 block">
                    <span className="label">Оценка до</span>
                    <select
                      className="field py-1.5 text-[12px]"
                      value={filters.ratingTo ?? ""}
                      onChange={(event) =>
                        onChange({
                          ratingTo: event.target.value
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
                  <label className="col-span-1 block">
                    <span className="label">Даты просмотра</span>
                    <select
                      className="field py-1.5 text-[12px]"
                      value={filters.dateMode}
                      onChange={(event) =>
                        onChange({
                          dateMode: event.target.value as Filters["dateMode"],
                        })
                      }
                    >
                      <option value="all">Не важно</option>
                      <option value="with">Только с датами</option>
                      <option value="without">Без дат</option>
                    </select>
                  </label>
                  <label className="col-span-1 block">
                    <span className="label">Комментарий</span>
                    <select
                      className="field py-1.5 text-[12px]"
                      value={filters.commentMode}
                      onChange={(event) =>
                        onChange({
                          commentMode: event.target
                            .value as Filters["commentMode"],
                        })
                      }
                    >
                      <option value="all">Не важно</option>
                      <option value="with">Только с комментарием</option>
                      <option value="without">Без комментария</option>
                    </select>
                  </label>
                  <label className="col-span-1 block">
                    <span className="label">Связь с TMDb</span>
                    <select
                      className="field py-1.5 text-[12px]"
                      value={filters.tmdbMode}
                      onChange={(event) =>
                        onChange({
                          tmdbMode: event.target.value as Filters["tmdbMode"],
                        })
                      }
                    >
                      <option value="all">Все тайтлы</option>
                      <option value="missing">Без TMDb (добавлено вручную)</option>
                      <option value="linked">Только из TMDb</option>
                    </select>
                  </label>
                  </div>
                </FilterSection>

                <MultiChoice
                  label="Тип"
                  options={types.map((type) => ({
                    value: type.id,
                    label: typeLabel(type.id, types),
                  }))}
                  selected={filters.types as string[]}
                  onChange={(next) =>
                    onChange({ types: next as Filters["types"] })
                  }
                  hint="Показываются тайтлы хотя бы одного из выбранных типов."
                  defaultOpen={filters.types.length > 0}
                />

                <MultiChoice
                  label="Статусы"
                  options={statusOptions.map((status) => ({
                    value: status.value,
                    label: status.label,
                    color: status.color,
                  }))}
                  selected={filters.statuses as string[]}
                  onChange={(next) =>
                    onChange({ statuses: next as Filters["statuses"] })
                  }
                  hint="Показываются тайтлы хотя бы с одним из выбранных статусов."
                  defaultOpen={filters.statuses.length > 0}
                />

                <MultiChoice
                  label="Жанры"
                  options={genreOptions.map((value) => ({
                    value,
                    label: value,
                  }))}
                  selected={filters.genres}
                  onChange={(next) => onChange({ genres: next })}
                  hint="Показываются тайтлы хотя бы с одним из выбранных жанров."
                  defaultOpen={filters.genres.length > 0}
                />

                <MultiChoice
                  label="Страны"
                  options={countryOptions.map((value) => ({
                    value,
                    label: value,
                  }))}
                  selected={filters.countries}
                  onChange={(next) => onChange({ countries: next })}
                  hint="Показываются тайтлы хотя бы с одной из выбранных стран."
                  defaultOpen={filters.countries.length > 0}
                />

                <MultiChoice
                  label="Компании / студии"
                  options={companyOptions.map((value) => ({
                    value,
                    label: value,
                  }))}
                  selected={filters.companies}
                  onChange={(next) => onChange({ companies: next })}
                  hint="Показываются тайтлы хотя бы одной из выбранных компаний."
                  defaultOpen={filters.companies.length > 0}
                />

                <MultiChoice
                  label="Коллекции"
                  options={collectionOptions.map((value) => ({
                    value,
                    label: value,
                  }))}
                  selected={filters.collections}
                  onChange={(next) => onChange({ collections: next })}
                  hint="Показываются тайтлы хотя бы из одной из выбранных коллекций."
                  defaultOpen={filters.collections.length > 0}
                />

                <MultiChoice
                  label="Режиссёры"
                  options={directorOptions.map((value) => ({
                    value,
                    label: value,
                  }))}
                  selected={filters.directors}
                  onChange={(next) => onChange({ directors: next })}
                  hint="Показываются тайтлы хотя бы одного из выбранных режиссёров."
                  defaultOpen={filters.directors.length > 0}
                />

                <MultiChoice
                  label="Главные актёры"
                  options={actorOptions.map((value) => ({
                    value,
                    label: value,
                  }))}
                  selected={filters.actors}
                  onChange={(next) => onChange({ actors: next })}
                  hint="Показываются тайтлы хотя бы одного из выбранных актёров."
                  defaultOpen={filters.actors.length > 0}
                />

                <MultiChoice
                  label="Пустые поля"
                  options={KEY_FIELD_OPTIONS.map((field) => ({
                    value: field.key,
                    label: field.label,
                  }))}
                  selected={filters.missingFields}
                  onChange={(next) =>
                    onChange({ missingFields: next as KeyField[] })
                  }
                  hint="Показываются тайтлы, у которых пусто хотя бы одно из выбранных полей — даже после обновления из TMDb."
                  defaultOpen={filters.missingFields.length > 0}
                />

                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                  <button
                    type="button"
                    onClick={onReset}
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

          <MenuSelect
            value={sort.key}
            options={SORT_OPTIONS}
            width={210}
            align="end"
            onChange={(value) =>
              onSortChange({ ...sort, key: value as SortKey })
            }
            trigger={
              <Button variant="outline" size="sm">
                <ArrowUp className="h-3.5 w-3.5 text-faint" />
                <span className="hidden sm:inline">Сортировка</span>
              </Button>
            }
          />
          <IconButton
            label={sort.dir === "asc" ? "По возрастанию" : "По убыванию"}
            variant="outline"
            size="sm"
            onClick={() =>
              onSortChange({
                ...sort,
                dir: sort.dir === "asc" ? "desc" : "asc",
              })
            }
          >
            {sort.dir === "asc" ? (
              <ArrowUp className="h-3.5 w-3.5" />
            ) : (
              <ArrowDown className="h-3.5 w-3.5" />
            )}
          </IconButton>
        </div>
      </div>

      {activeCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-wider text-faint">
            Активно
          </span>

          {filters.query.trim() && (
            <FilterChip
              label={`Поиск: «${filters.query.trim()}»`}
              onRemove={() => onChange({ query: "" })}
            />
          )}
          {filters.types.length > 0 && (
            <FilterChip
              label={`Тип: ${summarizeLabels(
                filters.types.map((id) => typeLabel(id, types)),
              )}`}
              onRemove={() => onChange({ types: [] })}
            />
          )}
          {filters.statuses.length > 0 && (
            <FilterChip
              label={`Статус: ${summarizeLabels(
                filters.statuses.map((status) =>
                  statusLabelOf(statuses, ownerId, status),
                ),
              )}`}
              onRemove={() => onChange({ statuses: [] })}
            />
          )}
          {filters.genres.length > 0 && (
            <FilterChip
              label={`Жанры: ${
                filters.genres.length > 2
                  ? `${filters.genres.slice(0, 2).join(", ")} +${filters.genres.length - 2}`
                  : filters.genres.join(", ")
              }`}
              onRemove={() => onChange({ genres: [] })}
            />
          )}
          {filters.countries.length > 0 && (
            <FilterChip
              label={`Страны: ${summarizeLabels(filters.countries)}`}
              onRemove={() => onChange({ countries: [] })}
            />
          )}
          {filters.companies.length > 0 && (
            <FilterChip
              label={`Компании: ${summarizeLabels(filters.companies)}`}
              onRemove={() => onChange({ companies: [] })}
            />
          )}
          {filters.collections.length > 0 && (
            <FilterChip
              label={`Коллекции: ${summarizeLabels(filters.collections)}`}
              onRemove={() => onChange({ collections: [] })}
            />
          )}
          {filters.directors.length > 0 && (
            <FilterChip
              label={`Режиссёры: ${summarizeLabels(filters.directors)}`}
              onRemove={() => onChange({ directors: [] })}
            />
          )}
          {filters.actors.length > 0 && (
            <FilterChip
              label={`Актёры: ${summarizeLabels(filters.actors)}`}
              onRemove={() => onChange({ actors: [] })}
            />
          )}
          {filters.missingFields.length > 0 && (
            <FilterChip
              label={`Пустые поля: ${summarizeLabels(
                filters.missingFields.map(
                  (key) =>
                    KEY_FIELD_OPTIONS.find((field) => field.key === key)
                      ?.label ?? key,
                ),
              )}`}
              onRemove={() => onChange({ missingFields: [] })}
            />
          )}
          {(filters.yearFrom || filters.yearTo) && (
            <FilterChip
              icon={<CalendarCheck2 className="h-3 w-3" />}
              label={`Год: ${filters.yearFrom || "…"}–${filters.yearTo || "…"}`}
              onRemove={() => onChange({ yearFrom: "", yearTo: "" })}
            />
          )}
          {(filters.ratingFrom !== null || filters.ratingTo !== null) && (
            <FilterChip
              icon={<Star className="h-3 w-3" />}
              label={`Оценка: ${filters.ratingFrom ?? "…"}–${filters.ratingTo ?? "…"}`}
              onRemove={() =>
                onChange({ ratingFrom: null, ratingTo: null })
              }
            />
          )}
          {filters.dateMode !== "all" && (
            <FilterChip
              icon={<CalendarCheck2 className="h-3 w-3" />}
              label={filters.dateMode === "with" ? "Есть даты" : "Без дат"}
              onRemove={() => onChange({ dateMode: "all" })}
            />
          )}
          {filters.commentMode !== "all" && (
            <FilterChip
              icon={<MessageSquareText className="h-3 w-3" />}
              label={
                filters.commentMode === "with"
                  ? "Есть комментарий"
                  : "Без комментария"
              }
              onRemove={() => onChange({ commentMode: "all" })}
            />
          )}
          {filters.tmdbMode !== "all" && (
            <FilterChip
              label={
                filters.tmdbMode === "missing"
                  ? "Без TMDb"
                  : "Только из TMDb"
              }
              onRemove={() => onChange({ tmdbMode: "all" })}
            />
          )}
          <button
            type="button"
            onClick={onReset}
            className="ml-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold text-faint transition hover:text-negative"
          >
            <X className="h-3 w-3" />
            Сбросить ({activeCount})
          </button>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        Показано {shownCount ?? movies.length}{" "}
        {plural(shownCount ?? movies.length, "тайтл", "тайтла", "тайтлов")}
      </p>
    </div>
  );
}

function summarizeLabels(labels: string[]) {
  return labels.length > 2
    ? `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`
    : labels.join(", ");
}

// Сворачиваемый раздел в духе фильтров DNS: крупный заголовок, счётчик
// выбранного и стрелка. Так длинное окно не выглядит сплошной стеной чипов.
function FilterSection({
  title,
  count = 0,
  defaultOpen = false,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface-2/25">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-2.5 py-2.5 text-left transition hover:bg-surface-2"
      >
        <span className="text-[12px] font-semibold text-ink">{title}</span>
        {count > 0 && (
          <span className="rounded-full bg-accent-soft px-1.5 text-[9.5px] font-bold text-accent">
            {count}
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
        <div className="border-t border-line px-2.5 pb-2.5 pt-2">{children}</div>
      )}
    </div>
  );
}

// Мультивыбор с поиском и сворачиванием. Поиск появляется там, где вариантов
// больше трёх, а длинный список получает собственную прокрутку.
function MultiChoice({
  label,
  options,
  selected,
  onChange,
  hint,
  defaultOpen = false,
}: {
  label: string;
  options: { value: string; label: string; color?: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
  hint?: string;
  defaultOpen?: boolean;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matched = query
    ? options.filter((option) => option.label.toLowerCase().includes(query))
    : options;
  // Не рисуем тысячи кнопок разом: при большом списке просим уточнить поиск.
  const visible = matched.slice(0, 250);

  return (
    <FilterSection title={label} count={selected.length} defaultOpen={defaultOpen}>
      {options.length > 3 && (
        <div className="relative mb-1.5">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск по списку…"
            className="field py-1 pl-7 text-[11px]"
          />
        </div>
      )}
      <div
        className={cn(
          "pr-1",
          visible.length > 3 && "max-h-[136px] overflow-y-auto",
        )}
      >
        {visible.length === 0 ? (
          <p className="py-1 text-[10px] text-faint">Ничего не найдено</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {visible.map((option) => {
              const active = selected.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange(
                      active
                        ? selected.filter((item) => item !== option.value)
                        : [...selected, option.value],
                    )
                  }
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-medium transition",
                    active
                      ? "border-accent/40 bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  {option.color && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: option.color }}
                    />
                  )}
                  {active && <Check className="h-2.5 w-2.5 shrink-0" />}
                  {option.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {matched.length > visible.length && (
        <p className="mt-1 text-[9px] text-faint">
          Показаны первые {visible.length} из {matched.length}. Уточните поиск.
        </p>
      )}
      {hint && (
        <p className="mt-1 text-[9px] leading-relaxed text-faint">{hint}</p>
      )}
      {selected.length > 0 && (
        <button
          type="button"
          onClick={() => onChange([])}
          className="mt-1.5 text-[9.5px] font-semibold text-faint transition hover:text-negative"
        >
          очистить выбранное
        </button>
      )}
    </FilterSection>
  );
}

function FilterChip({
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
      <span className="max-w-[200px] truncate">{label}</span>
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
