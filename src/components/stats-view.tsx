"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CalendarRange,
  Clock3,
  Clapperboard,
  Eye,
  Film,
  Flame,
  Globe2,
  Layers3,
  Library,
  Settings2,
  Star,
  Trophy,
  Tv,
} from "lucide-react";
import type {
  HistoryEntry,
  Movie,
  StatusDef,
  TypeDef,
  WatchStatus,
} from "@/lib/types";
import { GENRES } from "@/lib/constants";
import { isWatchedStatus, statusesForOwner } from "@/lib/statuses";
import { findDuplicateGroups } from "@/lib/duplicates";
import {
  cn,
  formatDate,
  formatHours,
  plural,
  totalEpisodes,
  totalWatchedMinutes,
  typeLabel,
  watchedEpisodes,
} from "@/lib/utils";
import { TYPE_ICONS } from "./badges";
import { Poster } from "./poster";
import { Badge, Button, EmptyState, ProgressBar } from "./ui";

const NOW = Date.now();

const STATS_STORAGE_KEY = "kinopolka.stats.blocks.v1";

// Каждый блок статистики можно спрятать — настройка хранится в браузере,
// как и оформление таблицы.
const BLOCKS: { id: string; label: string }[] = [
  { id: "cards", label: "Главные цифры" },
  { id: "genres", label: "Жанры" },
  { id: "statuses", label: "Статусы" },
  { id: "ratings", label: "Оценки" },
  { id: "top", label: "Топ по оценке" },
  { id: "activity", label: "Активность" },
  { id: "types", label: "Типы" },
  { id: "watching", label: "Смотрю сейчас" },
  { id: "records", label: "Рекорды" },
  { id: "countries", label: "Страны" },
  { id: "years", label: "Годы выхода" },
  { id: "collections", label: "Коллекции" },
  { id: "duplicates", label: "Дубликаты" },
];

const ALL_BLOCKS_ON = Object.fromEntries(
  BLOCKS.map((block) => [block.id, true]),
) as Record<string, boolean>;

function StatCard({
  icon,
  label,
  value,
  hint,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-soft">
      <div className="absolute -right-8 -top-10 h-24 w-24 rounded-full bg-accent-soft blur-2xl" />
      <div className="relative flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">
            {label}
          </p>
          <p className="mt-1.5 font-display text-[26px] font-medium leading-none tracking-[-0.03em] text-ink">
            {value}
          </p>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/15 bg-accent-soft text-accent">
          {icon}
        </span>
      </div>
      {hint && (
        <div className="relative mt-2.5 text-[10.5px] leading-snug text-muted">
          {hint}
        </div>
      )}
      {children}
    </div>
  );
}

function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-line bg-surface p-4 shadow-soft",
        className,
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-[13px] font-medium tracking-[-0.01em] text-ink">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[10.5px] text-faint">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function StatsView({
  movies,
  history,
  types,
  statuses = [],
  ownerName,
  canAdd,
  onOpenMovie,
  onAddMovie,
}: {
  movies: Movie[];
  history: HistoryEntry[];
  types: TypeDef[];
  statuses?: StatusDef[];
  ownerName?: string;
  canAdd: boolean;
  onOpenMovie: (movie: Movie) => void;
  onAddMovie: () => void;
}) {
  const [blocks, setBlocks] = useState<Record<string, boolean>>(ALL_BLOCKS_ON);
  const [blocksOpen, setBlocksOpen] = useState(false);
  const ownerStatuses = useMemo(
    () =>
      statuses.length > 0
        ? [...statuses].sort((a, b) => a.order - b.order)
        : statusesForOwner(undefined, statuses[0]?.ownerId ?? ""),
    [statuses],
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate block visibility after mount
        setBlocks({ ...ALL_BLOCKS_ON, ...parsed });
      }
    } catch {
      // Настройки необязательны.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(blocks));
    } catch {
      // Игнорируем ошибки приватного режима.
    }
  }, [blocks]);

  const show = (id: string) => blocks[id] !== false;
  const visibleCount = BLOCKS.filter((block) => show(block.id)).length;

  const stats = useMemo(() => {
    const watched = movies.filter((movie) => isWatchedStatus(movie.status));
    const rated = movies.filter((movie) => movie.rating !== null);
    const minutes = movies.reduce(
      (sum, movie) => sum + totalWatchedMinutes(movie),
      0,
    );
    const avgRating = rated.length
      ? rated.reduce((sum, movie) => sum + (movie.rating ?? 0), 0) / rated.length
      : 0;
    const recent = movies.filter(
      (movie) => NOW - new Date(movie.createdAt).getTime() < 30 * 86_400_000,
    ).length;

    const statusCounts = ownerStatuses.reduce(
      (acc, status) => {
        acc[status.id] = movies.filter(
          (movie) => movie.status === status.id,
        ).length;
        return acc;
      },
      {} as Record<WatchStatus, number>,
    );

    // «Драма» и «драма» — один жанр: без этого один и тот же жанр делил
    // попадания на две строки графика.
    const genreCounts = new Map<string, { label: string; count: number }>();
    const countryCounts = new Map<string, { label: string; count: number }>();
    const genreCanon = new Map(
      GENRES.map((genre) => [genre.toLocaleLowerCase("ru"), genre]),
    );
    const bump = (
      bag: Map<string, { label: string; count: number }>,
      raw: string,
      canonical?: Map<string, string>,
    ) => {
      const value = raw.trim();
      if (!value) return;
      const key = value.toLocaleLowerCase("ru");
      const current = bag.get(key);
      if (current) current.count += 1;
      else bag.set(key, { label: canonical?.get(key) ?? value, count: 1 });
    };
    for (const movie of movies) {
      movie.genres.forEach((genre) => bump(genreCounts, genre, genreCanon));
      movie.country
        .split(",")
        .forEach((country) => bump(countryCounts, country));
    }
    const genres = [...genreCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map((entry) => [entry.label, entry.count] as const);
    const countries = [...countryCounts.values()]
      .sort((a, b) => b.count - a.count)
      .map((entry) => [entry.label, entry.count] as const);

    const ratings = Array.from({ length: 10 }, (_, index) => ({
      value: index + 1,
      count: movies.filter((movie) => movie.rating === index + 1).length,
    }));

    const typesStats = types.map((type) => ({
      type: type.id,
      count: movies.filter((movie) => movie.type === type.id).length,
    }));

    const topRated = [...rated]
      .sort(
        (a, b) =>
          (b.rating ?? 0) - (a.rating ?? 0) ||
          b.updatedAt.localeCompare(a.updatedAt),
      )
      .slice(0, 5);

    const watching = movies
      .filter(
        (movie) =>
          movie.status === "watching" && (movie.episodesTotal ?? 0) > 0,
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 5);

    const movieIds = new Set(movies.map((movie) => movie.id));
    const months: { key: string; label: string; count: number }[] = [];
    const now = new Date();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      months.push({
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
        label: new Intl.DateTimeFormat("ru-RU", { month: "short" }).format(
          date,
        ),
        count: 0,
      });
    }
    for (const entry of history) {
      if (!movieIds.has(entry.movieId)) continue;
      const month = months.find((item) => entry.at.startsWith(item.key));
      if (month) month.count += 1;
    }

    const episodesWatched = movies.reduce(
      (sum, movie) => sum + watchedEpisodes(movie),
      0,
    );

    let longest: { movie: Movie; minutes: number } | null = null;
    for (const movie of movies) {
      const minutesForMovie = movie.episodesTotal
        ? totalEpisodes(movie) * (movie.episodeDurationMin ?? 0)
        : movie.durationMin ?? 0;
      if (!longest || minutesForMovie > longest.minutes) {
        longest = { movie, minutes: minutesForMovie };
      }
    }

    const firstMovie = [...movies].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    )[0];

    const collectionCounts = new Map<string, number>();
    for (const movie of movies) {
      const name = movie.collection.trim();
      if (!name) continue;
      collectionCounts.set(name, (collectionCounts.get(name) ?? 0) + 1);
    }
    const collections = [...collectionCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    const yearCounts = new Map<number, number>();
    for (const movie of movies) {
      if (!movie.year) continue;
      yearCounts.set(movie.year, (yearCounts.get(movie.year) ?? 0) + 1);
    }
    const years = [...yearCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    const oldestYear = [...movies]
      .filter((movie) => movie.year > 0)
      .sort((a, b) => a.year - b.year)[0]?.year;

    const wantCount = statusCounts.want + statusCounts.watching;
    const ratedPercent = movies.length
      ? Math.round((rated.length / movies.length) * 100)
      : 0;

    return {
      watched,
      rated,
      minutes,
      avgRating,
      recent,
      statusCounts,
      genres,
      countries,
      ratings,
      types: typesStats,
      topRated,
      watching,
      months,
      episodesWatched,
      longest,
      firstMovie,
      collections,
      years,
      oldestYear,
      wantCount,
      ratedPercent,
      duplicates: findDuplicateGroups(movies),
    };
  }, [movies, history, types, ownerStatuses]);

  if (movies.length === 0) {
    return (
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
        <EmptyState
          icon={<Library className="h-6 w-6" />}
          title="Статистика появится вместе с первым тайтлом"
          description={
            canAdd
              ? "Добавьте фильм или сериал — и здесь появятся часы просмотра, любимые жанры, распределение оценок и другие цифры."
              : "Владелец листа ещё не добавил тайтлы или не открыл к ним доступ."
          }
          action={
            canAdd ? (
              <Button variant="primary" onClick={onAddMovie}>
                Добавить тайтл
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const watchedPercent = movies.length
    ? Math.round((stats.watched.length / movies.length) * 100)
    : 0;
  const maxGenre = stats.genres[0]?.[1] ?? 1;
  const maxRating = Math.max(...stats.ratings.map((item) => item.count), 1);
  const maxActivity = Math.max(...stats.months.map((item) => item.count), 1);
  const maxType = Math.max(...stats.types.map((item) => item.count), 1);
  const maxCollection = Math.max(
    ...stats.collections.map((item) => item[1]),
    1,
  );
  const maxYear = Math.max(...stats.years.map((item) => item[1]), 1);

  let cursor = 0;
  const donutParts: string[] = [];
  for (const status of ownerStatuses) {
    if (stats.statusCounts[status.id] === 0) continue;
    const percent = (stats.statusCounts[status.id] / movies.length) * 100;
    donutParts.push(
      `${status.color} ${cursor}% ${cursor + percent}%`,
    );
    cursor += percent;
  }
  const donut = donutParts.length
    ? `conic-gradient(from -90deg, ${donutParts.join(", ")})`
    : "conic-gradient(var(--surface-3) 0 100%)";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 px-1">
        <h2 className="font-display text-[15px] font-medium tracking-tight text-ink">
          Статистика
        </h2>
        {ownerName && (
          <Badge tone="accent">
            Лист · {ownerName}
          </Badge>
        )}
        <span className="text-[10px] text-faint">
          Все цифры ниже относятся к этому листу.
        </span>
      </div>

      <div className="rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-soft">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBlocksOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 py-1 text-[10.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-ink"
            aria-expanded={blocksOpen}
          >
            <Settings2 className="h-3.5 w-3.5 text-accent" />
            Настроить блоки
            <span className="text-faint">
              {visibleCount}/{BLOCKS.length}
            </span>
          </button>
          <span className="text-[9.5px] leading-relaxed text-faint">
            Статистика считается по доступным вам тайтлам. Настройка блоков
            хранится в этом браузере.
          </span>
        </div>
        {blocksOpen && (
          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-line pt-2">
            {BLOCKS.map((block) => {
              const active = show(block.id);
              return (
                <button
                  key={block.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setBlocks((prev) => ({
                      ...prev,
                      [block.id]: !active,
                    }))
                  }
                  className={cn(
                    "rounded-lg border px-2 py-1 text-[10px] font-semibold transition",
                    active
                      ? "border-accent/35 bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-faint hover:text-ink",
                  )}
                >
                  {block.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setBlocks(ALL_BLOCKS_ON)}
              className="rounded-lg border border-dashed border-line px-2 py-1 text-[10px] font-semibold text-muted transition hover:text-ink"
            >
              Показать все
            </button>
          </div>
        )}
      </div>

      {show("cards") && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={<Library className="h-4 w-4" />}
            label="Всего на полке"
            value={movies.length}
            hint={
              stats.recent > 0
                ? `+${stats.recent} за последние 30 дней`
                : "Пополняйте полку — цифры любят компании"
            }
          />
          <StatCard
            icon={<Eye className="h-4 w-4" />}
            label="Посмотрено"
            value={stats.watched.length}
            hint={
              <div className="flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
                  <div
                    className="h-full rounded-full bg-positive"
                    style={{ width: `${watchedPercent}%` }}
                  />
                </div>
                <span className="tabular-nums text-faint">
                  {watchedPercent}%
                </span>
              </div>
            }
          />
          <StatCard
            icon={<Clock3 className="h-4 w-4" />}
            label="Часов просмотра"
            value={formatHours(stats.minutes)}
            hint={`${stats.episodesWatched} ${plural(
              stats.episodesWatched,
              "серия",
              "серии",
              "серий",
            )} просмотрено`}
          />
          <StatCard
            icon={<Star className="h-4 w-4" />}
            label="Средняя оценка"
            value={
              stats.rated.length
                ? stats.avgRating.toFixed(1).replace(".", ",")
                : "—"
            }
            hint={
              stats.rated.length
                ? `${stats.rated.length} ${plural(
                    stats.rated.length,
                    "тайтл",
                    "тайтла",
                    "тайтлов",
                  )} с оценкой · ${stats.ratedPercent}% полки`
                : "Поставьте первую оценку в таблице"
            }
          />
        </div>
      )}

      {show("cards") && (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
            Ждут просмотра
          </p>
          <p className="mt-1 font-display text-[20px] font-medium leading-none text-ink">
            {stats.wantCount}
          </p>
          <p className="mt-1 text-[10px] text-muted">
            «Хочу» и «Смотрю» вместе
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
            Оценено
          </p>
          <p className="mt-1 font-display text-[20px] font-medium leading-none text-ink">
            {stats.ratings.reduce((sum, item) => sum + item.count, 0)}
          </p>
          <p className="mt-1 text-[10px] text-muted">
            {stats.ratedPercent}% всей полки
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
            Коллекций
          </p>
          <p className="mt-1 font-display text-[20px] font-medium leading-none text-ink">
            {stats.collections.length}
          </p>
          <p className="mt-1 truncate text-[10px] text-muted">
            {stats.collections[0]?.[0] ?? "Пока нет коллекций"}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
            Стран на полке
          </p>
          <p className="mt-1 font-display text-[20px] font-medium leading-none text-ink">
            {stats.countries.length}
          </p>
          <p className="mt-1 truncate text-[10px] text-muted">
            {stats.countries[0]?.[0] ?? "Страна не указана"}
          </p>
        </div>
      </div>
      )}

      <div className="grid gap-3 xl:grid-cols-3">
        {show("genres") && (
          <Panel
          title="Любимые жанры"
          subtitle="Что чаще всего оказывается на полке"
          action={<Badge tone="neutral">{stats.genres.length} жанров</Badge>}
          className="xl:col-span-2"
        >
          {stats.genres.length ? (
            <div className="space-y-2">
              {stats.genres.map(([genre, count], index) => (
                <div key={genre} className="flex items-center gap-3">
                  <span className="w-4 shrink-0 text-right text-[9px] font-semibold tabular-nums text-faint">
                    {index + 1}
                  </span>
                  <span className="w-[104px] shrink-0 truncate text-[11.5px] font-medium text-ink">
                    {genre}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-3">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{
                        width: `${Math.max(6, (count / maxGenre) * 100)}%`,
                        background:
                          index === 0
                            ? "var(--accent)"
                            : "color-mix(in srgb, var(--accent) 48%, transparent)",
                      }}
                    />
                  </div>
                  <span className="w-5 shrink-0 text-right text-[10px] font-semibold tabular-nums text-muted">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-[11px] text-faint">
              Добавьте жанры в карточки — здесь появится рейтинг.
            </p>
          )}
        </Panel>
        )}

        {show("statuses") && (
          <Panel title="Статусы" subtitle="Чем занята полка сейчас">
          <div className="flex items-center gap-5">
            <div className="relative h-[124px] w-[124px] shrink-0">
              <div
                className="h-full w-full rounded-full"
                style={{ background: donut }}
              />
              <div className="absolute inset-[17px] flex flex-col items-center justify-center rounded-full border border-line bg-surface">
                <span className="font-display text-[22px] font-medium leading-none text-ink">
                  {movies.length}
                </span>
                <span className="mt-1 text-[8.5px] uppercase tracking-wider text-faint">
                  тайтлов
                </span>
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              {ownerStatuses.map((status) => (
                <div
                  key={status.id}
                  className="flex items-center justify-between gap-2 text-[10.5px]"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ background: status.color }}
                    />
                    <span className="truncate text-muted">
                      {status.label}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {stats.statusCounts[status.id]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Panel>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        {show("ratings") && (
        <Panel
          title="Распределение оценок"
          subtitle="Оценки от 1 до 10"
          action={
            stats.rated.length ? (
              <Badge tone="accent">
                средняя {stats.avgRating.toFixed(1).replace(".", ",")}
              </Badge>
            ) : undefined
          }
          className="xl:col-span-2"
        >
          <div className="flex h-[150px] items-end gap-1.5 px-1">
            {stats.ratings.map((item) => {
              const height =
                item.count > 0
                  ? Math.max(8, (item.count / maxRating) * 100)
                  : 2;
              const strong = item.value >= 8;
              return (
                <div
                  key={item.value}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                  title={`${item.value}: ${item.count} ${plural(
                    item.count,
                    "тайтл",
                    "тайтла",
                    "тайтлов",
                  )}`}
                >
                  <span
                    className={cn(
                      "text-[9px] font-semibold tabular-nums",
                      item.count ? "text-muted" : "text-transparent",
                    )}
                  >
                    {item.count || 0}
                  </span>
                  <div
                    className={cn(
                      "w-full rounded-t-[4px] transition-all duration-500",
                      item.count === 0 && "opacity-30",
                    )}
                    style={{
                      height: `${height}%`,
                      background: strong
                        ? "var(--accent)"
                        : "color-mix(in srgb, var(--accent) 38%, transparent)",
                    }}
                  />
                  <span className="text-[9px] tabular-nums text-faint">
                    {item.value}
                  </span>
                </div>
              );
            })}
          </div>
        </Panel>
        )}

        {show("top") && (
        <Panel
          title="Топ по оценке"
          subtitle="Лучшее из того, что уже отмечено"
          action={
            <Trophy className="h-3.5 w-3.5 text-accent" />
          }
        >
          {stats.topRated.length ? (
            <div className="space-y-2">
              {stats.topRated.map((movie) => (
                <button
                  key={movie.id}
                  type="button"
                  onClick={() => onOpenMovie(movie)}
                  className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left transition hover:bg-surface-2"
                >
                  <Poster
                    movie={movie}
                    variant="xs"
                    customTypes={types}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-semibold text-ink">
                      {movie.title}
                    </span>
                    <span className="mt-0.5 block text-[9.5px] text-faint">
                      {movie.year} · {typeLabel(movie.type, types)}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-bold tabular-nums text-accent">
                    <Star className="h-3 w-3 fill-current" />
                    {movie.rating}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-[11px] leading-relaxed text-faint">
              Пока нет оценок. Поставьте их в таблице — топ соберётся сам.
            </p>
          )}
        </Panel>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        {show("activity") && (
        <Panel
          title="Активность"
          subtitle="Изменения в таблице за последние 6 месяцев"
          action={<Flame className="h-3.5 w-3.5 text-accent" />}
          className="xl:col-span-2"
        >
          <div className="flex h-[130px] items-end gap-3 px-1">
            {stats.months.map((month, index) => {
              const height = Math.max(4, (month.count / maxActivity) * 100);
              const isCurrent = index === stats.months.length - 1;
              return (
                <div
                  key={month.key}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                  title={`${month.label}: ${month.count} изменений`}
                >
                  <span className="text-[9px] font-semibold tabular-nums text-faint">
                    {month.count || ""}
                  </span>
                  <div
                    className="w-full max-w-[42px] rounded-t-md transition-all"
                    style={{
                      height: `${height}%`,
                      background: isCurrent
                        ? "var(--accent)"
                        : "color-mix(in srgb, var(--accent) 28%, transparent)",
                    }}
                  />
                  <span className="text-[9px] capitalize text-faint">
                    {month.label}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[9.5px] text-faint">
            Считаются добавления и правки полей — чтобы видеть, как живёт полка.
          </p>
        </Panel>
        )}

        {show("types") && (
        <Panel title="По типам" subtitle="Фильмы, сериалы и не только">
          <div className="space-y-2.5">
            {stats.types
              .filter((item) => item.count > 0)
              .map((item) => {
                const Icon = TYPE_ICONS[item.type] ?? Film;
                return (
                  <div key={item.type} className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-faint">
                      <Icon className="h-3 w-3" />
                    </span>
                    <span className="w-[92px] shrink-0 truncate text-[11px] font-medium text-ink">
                      {typeLabel(item.type, types)}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className="h-full rounded-full bg-accent/70"
                        style={{
                          width: `${Math.max(6, (item.count / maxType) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="w-4 text-right text-[10px] font-semibold tabular-nums text-muted">
                      {item.count}
                    </span>
                  </div>
                );
              })}
          </div>
        </Panel>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        {show("watching") && (
        <Panel
          title="Смотрю сейчас"
          subtitle="Что ждёт следующей серии"
          action={
            <Badge tone="accent">
              {stats.watching.length} {plural(
                stats.watching.length,
                "тайтл",
                "тайтла",
                "тайтлов",
              )}
            </Badge>
          }
        >
          {stats.watching.length ? (
            <div className="space-y-3">
              {stats.watching.map((movie) => {
                const total = totalEpisodes(movie);
                const watched = watchedEpisodes(movie);
                return (
                  <button
                    key={movie.id}
                    type="button"
                    onClick={() => onOpenMovie(movie)}
                    className="flex w-full items-center gap-2.5 text-left"
                  >
                    <Poster
                      movie={movie}
                      variant="xs"
                      customTypes={types}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[11.5px] font-semibold text-ink">
                          {movie.title}
                        </span>
                        <span className="shrink-0 text-[9.5px] tabular-nums text-faint">
                          {watched}/{total}
                        </span>
                      </span>
                      <ProgressBar
                        value={total ? (watched / total) * 100 : 0}
                        className="mt-1.5 h-1"
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-6 text-center">
              <Tv className="mx-auto mb-2 h-5 w-5 text-faint" />
              <p className="text-[11px] text-faint">
                Нет начатых сериалов. Отметьте статус «Смотрю» в таблице.
              </p>
            </div>
          )}
        </Panel>
        )}

        {show("records") && (
        <Panel title="Маленькие рекорды" subtitle="Факты, которые собрались сами">
          <ul className="space-y-2.5">
            <li className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-accent">
                <Clapperboard className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 text-[11px] text-muted">
                Любимый жанр
              </span>
              <span className="max-w-[45%] truncate text-[11px] font-semibold text-ink">
                {stats.genres[0]?.[0] ?? "—"}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-accent">
                <Clock3 className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 text-[11px] text-muted">
                Самый долгий тайтл
              </span>
              <span
                className="max-w-[45%] truncate text-[11px] font-semibold text-ink"
                title={stats.longest?.movie.title}
              >
                {stats.longest?.movie.title ?? "—"}
                {stats.longest?.minutes
                  ? ` · ${formatHours(stats.longest.minutes)}`
                  : ""}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-accent">
                <Globe2 className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 text-[11px] text-muted">
                Чаще всего из
              </span>
              <span className="max-w-[45%] truncate text-[11px] font-semibold text-ink">
                {stats.countries[0]?.[0] ?? "—"}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-accent">
                <CalendarDays className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 text-[11px] text-muted">
                Первый тайтл
              </span>
              <span
                className="max-w-[45%] truncate text-[11px] font-semibold text-ink"
                title={stats.firstMovie?.title}
              >
                {stats.firstMovie
                  ? `${stats.firstMovie.title} · ${formatDate(stats.firstMovie.createdAt, false)}`
                  : "—"}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-accent">
                <CalendarRange className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 text-[11px] text-muted">
                Самый старый фильм
              </span>
              <span className="max-w-[45%] truncate text-[11px] font-semibold text-ink">
                {stats.oldestYear ? `${stats.oldestYear} год` : "—"}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-accent">
                <Layers3 className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 text-[11px] text-muted">
                Крупнейшая коллекция
              </span>
              <span
                className="max-w-[45%] truncate text-[11px] font-semibold text-ink"
                title={stats.collections[0]?.[0]}
              >
                {stats.collections[0]
                  ? `${stats.collections[0][0]} · ${stats.collections[0][1]}`
                  : "—"}
              </span>
            </li>
          </ul>
        </Panel>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        {show("countries") && (
          <Panel
            title="Страны"
            subtitle="Откуда тайтлы на полке"
            action={<Globe2 className="h-3.5 w-3.5 text-accent" />}
          >
            {stats.countries.length ? (
              <div className="space-y-2">
                {stats.countries.slice(0, 8).map(([country, count], index) => {
                  const max = Math.max(stats.countries[0]?.[1] ?? 1, 1);
                  return (
                    <div key={country} className="flex items-center gap-2.5">
                      <span className="w-[104px] shrink-0 truncate text-[11px] font-medium text-ink">
                        {country}
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(6, (count / max) * 100)}%`,
                            background:
                              index === 0
                                ? "var(--accent)"
                                : "color-mix(in srgb, var(--accent) 40%, transparent)",
                          }}
                        />
                      </div>
                      <span className="w-5 text-right text-[10px] font-semibold tabular-nums text-muted">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="py-8 text-center text-[11px] text-faint">
                Страны появятся, когда их заполнит TMDb.
              </p>
            )}
          </Panel>
        )}

        {show("years") && (
          <Panel
            title="Годы выхода"
            subtitle="Какие годы чаще на полке"
            action={<CalendarRange className="h-3.5 w-3.5 text-accent" />}
          >
            {stats.years.length ? (
              <div className="space-y-2">
                {stats.years.map(([year, count], index) => (
                  <div key={year} className="flex items-center gap-2.5">
                    <span className="w-[52px] shrink-0 text-[11px] font-semibold tabular-nums text-ink">
                      {year}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(6, (count / maxYear) * 100)}%`,
                          background:
                            index === 0
                              ? "var(--accent)"
                              : "color-mix(in srgb, var(--accent) 40%, transparent)",
                        }}
                      />
                    </div>
                    <span className="w-5 text-right text-[10px] font-semibold tabular-nums text-muted">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-8 text-center text-[11px] text-faint">
                Укажите год выхода — здесь появится распределение.
              </p>
            )}
          </Panel>
        )}

        {show("collections") && (
          <Panel
            title="Коллекции"
            subtitle="Сериалы и циклы целиком"
            action={<Layers3 className="h-3.5 w-3.5 text-accent" />}
          >
            {stats.collections.length ? (
              <div className="space-y-2">
                {stats.collections.map(([name, count], index) => (
                  <div key={name} className="flex items-center gap-2.5">
                    <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink">
                      {name}
                    </span>
                    <div className="h-1.5 w-[54px] shrink-0 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(8, (count / maxCollection) * 100)}%`,
                          background:
                            index === 0
                              ? "var(--accent)"
                              : "color-mix(in srgb, var(--accent) 40%, transparent)",
                        }}
                      />
                    </div>
                    <span className="w-5 text-right text-[10px] font-semibold tabular-nums text-muted">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-8 text-center text-[11px] leading-relaxed text-faint">
                Коллекции можно добавить целиком из TMDb во вкладке «Списки и
                коллекции».
              </p>
            )}
          </Panel>
        )}

        {show("duplicates") && (
          <Panel
            title="Дубликаты на полке"
            subtitle="Один и тот же тайтл записан дважды"
            action={<Layers3 className="h-3.5 w-3.5 text-accent" />}
            className="lg:col-span-2"
          >
            {stats.duplicates.length ? (
              <div className="space-y-3">
                {stats.duplicates.map((group) => (
                  <div
                    key={group.key}
                    className="rounded-xl border border-line bg-surface-2/40 p-2.5"
                  >
                    <p className="mb-1.5 text-[10px] font-semibold text-muted">
                      {group.reason === "tmdb"
                        ? `Совпадение по TMDb — ${plural(group.movies.length, "запись", "записи", "записей")} на один тайтл`
                        : `Одинаковое название и год — ${plural(group.movies.length, "запись", "записи", "записей")}`}
                    </p>
                    <div className="space-y-1.5">
                      {group.movies.map((dupe) => (
                        <button
                          key={dupe.id}
                          type="button"
                          onClick={() => onOpenMovie(dupe)}
                          className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-left transition hover:border-accent/40"
                        >
                          <Poster movie={dupe} variant="xs" customTypes={types} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11px] font-semibold text-ink">
                              {dupe.title}
                            </span>
                            <span className="block text-[9px] text-faint">
                              {dupe.year || "—"} · {typeLabel(dupe.type, types)} ·
                              добавлен {formatDate(dupe.createdAt)}
                            </span>
                          </span>
                          <span className="shrink-0 text-[9.5px] text-faint">
                            открыть
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="text-[9.5px] leading-relaxed text-faint">
                  Откройте лишнюю копию в карточке и удалите её — останется одна.
                </p>
              </div>
            ) : (
              <p className="py-8 text-center text-[11px] leading-relaxed text-faint">
                Дубликатов не нашлось. Проверяем по номеру TMDb и по
                названию с годом.
              </p>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
