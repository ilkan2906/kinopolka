"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Clapperboard,
  Clock3,
  History,
  Loader2,
  Search,
  Sparkles,
  Star,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { FIELD_LABELS, STATUS_LABELS } from "@/lib/constants";
import type { HistoryEntry, Movie, TypeDef, User } from "@/lib/types";
import { cleanupRange, type CleanupPreset } from "@/lib/watch-progress";
import { cn, formatHistoryValue, plural, relativeTime } from "@/lib/utils";
import { Poster } from "./poster";
import { Avatar, Badge, Button } from "./ui";

type FeedFilter = "all" | "created" | "status" | "rating" | "episodes" | "notes";
// Лента хранит события только за последнюю неделю: старое чистится в базе
// по расписанию, а периодов больше двух — «сегодня» и «7 дней».
type PeriodFilter = "today" | "7d";

// Что не показываем в ленте: списки и коллекции — это внутренняя раскладка
// полки, а не событие «посмотрел/оценил». В карточке тайтла эти изменения
// по-прежнему видны в истории.
const HIDDEN_FIELDS = new Set([
  "collection",
  "collectionTmdbId",
  "listIds",
  "listOnly",
  "tags",
  // Служебные отметки просмотра на сайте — не события для ленты.
  "watchSeason",
  "watchEpisode",
  "watchMinute",
  "watchedAt",
]);

const FILTERS: { id: FeedFilter; label: string; fields: string[] }[] = [
  { id: "all", label: "Всё", fields: [] },
  { id: "created", label: "Добавления", fields: ["created"] },
  { id: "status", label: "Статусы", fields: ["status"] },
  { id: "rating", label: "Оценки", fields: ["rating"] },
  {
    id: "episodes",
    label: "Серии",
    fields: [
      "seasonCurrent",
      "episodesTotal",
      "episodeCurrent",
      "durationMin",
    ],
  },
  { id: "notes", label: "Заметки", fields: ["comment", "genres"] },
];

const PERIODS: { id: PeriodFilter; label: string }[] = [
  { id: "7d", label: "За 7 дней" },
  { id: "today", label: "Сегодня" },
];

const PAGE = 60;
// Фиксируем «сейчас» один раз за загрузку модуля, чтобы рендер оставался
// чистым (без Date.now внутри компонента).
const NOW = Date.now();

function dayLabel(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const startOf = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diff = Math.round((startOf(today) - startOf(date)) / 86_400_000);
  if (diff === 0) return "Сегодня";
  if (diff === 1) return "Вчера";
  if (diff < 7) return "На этой неделе";
  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

function actionText(entry: HistoryEntry) {
  if (entry.field === "created") return "добавил(а) на полку";
  if (entry.field === "status") {
    const next = STATUS_LABELS[entry.newValue as keyof typeof STATUS_LABELS];
    return next ? `поставил(а) статус «${next}»` : "сменил(а) статус";
  }
  if (entry.field === "rating") {
    return entry.newValue
      ? `поставил(а) оценку ${entry.newValue}/10`
      : "убрал(а) оценку";
  }
  return `изменил(а) «${FIELD_LABELS[entry.field] ?? entry.field}»`;
}

function inputDay(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatDay(value: string) {
  if (!value) return "…";
  const [year, month, day] = value.split("-");
  return `${day}.${month}.${year}`;
}

export function ActivityView({
  movies,
  history,
  users,
  types,
  currentUserId,
  canDeleteHistory = false,
  onDeleteHistoryRange,
  onOpenMovie,
}: {
  movies: Movie[];
  history: HistoryEntry[];
  users: User[];
  types: TypeDef[];
  currentUserId: string;
  canDeleteHistory?: boolean;
  onDeleteHistoryRange?: (from: string, to: string) => number | Promise<number>;
  onOpenMovie: (movie: Movie) => void;
}) {
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [person, setPerson] = useState<string>("all");
  const [period, setPeriod] = useState<PeriodFilter>("7d");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupFrom, setCleanupFrom] = useState(() =>
    inputDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  const [cleanupTo, setCleanupTo] = useState(() => inputDay(new Date()));
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState("");
  const [cleanupPreset, setCleanupPreset] = useState<CleanupPreset | null>(null);
  const earliestEntry = useMemo(
    () =>
      history.reduce<string | null>(
        (min, entry) => (!min || entry.at < min ? entry.at : min),
        null,
      ),
    [history],
  );
  const applyPreset = (preset: CleanupPreset) => {
    const [from, to] = cleanupRange(preset, new Date(), earliestEntry);
    setCleanupFrom(from);
    setCleanupTo(to);
    setCleanupPreset(preset);
    setCleanupNotice("");
  };

  const movieById = useMemo(() => {
    const map = new Map<string, Movie>();
    for (const movie of movies) map.set(movie.id, movie);
    return map;
  }, [movies]);

  const people = useMemo(() => {
    const ids = new Set(history.map((entry) => entry.userId));
    return users
      .filter((user) => ids.has(user.id))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }, [history, users]);

  const cutoff = useMemo(() => {
    if (period === "today") {
      const now = new Date(NOW);
      return new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      ).getTime();
    }
    return NOW - 7 * 86_400_000;
  }, [period]);

  const activePerson = person === "me" ? currentUserId : person;
  const needle = query.trim().toLocaleLowerCase("ru");

  const entries = useMemo(() => {
    const active = FILTERS.find((item) => item.id === filter);
    return history
      .filter((entry) => !HIDDEN_FIELDS.has(entry.field))
      .filter((entry) => movieById.has(entry.movieId))
      .filter((entry) =>
        active && active.fields.length > 0
          ? active.fields.includes(entry.field)
          : true,
      )
      .filter(
        (entry) =>
          activePerson === "all" || entry.userId === activePerson,
      )
      .filter((entry) =>
        cutoff === 0 ? true : new Date(entry.at).getTime() >= cutoff,
      )
      .filter((entry) => {
        if (!needle) return true;
        const movie = movieById.get(entry.movieId);
        const user = users.find((item) => item.id === entry.userId);
        const haystack = [
          movie?.title ?? "",
          movie?.originalTitle ?? "",
          user?.name ?? "",
          actionText(entry),
          FIELD_LABELS[entry.field] ?? "",
          entry.newValue ?? "",
        ]
          .join(" ")
          .toLocaleLowerCase("ru");
        return haystack.includes(needle);
      })
      .sort((a, b) => b.at.localeCompare(a.at));
  }, [
    history,
    movieById,
    filter,
    activePerson,
    cutoff,
    needle,
    users,
  ]);

  const hasExtraFilters =
    person !== "all" || period !== "7d" || query.trim() !== "";

  const resetExtraFilters = () => {
    setPerson("all");
    setPeriod("7d");
    setQuery("");
    setShown(PAGE);
  };

  const handleCleanup = async () => {
    if (!onDeleteHistoryRange) return;
    if (!cleanupFrom || !cleanupTo || cleanupFrom > cleanupTo) {
      setCleanupNotice("Дата «с» должна быть не позже даты «по».");
      return;
    }
    if (
      !window.confirm(
        `Удалить историю за ${formatDay(cleanupFrom)}–${formatDay(cleanupTo)}? Это действие нельзя отменить.`,
      )
    ) {
      return;
    }
    setCleanupBusy(true);
    setCleanupNotice("");
    try {
      const removed = await onDeleteHistoryRange(cleanupFrom, cleanupTo);
      setCleanupNotice(
        removed > 0
          ? `Удалено событий: ${removed}. Записи удалены из базы навсегда. Свободное место в файле базы может не увеличиться сразу: PostgreSQL помечает страницы как свободные и переиспользует их для новых записей, а физический размер уменьшается только после обслуживания базы (VACUUM).`
          : "За этот диапазон событий не было.",
      );
      setShown(PAGE);
    } catch {
      setCleanupNotice(
        "Не удалось удалить историю. Проверьте подключение и попробуйте ещё раз.",
      );
    } finally {
      setCleanupBusy(false);
    }
  };

  const grouped = useMemo(() => {
    const groups: { label: string; items: HistoryEntry[] }[] = [];
    for (const entry of entries.slice(0, shown)) {
      const label = dayLabel(entry.at);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(entry);
      else groups.push({ label, items: [entry] });
    }
    return groups;
  }, [entries, shown]);

  const week = useMemo(() => {
    const border = NOW - 7 * 86_400_000;
    const fresh = entries.filter((entry) => new Date(entry.at).getTime() >= border);
    return {
      total: fresh.length,
      added: fresh.filter((entry) => entry.field === "created").length,
      rated: fresh.filter((entry) => entry.field === "rating").length,
      people: new Set(fresh.map((entry) => entry.userId)).size,
    };
  }, [entries]);

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-4">
        {[
          {
            label: "События за неделю",
            value: week.total,
            icon: History,
          },
          { label: "Добавлено", value: week.added, icon: Clapperboard },
          { label: "Поставлено оценок", value: week.rated, icon: Star },
          { label: "Активных людей", value: week.people, icon: UsersRound },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-soft"
            >
              <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
                <Icon className="h-3 w-3 text-accent" />
                {card.label}
              </p>
              <p className="mt-1 font-display text-[20px] font-medium leading-none text-ink">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-line bg-surface shadow-soft">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2.5">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setFilter(item.id);
                setShown(PAGE);
              }}
              className={cn(
                "rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition",
                filter === item.id
                  ? "border-accent/35 bg-accent-soft text-accent"
                  : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
          <span className="ml-auto text-[10px] text-faint">
            {entries.length}{" "}
            {plural(entries.length, "событие", "события", "событий")}
          </span>
          {canDeleteHistory && onDeleteHistoryRange && (
            <button
              type="button"
              onClick={() => {
                setCleanupOpen((value) => !value);
                setCleanupNotice("");
              }}
              aria-expanded={cleanupOpen}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition",
                cleanupOpen
                  ? "border-negative/40 bg-negative/10 text-negative"
                  : "border-line bg-surface-2 text-faint hover:border-negative/30 hover:text-negative",
              )}
            >
              <Trash2 className="h-3 w-3" />
              Очистить историю
            </button>
          )}
        </div>

        {cleanupOpen && canDeleteHistory && onDeleteHistoryRange && (
          <div className="border-b border-line bg-negative/[0.04] px-3 py-2.5">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-negative">
                Быстро:
              </span>
              {([
                ["today", "Сегодня"],
                ["7d", "7 дней"],
                ["30d", "30 дней"],
                ["all", "За всё время"],
              ] as [CleanupPreset, string][]).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  aria-pressed={cleanupPreset === preset}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[10px] font-semibold transition",
                    cleanupPreset === preset
                      ? "border-negative/50 bg-negative/15 text-negative"
                      : "border-line bg-surface-2 text-muted hover:border-negative/30 hover:text-negative",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="mr-1 flex items-center gap-1.5 self-center text-[10px] font-bold uppercase tracking-wider text-negative">
                <Trash2 className="h-3.5 w-3.5" />
                Диапазон дат
              </div>
              <label className="block">
                <span className="label">С</span>
                <input
                  type="date"
                  value={cleanupFrom}
                  max={cleanupTo || undefined}
                  onChange={(event) => {
                    setCleanupFrom(event.target.value);
                    setCleanupPreset(null);
                  }}
                  className="field h-7 w-auto py-0 text-[11px]"
                />
              </label>
              <label className="block">
                <span className="label">По</span>
                <input
                  type="date"
                  value={cleanupTo}
                  min={cleanupFrom || undefined}
                  onChange={(event) => {
                    setCleanupTo(event.target.value);
                    setCleanupPreset(null);
                  }}
                  className="field h-7 w-auto py-0 text-[11px]"
                />
              </label>
              <Button
                variant="secondary"
                size="sm"
                className="h-7 border-negative/30 text-negative hover:bg-negative/10"
                onClick={() => void handleCleanup()}
                disabled={cleanupBusy}
              >
                {cleanupBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="h-3 w-3" />
                )}
                {cleanupBusy ? "Удаляем…" : "Удалить за диапазон"}
              </Button>
              <span className="text-[10px] text-muted">
                {formatDay(cleanupFrom)}–{formatDay(cleanupTo)}
              </span>
            </div>
            {cleanupNotice && (
              <p className="mt-1.5 text-[10.5px] font-medium text-muted">
                {cleanupNotice}
              </p>
            )}
            <p className="mt-1 text-[9.5px] leading-relaxed text-faint">
              Доступно только владельцу полки. Удалённые события исчезают у всех
              участников и не восстанавливаются. Свободное место в файле базы
              может не увеличиться сразу: PostgreSQL переиспользует освобождённые
              страницы, а размер файла уменьшается только после обслуживания базы
              (VACUUM).
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
          <div className="relative min-w-[150px] flex-1 sm:max-w-[240px]">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setShown(PAGE);
              }}
              placeholder="Поиск по тайтлу, человеку, действию"
              className="field h-7 py-0 pl-7 text-[11px]"
            />
          </div>
          <select
            value={person}
            onChange={(event) => {
              setPerson(event.target.value);
              setShown(PAGE);
            }}
            className="field h-7 w-auto min-w-[128px] py-0 text-[11px]"
            aria-label="Кто изменил"
          >
            <option value="all">Все люди</option>
            <option value="me">Только я</option>
            {people
              .filter((user) => user.id !== currentUserId)
              .map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
          </select>
          <select
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value as PeriodFilter);
              setShown(PAGE);
            }}
            className="field h-7 w-auto min-w-[124px] py-0 text-[11px]"
            aria-label="Период"
          >
            {PERIODS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          {hasExtraFilters && (
            <button
              type="button"
              onClick={resetExtraFilters}
              className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10.5px] font-semibold text-faint transition hover:text-ink"
            >
              <X className="h-3 w-3" />
              Сбросить
            </button>
          )}
        </div>

        {entries.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <Sparkles className="mx-auto mb-2 h-5 w-5 text-faint" />
            <p className="text-[11.5px] leading-relaxed text-faint">
              {hasExtraFilters
                ? "Под выбранные фильтры ничего не подошло. Попробуйте изменить период, человека или запрос."
                : "Пока тихо. Здесь появятся добавления, смены статусов и оценки — но только по тем листам, к которым у вас есть доступ."}
            </p>
            {hasExtraFilters && (
              <button
                type="button"
                onClick={resetExtraFilters}
                className="mt-2 text-[10.5px] font-semibold text-accent hover:underline"
              >
                Сбросить фильтры
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-line/70">
            {grouped.map((group) => (
              <section key={group.label}>
                <p className="sticky top-0 z-10 bg-surface/95 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-faint backdrop-blur">
                  {group.label}
                </p>
                <div className="divide-y divide-line/50">
                  {group.items.map((entry) => {
                    const movie = movieById.get(entry.movieId);
                    if (!movie) return null;
                    const user =
                      users.find((item) => item.id === entry.userId) ?? users[0];
                    const mine = entry.userId === currentUserId;
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center gap-2.5 px-3 py-2 transition hover:bg-surface-2/60"
                      >
                        {user && <Avatar user={user} size={26} />}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] leading-snug text-muted">
                            <span className="font-semibold text-ink">
                              {mine ? "Вы" : (user?.name ?? "Кто-то")}
                            </span>{" "}
                            {actionText(entry)}
                          </p>
                          <button
                            type="button"
                            onClick={() => onOpenMovie(movie)}
                            className="mt-0.5 flex max-w-full items-center gap-1 text-left text-[11px] font-semibold text-accent transition hover:underline"
                          >
                            <span className="truncate">{movie.title}</span>
                            <ArrowRight className="h-3 w-3 shrink-0 opacity-60" />
                          </button>
                          {entry.field !== "created" &&
                            entry.field !== "status" &&
                            entry.field !== "rating" && (
                              <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                                <span className="max-w-[160px] truncate rounded bg-surface-3 px-1.5 py-0.5 text-muted">
                                  {formatHistoryValue(entry.field, entry.oldValue)}
                                </span>
                                <ArrowRight className="h-2.5 w-2.5 shrink-0 text-faint" />
                                <span className="max-w-[160px] truncate rounded bg-accent-soft px-1.5 py-0.5 text-accent">
                                  {formatHistoryValue(entry.field, entry.newValue)}
                                </span>
                              </div>
                            )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Poster movie={movie} variant="xs" customTypes={types} />
                          <span
                            className="hidden text-[9.5px] text-faint sm:block"
                            title={new Date(entry.at).toLocaleString("ru-RU")}
                          >
                            <Clock3 className="mr-0.5 inline h-2.5 w-2.5" />
                            {relativeTime(entry.at)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {entries.length > shown && (
          <div className="border-t border-line p-3 text-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShown((prev) => prev + PAGE)}
            >
              Показать ещё {Math.min(PAGE, entries.length - shown)}
            </Button>
          </div>
        )}
      </div>

      <p className="flex items-start gap-1.5 px-1 text-[9.5px] leading-relaxed text-faint">
        <Badge tone="neutral" className="shrink-0">
          доступ
        </Badge>
        В ленте только те листы и тайтлы, которые вам открыты. Скрытые листы и
        скрытые люди сюда не попадают.
      </p>
    </div>
  );
}
