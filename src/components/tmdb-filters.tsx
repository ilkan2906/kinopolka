"use client";

import { useState } from "react";
import { ChevronDown, MapPin, Plus, SlidersHorizontal, UserRound, X } from "lucide-react";
import {
  CATALOG_COUNTRIES,
  CATALOG_MOVIE_GENRES,
  CATALOG_TV_GENRES,
  CATALOG_YEARS,
} from "@/lib/catalog";
import {
  countTmdbFilters,
  toggleNumber,
  toggleString,
  type TmdbFilterState,
} from "@/lib/tmdb-filters";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

const SORTS = [
  { id: "popularity.desc", label: "По популярности" },
  { id: "vote_average.desc", label: "По рейтингу" },
  { id: "primary_release_date.desc", label: "Сначала новые" },
  { id: "revenue.desc", label: "По сборам" },
];

const RATINGS = ["5", "6", "6.5", "7", "7.5", "8", "8.5", "9"];

const COUNTRIES_VISIBLE = 12;

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition",
        active
          ? "border-accent/50 bg-accent-soft text-accent"
          : "border-line bg-surface-2/60 text-muted hover:border-accent/30 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1.5 flex items-baseline gap-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-faint">
        {title}
        {hint && (
          <span className="font-medium normal-case tracking-normal text-faint/80">
            {hint}
          </span>
        )}
      </p>
      {children}
    </div>
  );
}

// Панель подбора по фильтрам TMDb: жанры, страны, актёры, годы и рейтинг.
// Несколько значений в одной категории допустимы — это подсказано рядом
// с заголовком, чтобы не угадывать логику.
export function TmdbFilters({
  value,
  onChange,
  compact = false,
}: {
  value: TmdbFilterState;
  onChange: (next: TmdbFilterState) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(compact ? false : true);
  const [allCountries, setAllCountries] = useState(false);
  const [person, setPerson] = useState("");

  const active = countTmdbFilters(value);
  const genres = value.kind === "tv" ? CATALOG_TV_GENRES : CATALOG_MOVIE_GENRES;
  const countries = allCountries
    ? CATALOG_COUNTRIES
    : CATALOG_COUNTRIES.slice(0, COUNTRIES_VISIBLE);

  const patch = (next: Partial<TmdbFilterState>) =>
    onChange({ ...value, ...next });

  const addPerson = () => {
    const name = person.trim();
    if (!name) return;
    const exists = value.people.some(
      (item) => item.toLowerCase() === name.toLowerCase(),
    );
    if (!exists && value.people.length < 3) {
      patch({ people: [...value.people, name] });
    }
    setPerson("");
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-3 shadow-soft">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-[11px] font-semibold text-ink transition hover:border-accent/40"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
          Фильтры
          {active > 0 && (
            <span className="rounded-full bg-accent px-1.5 text-[9.5px] font-bold text-accent-ink">
              {active}
            </span>
          )}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-faint transition",
              open && "rotate-180",
            )}
          />
        </button>

        <div className="inline-flex rounded-lg border border-line bg-surface-2/40 p-0.5">
          {(
            [
              { id: "movie", label: "Фильмы" },
              { id: "tv", label: "Сериалы" },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() =>
                patch({
                  kind: option.id,
                  // Жанры у фильмов и сериалов разные — сбрасываем, чтобы
                  // не отправить в TMDb номер, которого в этой категории нет.
                  genres: [],
                })
              }
              className={cn(
                "rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition",
                value.kind === option.id
                  ? "bg-surface text-ink shadow-soft"
                  : "text-faint hover:text-ink",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2 py-1 text-[10.5px] text-muted">
          <select
            value={value.sort}
            onChange={(event) => patch({ sort: event.target.value })}
            className="bg-transparent text-[10.5px] font-semibold text-ink outline-none"
            title="Сортировка"
          >
            {SORTS.map((sort) => (
              <option
                key={sort.id}
                value={sort.id}
                className="bg-surface text-ink"
              >
                {sort.label}
              </option>
            ))}
          </select>
        </label>

        {active > 0 && (
          <button
            type="button"
            onClick={() => onChange({ ...value, ...EMPTY_CONDITIONS })}
            className="ml-auto inline-flex items-center gap-1 text-[10.5px] font-semibold text-faint transition hover:text-negative"
          >
            <X className="h-3 w-3" />
            Сбросить
          </button>
        )}
      </div>

      {open && (
        <div className="mt-3 space-y-3 border-t border-line pt-3">
          <Section title="Жанры" hint="можно несколько · любой из">
            <div className="flex flex-wrap gap-1.5">
              {genres.map((genre) => (
                <Chip
                  key={genre.id}
                  active={value.genres.includes(Number(genre.id))}
                  onClick={() =>
                    patch({ genres: toggleNumber(value.genres, Number(genre.id)) })
                  }
                >
                  {genre.label}
                </Chip>
              ))}
            </div>
          </Section>

          <Section title="Страны" hint="можно несколько · любая из">
            <div className="flex flex-wrap gap-1.5">
              {countries.map((country) => (
                <Chip
                  key={country.id}
                  active={value.countries.includes(country.id)}
                  onClick={() =>
                    patch({ countries: toggleString(value.countries, country.id) })
                  }
                >
                  {country.label}
                </Chip>
              ))}
              {CATALOG_COUNTRIES.length > COUNTRIES_VISIBLE && (
                <button
                  type="button"
                  onClick={() => setAllCountries((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-line px-2.5 py-1 text-[10.5px] font-medium text-faint transition hover:text-ink"
                >
                  <MapPin className="h-3 w-3" />
                  {allCountries ? "Свернуть" : "Ещё страны"}
                </button>
              )}
            </div>
          </Section>

          <Section title="Актёр" hint="до трёх, тогда «снимались вместе»">
            <div className="flex flex-wrap items-center gap-1.5">
              {value.people.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft px-2.5 py-1 text-[10.5px] font-semibold text-accent"
                >
                  <UserRound className="h-3 w-3" />
                  {name}
                  <button
                    type="button"
                    aria-label={`Убрать ${name}`}
                    onClick={() =>
                      patch({
                        people: value.people.filter((item) => item !== name),
                      })
                    }
                    className="text-accent/70 transition hover:text-negative"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <div className="flex min-w-[190px] flex-1 items-center gap-1">
                <input
                  value={person}
                  onChange={(event) => setPerson(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addPerson();
                    }
                  }}
                  placeholder="Например: Леонардо ДиКаприо"
                  className="field flex-1 bg-surface-2/60 py-1 text-[11px]"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!person.trim() || value.people.length >= 3}
                  onClick={addPerson}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Section>

          <div className="flex flex-wrap gap-4">
            <Section title="Годы">
              <div className="flex items-center gap-1.5">
                <select
                  value={value.yearFrom}
                  onChange={(event) => patch({ yearFrom: event.target.value })}
                  className="rounded-lg border border-line bg-surface-2/60 px-2 py-1 text-[10.5px] text-ink outline-none"
                >
                  <option value="">с любого</option>
                  {CATALOG_YEARS.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-faint">—</span>
                <select
                  value={value.yearTo}
                  onChange={(event) => patch({ yearTo: event.target.value })}
                  className="rounded-lg border border-line bg-surface-2/60 px-2 py-1 text-[10.5px] text-ink outline-none"
                >
                  <option value="">по любой</option>
                  {CATALOG_YEARS.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
            </Section>

            <Section title="Рейтинг TMDb">
              <select
                value={value.ratingFrom}
                onChange={(event) => patch({ ratingFrom: event.target.value })}
                className="rounded-lg border border-line bg-surface-2/60 px-2 py-1 text-[10.5px] text-ink outline-none"
              >
                <option value="">любой</option>
                {RATINGS.map((rating) => (
                  <option key={rating} value={rating}>
                    от {rating}
                  </option>
                ))}
              </select>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}

const EMPTY_CONDITIONS = {
  genres: [] as number[],
  countries: [] as string[],
  people: [] as string[],
  yearFrom: "",
  yearTo: "",
  ratingFrom: "",
};
