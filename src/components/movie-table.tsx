"use client";

import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  Film,
  History,
  Layers3,
  LayoutGrid,
  List as ListIcon,
  ListPlus,
  MousePointer2,
  Pencil,
  Plus,
  Send,
  Star,
  Table2,
  Trash2,
} from "lucide-react";
import { DEFAULT_COLUMN_WIDTHS, FIELD_LABELS } from "@/lib/constants";
import type {
  HistoryEntry,
  ListDef,
  Movie,
  MovieLayout,
  Settings,
  SortKey,
  SortState,
  StatusDef,
  TableColumnKey,
  TypeDef,
  User,
  WatchStatus,
} from "@/lib/types";
import {
  isWatchedStatus,
  optionsFromDefs,
  statusColorOf,
  statusLabelOf,
} from "@/lib/statuses";
import {
  allEpisodesPatch,
  cn,
  episodesInSeason,
  formatDateRange,
  formatHours,
  formatRuntime,
  formatSeriesPosition,
  isFullyWatched,
  missingKeyFieldLabels,
  namesLine,
  normalizeColumnOrder,
  plural,
  relativeTime,
  totalEpisodes,
  totalWatchedMinutes,
  watchedEpisodes,
  seriesProgress,
} from "@/lib/utils";
import { RatingValue, StatusPill, TypeChip } from "./badges";
import { HistoryPanel } from "./history-panel";
import { Poster, PosterSettingsContext } from "./poster";
import { PosterLightbox } from "./poster-lightbox";
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  MenuSelect,
  Popover,
  ProgressBar,
  Avatar,
} from "./ui";

const posterBySetting = { sm: "sm", md: "md", lg: "lg" } as const;

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  sort: SortState;
  onSort: (sort: SortState) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  return (
    <button
      type="button"
      onClick={() => {
        const nextDir: "asc" | "desc" = active
          ? sort.dir === "asc"
            ? "desc"
            : "asc"
          : sortKey === "title" || sortKey === "year"
            ? "asc"
            : "desc";
        onSort({ key: sortKey, dir: nextDir });
      }}
      className={cn(
        "th inline-flex items-center gap-1 transition hover:text-ink",
        active && "text-accent",
        className,
      )}
    >
      {label}
      {active ? (
        sort.dir === "asc" ? (
          <ArrowUp className="h-3 w-3" />
        ) : (
          <ArrowDown className="h-3 w-3" />
        )
      ) : (
        <ChevronsUpDown className="h-3 w-3 opacity-40" />
      )}
    </button>
  );
}

function ResizeHandle({
  column,
  onStart,
}: {
  column: TableColumnKey;
  onStart: (
    event: React.PointerEvent<HTMLSpanElement>,
    key: TableColumnKey,
  ) => void;
}) {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label="Изменить ширину столбца"
      title="Потяните, чтобы изменить ширину"
      onPointerDown={(event) => onStart(event, column)}
      onClick={(event) => event.stopPropagation()}
      className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none select-none border-r border-transparent transition hover:border-accent/50"
    />
  );
}

function HistoryTrigger({
  movieId,
  field,
  fields,
  entries,
  onRevert,
}: {
  movieId: string;
  field: string;
  fields?: string[];
  entries: HistoryEntry[];
  onRevert: (entryId: string) => void;
}) {
  const targets = fields ?? [field];
  const filtered = entries.filter(
    (entry) => entry.movieId === movieId && targets.includes(entry.field),
  );
  const label = fields
    ? fields.map((item) => FIELD_LABELS[item] ?? item).join(" и ")
    : (FIELD_LABELS[field] ?? field);

  return (
    <Popover
      anchorClassName="cell-history absolute right-1 top-1.5 z-10"
      align="end"
      width={334}
      trigger={
        <button
          type="button"
          aria-label={`История: ${label}`}
          title={`История: ${label}`}
          className="relative flex h-5 w-5 items-center justify-center rounded-md border border-line bg-surface/85 text-faint backdrop-blur transition hover:border-accent/40 hover:text-accent"
        >
          <History className="h-3 w-3" />
          {filtered.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-accent" />
          )}
        </button>
      }
    >
      <div className="p-1">
        <div className="flex items-center justify-between gap-2 border-b border-line px-2 pb-2 pt-1">
          <div>
            <p className="text-[9.5px] uppercase tracking-[0.12em] text-faint">
              История поля
            </p>
            <p className="mt-0.5 text-[12.5px] font-semibold text-ink">
              {label}
            </p>
          </div>
          <Badge tone={filtered.length ? "accent" : "neutral"}>
            {filtered.length}
          </Badge>
        </div>
        <HistoryPanel
          entries={filtered}
          onRevert={onRevert}
          showField={Boolean(fields)}
          className="px-2 pt-2.5"
          emptyText="Это поле ещё не меняли."
        />
      </div>
    </Popover>
  );
}

function StatusCell({
  movie,
  entries,
  readOnly,
  statuses,
  onUpdate,
  onRevert,
}: {
  movie: Movie;
  entries: HistoryEntry[];
  readOnly: boolean;
  statuses: StatusDef[];
  onUpdate: (patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
}) {
  const pill = (
    <StatusPill
      status={movie.status}
      label={statusLabelOf(statuses, statuses[0]?.ownerId ?? "", movie.status)}
      color={statusColorOf(statuses, statuses[0]?.ownerId ?? "", movie.status)}
    />
  );
  if (readOnly) {
    return <div className="px-1">{pill}</div>;
  }
  return (
    <div className="group relative pr-4">
      <MenuSelect
        value={movie.status}
        options={optionsFromDefs(statuses).map((option) => ({
          value: option.value,
          label: option.label,
        }))}
        width={215}
        onChange={(value) => {
          const next = value as WatchStatus;
          const watched = isWatchedStatus(next);
          // «Просмотрено» у сериала — это все серии. Иначе шкала показывала бы
          // 100%, а сезоны оставались бы неотмеченными.
          const series =
            movie.episodesTotal !== null || movie.seasonsTotal !== null;
          onUpdate(
            watched && series
              ? { ...allEpisodesPatch(movie), status: next }
              : { status: next },
          );
        }}
        trigger={
          <button
            type="button"
            className="inline-flex max-w-full items-center gap-0.5 rounded-full pr-0.5 transition hover:brightness-110"
          >
            {pill}
            <ChevronDown className="h-3 w-3 shrink-0 text-faint" />
          </button>
        }
      />
      <HistoryTrigger
        movieId={movie.id}
        field="status"
        entries={entries}
        onRevert={onRevert}
      />
    </div>
  );
}

function TypeCell({
  movie,
  entries,
  readOnly,
  types,
  onUpdate,
  onRevert,
}: {
  movie: Movie;
  entries: HistoryEntry[];
  readOnly: boolean;
  types: TypeDef[];
  onUpdate: (patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
}) {
  if (readOnly) {
    return <TypeChip type={movie.type} customTypes={types} />;
  }
  return (
    <div className="group relative pr-4">
      <MenuSelect
        value={movie.type}
        options={types.map((type) => ({
          value: type.id,
          label: type.label,
        }))}
        width={190}
        onChange={(value) => onUpdate({ type: value as Movie["type"] })}
        trigger={
          <button
            type="button"
            className="inline-flex max-w-full items-center gap-0.5 rounded transition hover:text-ink"
          >
            <TypeChip type={movie.type} customTypes={types} />
            <ChevronDown className="h-3 w-3 shrink-0 text-faint opacity-0 transition group-hover:opacity-100" />
          </button>
        }
      />
      <HistoryTrigger
        movieId={movie.id}
        field="type"
        entries={entries}
        onRevert={onRevert}
      />
    </div>
  );
}

function RatingCell({
  movie,
  entries,
  readOnly,
  onUpdate,
  onRevert,
}: {
  movie: Movie;
  entries: HistoryEntry[];
  readOnly: boolean;
  onUpdate: (patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
}) {
  if (readOnly) {
    return (
      <div className="px-1">
        <RatingValue value={movie.rating} />
      </div>
    );
  }
  return (
    <div className="group relative flex justify-start pr-4">
      <Popover
        width={206}
        align="start"
        trigger={
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-md px-1 py-1 transition hover:bg-surface-3"
          >
            <RatingValue value={movie.rating} />
            <ChevronDown className="h-3 w-3 text-faint opacity-0 transition group-hover:opacity-100" />
          </button>
        }
      >
        {(close) => (
          <div className="p-1.5">
            <div className="grid grid-cols-5 gap-1">
              {Array.from({ length: 10 }, (_, index) => index + 1).map(
                (value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      onUpdate({ rating: value });
                      close();
                    }}
                    className={cn(
                      "flex h-8 items-center justify-center rounded-md border text-[12px] font-semibold transition",
                      movie.rating === value
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line bg-surface-2 text-ink hover:border-accent/40 hover:text-accent",
                    )}
                  >
                    {value}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              className="menu-item mt-1 justify-center py-1.5 text-[11px]"
              onClick={() => {
                onUpdate({ rating: null });
                close();
              }}
            >
              Без оценки
            </button>
          </div>
        )}
      </Popover>
      <HistoryTrigger
        movieId={movie.id}
        field="rating"
        entries={entries}
        onRevert={onRevert}
      />
    </div>
  );
}

function EpisodesEditor({
  movie,
  onSave,
  close,
}: {
  movie: Movie;
  onSave: (patch: Partial<Movie>) => void;
  close: () => void;
}) {
  const seasons = Math.max(
    1,
    movie.seasonEpisodes?.length || movie.seasonsTotal || 1,
  );
  const [season, setSeason] = useState(Math.max(1, movie.seasonCurrent || 1));
  const [episode, setEpisode] = useState(Math.max(0, movie.episodeCurrent || 0));
  const perSeason = episodesInSeason(movie, season);
  const total = totalEpisodes(movie);
  // Прогресс в редакторе считаем по выбранной позиции, а не по статусу:
  // человек как раз двигает серию и должен видеть, куда он её поставил.
  let watched = 0;
  for (let index = 1; index < season; index += 1) {
    watched += episodesInSeason(movie, index);
  }
  watched += Math.min(perSeason, episode);
  const progress = total > 0 ? Math.min(100, (watched / total) * 100) : 0;

  return (
    <div className="p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-muted">
          Где вы остановились
        </p>
        <span className="text-[10px] tabular-nums text-faint">
          {watched} из {total}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {seasons > 1 && (
          <label className="block">
            <span className="label">Сезон</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-7 shrink-0 px-0"
                onClick={() =>
                  setSeason((value) => {
                    const next = Math.max(1, value - 1);
                    setEpisode((current) =>
                      Math.min(current, episodesInSeason(movie, next)),
                    );
                    return next;
                  })
                }
              >
                −
              </Button>
              <input
                type="number"
                min={1}
                max={seasons}
                value={season}
                onChange={(event) => {
                  const next = Math.min(
                    seasons,
                    Math.max(1, Number(event.target.value) || 1),
                  );
                  setSeason(next);
                  setEpisode((current) =>
                    Math.min(current, episodesInSeason(movie, next)),
                  );
                }}
                className="field h-8 min-w-0 flex-1 py-1 text-center text-[12px] font-bold tabular-nums"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-7 shrink-0 px-0"
                onClick={() =>
                  setSeason((value) => {
                    const next = Math.min(seasons, value + 1);
                    setEpisode((current) =>
                      Math.min(current, episodesInSeason(movie, next)),
                    );
                    return next;
                  })
                }
              >
                +
              </Button>
            </div>
          </label>
        )}
        <label className="block">
          <span className="label">
            Серия{perSeason > 0 ? ` из ${perSeason}` : ""}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-7 shrink-0 px-0"
              onClick={() => setEpisode((value) => Math.max(0, value - 1))}
            >
              −
            </Button>
            <input
              type="number"
              min={0}
              max={perSeason || undefined}
              value={episode}
              onChange={(event) =>
                setEpisode(
                  Math.min(
                    perSeason,
                    Math.max(0, Number(event.target.value) || 0),
                  ),
                )
              }
              className="field h-8 min-w-0 flex-1 py-1 text-center text-[12px] font-bold tabular-nums"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-7 shrink-0 px-0"
              onClick={() => setEpisode((value) => Math.min(perSeason, value + 1))}
            >
              +
            </Button>
          </div>
        </label>
      </div>

      {(movie.seasonEpisodes?.length ?? 0) > 0 && (
        <div className="mt-2 flex gap-1 overflow-x-auto pb-0.5">
          {movie.seasonEpisodes?.map((item) => (
            <button
              key={item.season}
              type="button"
              onClick={() => {
                setSeason(item.season);
                setEpisode((current) => Math.min(current, item.episodes));
              }}
              title={item.name || `Сезон ${item.season}`}
              className={cn(
                "shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold tabular-nums transition",
                item.season === season
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line bg-surface-2 text-muted hover:border-accent/40",
              )}
            >
              S{item.season} · {item.episodes}
            </button>
          ))}
        </div>
      )}

      <ProgressBar value={progress} className="mt-2.5" />
      <div className="mt-2 flex items-center justify-between">
        <button
          type="button"
          className="text-[10.5px] font-semibold text-accent hover:underline"
          onClick={() => {
            const patch = allEpisodesPatch(movie);
            setSeason(patch.seasonCurrent);
            setEpisode(patch.episodeCurrent);
          }}
        >
          Отметить все
        </button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            onSave({ seasonCurrent: season, episodeCurrent: episode });
            close();
          }}
        >
          Сохранить
        </Button>
      </div>
    </div>
  );
}

function EpisodesCell({
  movie,
  entries,
  readOnly,
  onUpdate,
  onRevert,
}: {
  movie: Movie;
  entries: HistoryEntry[];
  readOnly: boolean;
  onUpdate: (patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
}) {
  const total = totalEpisodes(movie);
  const watched = watchedEpisodes(movie);
  const progress = seriesProgress(movie);

  if (total === 0) {
    return (
      <div className="group relative pr-4">
        <span className="block px-1 text-[11.5px] tabular-nums text-muted">
          {formatRuntime(movie)}
        </span>
        {!readOnly && (
          <HistoryTrigger
            movieId={movie.id}
            field="durationMin"
            entries={entries}
            onRevert={onRevert}
          />
        )}
      </div>
    );
  }

  const body = (
    <>
      <span className="flex items-baseline gap-1 text-[11.5px] font-semibold tabular-nums text-ink">
        {isFullyWatched(movie)
          ? "Просмотрено"
          : formatSeriesPosition(movie)}
        <span className="text-[10px] font-medium text-faint">
          {watched}/{total}
        </span>
      </span>
      <ProgressBar value={progress} className="mt-1.5 h-1" />
    </>
  );

  if (readOnly) {
    return <div className="w-full px-1 py-0.5 text-left">{body}</div>;
  }

  return (
    <div className="group relative pr-4">
      <Popover
        width={244}
        align="start"
        trigger={
          <button
            type="button"
            className="w-full rounded-md px-1 py-0.5 text-left transition hover:bg-surface-3"
          >
            {body}
          </button>
        }
      >
        {(close) => (
          <EpisodesEditor
            movie={movie}
            close={close}
            onSave={(patch) => onUpdate(patch)}
          />
        )}
      </Popover>
      <HistoryTrigger
        movieId={movie.id}
        field="episodeCurrent"
        fields={["seasonCurrent", "episodeCurrent"]}
        entries={entries}
        onRevert={onRevert}
      />
    </div>
  );
}

function CommentEditor({
  movie,
  onSave,
  close,
}: {
  movie: Movie;
  onSave: (value: string) => void;
  close: () => void;
}) {
  const [value, setValue] = useState(movie.comment);
  return (
    <div className="p-2">
      <p className="mb-1.5 text-[11px] font-semibold text-muted">
        Впечатления
      </p>
      <textarea
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        rows={5}
        placeholder="Что запомнилось?"
        className="field resize-none text-[12px] leading-relaxed"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={close}>
          Отмена
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            onSave(value.trim());
            close();
          }}
        >
          Сохранить
        </Button>
      </div>
    </div>
  );
}

function CommentCell({
  movie,
  entries,
  readOnly,
  onUpdate,
  onRevert,
}: {
  movie: Movie;
  entries: HistoryEntry[];
  readOnly: boolean;
  onUpdate: (patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
}) {
  if (readOnly) {
    return (
      <p className="line-clamp-2 px-1 text-[11.5px] leading-snug text-muted">
        {movie.comment || "—"}
      </p>
    );
  }
  return (
    <div className="group relative pr-6">
      <Popover
        width={300}
        align="start"
        trigger={
          <button
            type="button"
            className="line-clamp-2 w-full rounded-md px-1 py-0.5 text-left text-[11.5px] leading-snug transition hover:bg-surface-3"
          >
            {movie.comment ? (
              <span className="text-muted">{movie.comment}</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-faint opacity-70 group-hover:opacity-100">
                <Plus className="h-3 w-3" />
                добавить заметку
              </span>
            )}
          </button>
        }
      >
        {(close) => (
          <CommentEditor
            movie={movie}
            close={close}
            onSave={(value) => onUpdate({ comment: value })}
          />
        )}
      </Popover>
      <HistoryTrigger
        movieId={movie.id}
        field="comment"
        entries={entries}
        onRevert={onRevert}
      />
    </div>
  );
}

function DatesEditor({
  movie,
  onSave,
  close,
}: {
  movie: Movie;
  onSave: (startDate: string, endDate: string) => void;
  close: () => void;
}) {
  const [start, setStart] = useState(movie.startDate);
  const [end, setEnd] = useState(movie.endDate);
  return (
    <div className="p-2">
      <p className="mb-2 text-[11px] font-semibold text-muted">
        Даты просмотра
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="label">Начало</span>
          <input
            type="date"
            value={start}
            onChange={(event) => setStart(event.target.value)}
            className="field py-1.5 text-[11.5px]"
          />
        </label>
        <label className="block">
          <span className="label">Конец</span>
          <input
            type="date"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            className="field py-1.5 text-[11.5px]"
          />
        </label>
      </div>
      <div className="mt-2 flex justify-between">
        <button
          type="button"
          className="text-[10.5px] font-semibold text-faint hover:text-negative"
          onClick={() => {
            setStart("");
            setEnd("");
          }}
        >
          Очистить
        </button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            onSave(start, end);
            close();
          }}
        >
          Сохранить
        </Button>
      </div>
    </div>
  );
}

function compactDates(movie: Movie) {
  const short = (value: string) =>
    value
      ? new Intl.DateTimeFormat("ru-RU", {
          day: "numeric",
          month: "short",
        }).format(new Date(`${value}T12:00:00`))
      : "";

  if (movie.startDate && movie.endDate)
    return `${short(movie.startDate)} — ${short(movie.endDate)}`;
  if (movie.startDate) return `с ${short(movie.startDate)}`;
  if (movie.endDate) return `до ${short(movie.endDate)}`;
  return "—";
}

function DatesCell({
  movie,
  entries,
  readOnly,
  onUpdate,
  onRevert,
}: {
  movie: Movie;
  entries: HistoryEntry[];
  readOnly: boolean;
  onUpdate: (patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
}) {
  const full = formatDateRange(movie.startDate, movie.endDate);
  const compact = compactDates(movie);

  if (readOnly) {
    return (
      <span
        title={full}
        className="block px-1 text-[11px] tabular-nums text-muted"
      >
        {compact}
      </span>
    );
  }
  return (
    <div className="group relative pr-4">
      <Popover
        width={290}
        align="start"
        trigger={
          <button
            type="button"
            title={full}
            className="rounded-md px-1 py-1 text-left text-[11px] tabular-nums text-muted transition hover:bg-surface-3 hover:text-ink"
          >
            {compact}
          </button>
        }
      >
        {(close) => (
          <DatesEditor
            movie={movie}
            close={close}
            onSave={(startDate, endDate) =>
              onUpdate({ startDate, endDate })
            }
          />
        )}
      </Popover>
      <HistoryTrigger
        movieId={movie.id}
        field="startDate"
        fields={["startDate", "endDate"]}
        entries={entries}
        onRevert={onRevert}
      />
    </div>
  );
}

function RowActions({
  movie,
  editable,
  onOpen,
  onEdit,
  onDelete,
}: {
  movie: Movie;
  editable: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  if (!editable) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          aria-label={`Открыть карточку: ${movie.title}`}
          onClick={onOpen}
          className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition hover:bg-surface-3 hover:text-ink"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    );
  }
  return (
    <div className="flex justify-end">
      <Popover
        width={198}
        align="end"
        trigger={
          <button
            type="button"
            aria-label={`Действия: ${movie.title}`}
            className="flex h-7 w-7 items-center justify-center rounded-md text-faint opacity-100 transition hover:bg-surface-3 hover:text-ink md:opacity-0 md:group-hover:opacity-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        }
      >
        {(close) => (
          <div className="space-y-0.5">
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                close();
                onOpen();
              }}
            >
              <ChevronRight className="h-3.5 w-3.5" />
              Открыть карточку
            </button>
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                close();
                onEdit();
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Редактировать
            </button>
            <button
              type="button"
              className="menu-item"
              data-danger="true"
              onClick={() => {
                close();
                onDelete();
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Удалить
            </button>
          </div>
        )}
      </Popover>
    </div>
  );
}

const RENDER_CHUNK = 40;
const EMPTY_HISTORY: HistoryEntry[] = [];

export interface MovieTableProps {
  movies: Movie[];
  lists: ListDef[];
  // История сгруппирована по id тайтла заранее: иначе каждая ячейка каждой
  // строки фильтровала бы весь журнал и таблица на 400+ строк тормозила.
  historyByMovie: Map<string, HistoryEntry[]>;
  settings: Settings;
  sort: SortState;
  types: TypeDef[];
  users: User[];
  // Набор статусов владельца листа: подписи и цвета в таблице, плитке и
  // меню смены статуса.
  statuses: StatusDef[];
  hasActiveFilters: boolean;
  canEdit: boolean;
  canEditMovie: (movie: Movie) => boolean;
  // Чужой лист, из которого можно копировать тайтлы к себе. В этом режиме
  // чекбоксы появляются у всех строк, а панель действий предлагает «Копировать
  // к себе» вместо правки/удаления.
  canCopy?: boolean;
  onBulkCopy?: (ids: string[]) => void;
  // Меняется при смене листа/фильтров/сортировки — тогда показываем список
  // заново порциями, чтобы не держать в браузере сотни строк.
  listKey?: string;
  onSortChange: (sort: SortState) => void;
  onOpenMovie: (movie: Movie) => void;
  onEditMovie: (movie: Movie) => void;
  onDeleteMovie: (movie: Movie) => void;
  onUpdateMovie: (id: string, patch: Partial<Movie>) => void;
  onRevertHistory: (entryId: string) => void;
  onBulkUpdate: (ids: string[], patch: Partial<Movie>) => void;
  onBulkDelete: (ids: string[]) => void;
  onBulkAddToList: (ids: string[], listId: string) => void;
  onBulkRecommend?: (ids: string[]) => void;
  onAddMovie: () => void;
  addLabel?: string;
  // Ширина столбца, которую человек вытянул мышью: сохраняется в настройках.
  onColumnResize: (key: TableColumnKey, width: number) => void;
  onResetFilters: () => void;
  // Переключение вида: таблица или плитка с постерами.
  onLayoutChange: (layout: MovieLayout) => void;
}

// Строка таблицы вынесена в memo-компонент: иначе выделение чекбокса или
// правка одного тайтла перерисовывали все строки, и на 400+ тайтлах каждый
// клик отвечал с задержкой в секунды.
const MovieRow = memo(function MovieRow({
  movie,
  index,
  movieHistory,
  listById,
  userById,
  fallbackUser,
  editable,
  selectable,
  isSelected,
  settings,
  types,
  statuses,
  posterVariant,
  rowPadding,
  columns,
  columnOrder,
  onToggle,
  onOpen,
  onEdit,
  onDelete,
  onUpdateMovie,
  onRevertHistory,
  onZoomPoster,
}: {
  movie: Movie;
  index: number;
  movieHistory: HistoryEntry[];
  listById: Map<string, ListDef>;
  userById: Map<string, User>;
  fallbackUser?: User;
  editable: boolean;
  selectable: boolean;
  isSelected: boolean;
  settings: Settings;
  types: TypeDef[];
  statuses: StatusDef[];
  posterVariant: Parameters<typeof Poster>[0]["variant"];
  rowPadding: string;
  columns: Settings["columns"];
  columnOrder: TableColumnKey[];
  onToggle: (id: string) => void;
  onOpen: (movie: Movie) => void;
  onEdit: (movie: Movie) => void;
  onDelete: (movie: Movie) => void;
  onUpdateMovie: (id: string, patch: Partial<Movie>) => void;
  onRevertHistory: (entryId: string) => void;
  onZoomPoster: (movie: Movie) => void;
}) {
  const listDots = movie.listIds
    .map((id) => listById.get(id))
    .filter((list): list is ListDef => Boolean(list))
    .slice(0, 4);
  const missingFields = missingKeyFieldLabels(movie);
  const updater = userById.get(movie.updatedBy) ?? fallbackUser;

  const renderCell = (key: TableColumnKey) => {
    switch (key) {
      case "index":
        return (
          <td key="index" className="px-3 py-2 text-right align-middle">
            {selectable ? (
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggle(movie.id)}
                onClick={(event) => event.stopPropagation()}
                aria-label={`Выделить «${movie.title}»`}
                className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
              />
            ) : (
              <span className="text-[10px] font-semibold tabular-nums text-faint">
                {String(index + 1).padStart(2, "0")}
              </span>
            )}
          </td>
        );
      case "title":
        return (
          <td key="title" className={cn("px-3 align-middle", rowPadding)}>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onZoomPoster(movie);
                }}
                title="Увеличить постер"
                aria-label={`Увеличить постер «${movie.title}»`}
                className="shrink-0 cursor-zoom-in rounded-md transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              >
                <Poster movie={movie} variant={posterVariant} customTypes={types} />
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(movie);
                  }}
                  title={movie.title}
                  className="block max-w-full truncate text-left text-[13px] font-semibold leading-tight text-ink transition hover:text-accent"
                >
                  {movie.title}
                </button>
                {movie.originalTitle && (
                  <p
                    title={movie.originalTitle}
                    className="mt-0.5 line-clamp-1 text-[10.5px] leading-tight text-faint"
                  >
                    {movie.originalTitle}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {movie.collection.trim() && (
                    <span className="inline-flex max-w-[150px] items-center gap-1 rounded border border-accent/20 bg-accent-soft px-1.5 py-0.5 text-[9px] font-semibold text-accent">
                      <Layers3 className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{movie.collection}</span>
                    </span>
                  )}
                  {listDots.map((list) => (
                    <span
                      key={list.id}
                      title={list.title}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: list.color }}
                    />
                  ))}
                  {missingFields.length > 0 && (
                    <span
                      title={`Не заполнено: ${missingFields.join(", ")}`}
                      className="inline-flex items-center gap-0.5 rounded border border-negative/20 bg-negative/10 px-1.5 py-0.5 text-[9px] font-semibold text-negative"
                    >
                      <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                      {missingFields.length}
                    </span>
                  )}
                  {settings.density === "cozy" && (
                    <span className="text-[9.5px] text-faint">
                      {[movie.country, movie.year].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </td>
        );
      case "type":
        return (
          <td key="type" className="hidden px-3 align-middle lg:table-cell">
            <TypeCell
              movie={movie}
              entries={movieHistory}
              readOnly={!editable}
              types={types}
              onUpdate={(patch) => onUpdateMovie(movie.id, patch)}
              onRevert={onRevertHistory}
            />
          </td>
        );
      case "status":
        return (
          <td key="status" className="px-3 align-middle">
            <StatusCell
              movie={movie}
              entries={movieHistory}
              readOnly={!editable}
              statuses={statuses}
              onUpdate={(patch) => onUpdateMovie(movie.id, patch)}
              onRevert={onRevertHistory}
            />
          </td>
        );
      case "genres":
        return columns.genres ? (
          <td key="genres" className="hidden px-3 align-middle lg:table-cell">
            <div className="group relative pr-4">
              <div className="flex flex-wrap gap-1">
                {movie.genres.slice(0, 2).map((genre) => (
                  <span
                    key={genre}
                    className="rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[9.5px] font-medium text-muted"
                  >
                    {genre}
                  </span>
                ))}
                {movie.genres.length > 2 && (
                  <span className="px-0.5 py-0.5 text-[9.5px] text-faint">
                    +{movie.genres.length - 2}
                  </span>
                )}
                {movie.genres.length === 0 && (
                  <span className="text-[11px] text-faint">—</span>
                )}
              </div>
              {editable && (
                <HistoryTrigger
                  movieId={movie.id}
                  field="genres"
                  entries={movieHistory}
                  onRevert={onRevertHistory}
                />
              )}
            </div>
          </td>
        ) : null;
      case "credits":
        return columns.credits ? (
          <td key="credits" className="hidden px-3 align-middle 2xl:table-cell">
            <div className="space-y-0.5">
              <p className="line-clamp-1 text-[10.5px] leading-tight text-muted">
                {namesLine(movie.directors) || "—"}
              </p>
              {movie.actors.length > 0 && (
                <p className="line-clamp-1 text-[9.5px] leading-tight text-faint">
                  {namesLine(movie.actors, 3)}
                </p>
              )}
              {movie.ageRating && (
                <span className="inline-flex rounded border border-line bg-surface-2 px-1 py-px text-[9px] font-semibold text-muted">
                  {movie.ageRating}
                </span>
              )}
            </div>
          </td>
        ) : null;
      case "episodes":
        return columns.episodes ? (
          <td key="episodes" className="px-3 align-middle">
            <EpisodesCell
              movie={movie}
              entries={movieHistory}
              readOnly={!editable}
              onUpdate={(patch) => onUpdateMovie(movie.id, patch)}
              onRevert={onRevertHistory}
            />
          </td>
        ) : null;
      case "year":
        return columns.year ? (
          <td key="year" className="px-3 align-middle">
            <div className="group relative pr-3">
              <span className="text-[11.5px] tabular-nums text-muted">
                {movie.year || "—"}
              </span>
              {editable && (
                <HistoryTrigger
                  movieId={movie.id}
                  field="year"
                  entries={movieHistory}
                  onRevert={onRevertHistory}
                />
              )}
            </div>
          </td>
        ) : null;
      case "rating":
        return columns.rating ? (
          <td key="rating" className="px-3 align-middle">
            <RatingCell
              movie={movie}
              entries={movieHistory}
              readOnly={!editable}
              onUpdate={(patch) => onUpdateMovie(movie.id, patch)}
              onRevert={onRevertHistory}
            />
          </td>
        ) : null;
      case "dates":
        return columns.dates ? (
          <td key="dates" className="hidden px-3 align-middle xl:table-cell">
            <DatesCell
              movie={movie}
              entries={movieHistory}
              readOnly={!editable}
              onUpdate={(patch) => onUpdateMovie(movie.id, patch)}
              onRevert={onRevertHistory}
            />
          </td>
        ) : null;
      case "comment":
        return columns.comment ? (
          <td key="comment" className="hidden px-3 align-middle xl:table-cell">
            <CommentCell
              movie={movie}
              entries={movieHistory}
              readOnly={!editable}
              onUpdate={(patch) => onUpdateMovie(movie.id, patch)}
              onRevert={onRevertHistory}
            />
          </td>
        ) : null;
      case "updated":
        return columns.updated ? (
          <td key="updated" className="hidden px-3 align-middle 2xl:table-cell">
            {updater ? (
              <div className="flex items-center gap-1.5">
                <Avatar user={updater} size={18} />
                <span className="text-[10.5px] text-faint">
                  {relativeTime(movie.updatedAt)}
                </span>
              </div>
            ) : (
              <span className="text-[10.5px] text-faint">
                {relativeTime(movie.updatedAt)}
              </span>
            )}
          </td>
        ) : null;
      case "actions":
        return columns.actions ? (
          <td
            key="actions"
            className={cn(
              "sticky right-0 z-10 px-2 align-middle shadow-[-10px_0_14px_-14px_rgba(0,0,0,0.45)]",
              isSelected
                ? "bg-accent-soft"
                : "bg-surface group-hover:bg-surface-2",
            )}
          >
            <RowActions
              movie={movie}
              editable={editable}
              onOpen={() => onOpen(movie)}
              onEdit={() => onEdit(movie)}
              onDelete={() => onDelete(movie)}
            />
          </td>
        ) : null;
      default:
        return null;
    }
  };

  return (
    <tr
      onClick={() => onOpen(movie)}
      className={cn(
        "table-row-lazy group cursor-pointer border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-2/70",
        isSelected && "bg-accent-soft/40",
      )}
    >
      {columnOrder.map((key) => renderCell(key))}
    </tr>
  );
});

// Переключатель вида списка. Хранится в настройках, поэтому выбор не
// сбрасывается после перезагрузки страницы.
const LAYOUT_OPTIONS: {
  value: MovieLayout;
  label: string;
  icon: typeof Table2;
}[] = [
  { value: "table", label: "Таблица", icon: Table2 },
  { value: "grid", label: "Плитка", icon: LayoutGrid },
  { value: "list", label: "Список", icon: ListIcon },
];

function ViewToggle({
  layout,
  onChange,
}: {
  layout: MovieLayout;
  onChange: (layout: MovieLayout) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-faint">
        Вид
      </span>
      <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
        {LAYOUT_OPTIONS.map((option) => {
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={layout === option.value}
              title={option.label}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-semibold transition",
                layout === option.value
                  ? "bg-accent text-accent-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Icon className="h-3 w-3" />
              <span className="hidden sm:inline">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Карточка для режима «Плитка»: крупный постер, статус, оценка и основные
// подписи. Клик открывает ту же карточку тайтла, что и строка таблицы.
const MovieCard = memo(function MovieCard({
  movie,
  editable,
  types,
  statuses,
  listById,
  onOpen,
  onEdit,
  onDelete,
  onUpdate,
  onZoomPoster,
  selectable = false,
  selected = false,
  onToggleSelect,
}: {
  movie: Movie;
  editable: boolean;
  types: TypeDef[];
  statuses: StatusDef[];
  listById: Map<string, ListDef>;
  onOpen: (movie: Movie) => void;
  onEdit: (movie: Movie) => void;
  onDelete: (movie: Movie) => void;
  onUpdate: (id: string, patch: Partial<Movie>) => void;
  onZoomPoster: (movie: Movie) => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  // Постеры в плитке уважают настройку «Показывать постеры» — раньше картинка
  // рисовалась здесь напрямую и настройку не замечала.
  const showPosters = useContext(PosterSettingsContext);
  const posterVisible = showPosters && Boolean(movie.posterUrl);
  const missingFields = missingKeyFieldLabels(movie);
  const listDots = movie.listIds
    .map((id) => listById.get(id))
    .filter((list): list is ListDef => Boolean(list))
    .slice(0, 4);
  const ownerId = statuses[0]?.ownerId ?? "";
  const pill = (
    <StatusPill
      status={movie.status}
      label={statusLabelOf(statuses, ownerId, movie.status)}
      color={statusColorOf(statuses, ownerId, movie.status)}
      size="sm"
    />
  );

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition hover:border-line-strong hover:shadow-pop">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(movie)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen(movie);
          }
        }}
        className="relative aspect-[2/3] cursor-pointer overflow-hidden bg-surface-3"
      >
        {posterVisible ? (
          // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
          <img
            src={movie.posterUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <Poster
            movie={movie}
            variant="xl"
            customTypes={types}
            className="h-full w-full rounded-none"
          />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-1 bg-gradient-to-b from-black/60 to-transparent p-1.5">
          <span className="flex items-center gap-1">
            {selectable && onToggleSelect && (
              <input
                type="checkbox"
                checked={selected}
                onClick={(event) => event.stopPropagation()}
                onChange={onToggleSelect}
                aria-label={`Выбрать «${movie.title}»`}
                className="pointer-events-auto h-4 w-4 cursor-pointer accent-[var(--accent)]"
              />
            )}
            {pill}
          </span>
          {movie.rating !== null && (
            <span className="inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur">
              <Star className="h-2.5 w-2.5 fill-current text-accent" />
              {movie.rating}
            </span>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-gradient-to-t from-black/65 to-transparent p-1.5">
          <div className="flex items-center gap-1">
            {listDots.map((list) => (
              <span
                key={list.id}
                title={list.title}
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: list.color }}
              />
            ))}
            {missingFields.length > 0 && (
              <span
                title={`Не заполнено: ${missingFields.join(", ")}`}
                className="inline-flex items-center gap-0.5 rounded border border-negative/30 bg-black/55 px-1 py-0.5 text-[9px] font-semibold text-negative backdrop-blur"
              >
                <AlertTriangle className="h-2.5 w-2.5" />
                {missingFields.length}
              </span>
            )}
          </div>
          {posterVisible && (
            <button
              type="button"
              title="Увеличить постер"
              onClick={(event) => {
                event.stopPropagation();
                onZoomPoster(movie);
              }}
              className="rounded-full border border-white/20 bg-black/55 p-1 text-white/80 backdrop-blur transition hover:text-white"
            >
              <Plus className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-2.5">
        <button
          type="button"
          onClick={() => onOpen(movie)}
          title={movie.title}
          className="line-clamp-2 text-left text-[12.5px] font-semibold leading-snug text-ink transition hover:text-accent"
        >
          {movie.title}
        </button>
        <div className="mt-1 flex min-w-0 items-center gap-1 text-[9.5px] text-faint">
          <span className="shrink-0 tabular-nums">
            {movie.year || "год ?"}
          </span>
          <span className="shrink-0">·</span>
          <TypeChip
            type={movie.type}
            customTypes={types}
            className="min-w-0 text-[9.5px]"
          />
        </div>
        {movie.genres.length > 0 && (
          <p className="mt-0.5 line-clamp-1 text-[9.5px] text-muted">
            {movie.genres.slice(0, 2).join(", ")}
            {movie.genres.length > 2 ? ` +${movie.genres.length - 2}` : ""}
          </p>
        )}
        {movie.collection.trim() && (
          <span className="mt-1 inline-flex max-w-full items-center gap-1 self-start rounded border border-accent/20 bg-accent-soft px-1.5 py-0.5 text-[9px] font-semibold text-accent">
            <Layers3 className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">{movie.collection}</span>
          </span>
        )}
        <div className="mt-auto flex items-center justify-between gap-1 pt-2">
          {editable ? (
            <MenuSelect
              value={movie.status}
              width={200}
              options={optionsFromDefs(statuses).map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onChange={(value) => {
                const next = value as WatchStatus;
                const watched = isWatchedStatus(next);
                const series =
                  movie.episodesTotal !== null || movie.seasonsTotal !== null;
                onUpdate(
                  movie.id,
                  watched && series
                    ? { ...allEpisodesPatch(movie), status: next }
                    : { status: next },
                );
              }}
              trigger={
                <button
                  type="button"
                  title="Сменить статус"
                  className="inline-flex max-w-full items-center gap-0.5 rounded-full transition hover:brightness-110"
                >
                  {pill}
                  <ChevronDown className="h-3 w-3 shrink-0 text-faint" />
                </button>
              }
            />
          ) : (
            pill
          )}
          <div className="flex items-center gap-0.5">
            {editable && (
              <>
                <button
                  type="button"
                  title="Изменить"
                  onClick={() => onEdit(movie)}
                  className="rounded-md p-1 text-faint transition hover:bg-surface-2 hover:text-ink"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Удалить"
                  onClick={() => onDelete(movie)}
                  className="rounded-md p-1 text-faint transition hover:bg-negative/10 hover:text-negative"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

// Компактный список: одна строка на тайтл. Удобно, когда нужен быстрый
// просмотр названий и статусов без широкой таблицы и без крупных постеров.
const MovieListRow = memo(function MovieListRow({
  movie,
  editable,
  types,
  statuses,
  onOpen,
  onEdit,
  onDelete,
  onZoomPoster,
  selectable = false,
  selected = false,
  onToggleSelect,
}: {
  movie: Movie;
  editable: boolean;
  types: TypeDef[];
  statuses: StatusDef[];
  onOpen: (movie: Movie) => void;
  onEdit: (movie: Movie) => void;
  onDelete: (movie: Movie) => void;
  onZoomPoster: (movie: Movie) => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  const showPosters = useContext(PosterSettingsContext);
  const posterVisible = showPosters && Boolean(movie.posterUrl);
  const missingFields = missingKeyFieldLabels(movie);
  const ownerId = statuses[0]?.ownerId ?? "";
  const isSeries = Boolean(
    movie.seasonsTotal || movie.episodesTotal || movie.seasonEpisodes?.length,
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(movie)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(movie);
        }
      }}
      className="group flex cursor-pointer items-center gap-3 px-3 py-2 transition hover:bg-surface-2/60"
    >
      {selectable && onToggleSelect && (
        <input
          type="checkbox"
          checked={selected}
          onClick={(event) => event.stopPropagation()}
          onChange={onToggleSelect}
          aria-label={`Выбрать «${movie.title}»`}
          className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)]"
        />
      )}
      {posterVisible ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onZoomPoster(movie);
          }}
          title="Увеличить постер"
          aria-label={`Увеличить постер «${movie.title}»`}
          className="shrink-0 cursor-zoom-in rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <Poster movie={movie} variant="sm" customTypes={types} />
        </button>
      ) : (
        <span className="shrink-0">
          <Poster movie={movie} variant="sm" customTypes={types} />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[12.5px] font-semibold text-ink transition group-hover:text-accent">
            {movie.title}
          </span>
          {missingFields.length > 0 && (
            <span
              title={`Не заполнено: ${missingFields.join(", ")}`}
              className="inline-flex shrink-0 items-center gap-0.5 rounded border border-negative/30 bg-negative/10 px-1 py-0.5 text-[9px] font-semibold text-negative"
            >
              <AlertTriangle className="h-2.5 w-2.5" />
              {missingFields.length}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9.5px] text-faint">
          <span className="shrink-0 tabular-nums">
            {movie.year || "год ?"}
          </span>
          <span className="shrink-0">·</span>
          <TypeChip
            type={movie.type}
            customTypes={types}
            className="min-w-0 text-[9.5px]"
          />
          {movie.genres.length > 0 && (
            <>
              <span className="shrink-0">·</span>
              <span className="truncate">
                {movie.genres.slice(0, 3).join(", ")}
                {movie.genres.length > 3
                  ? ` +${movie.genres.length - 3}`
                  : ""}
              </span>
            </>
          )}
          {isSeries && (
            <>
              <span className="shrink-0">·</span>
              <span className="shrink-0 tabular-nums">
                {formatSeriesPosition(movie)}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {movie.rating !== null && (
          <RatingValue value={movie.rating} className="text-[11px]" />
        )}
        <StatusPill
          status={movie.status}
          label={statusLabelOf(statuses, ownerId, movie.status)}
          color={statusColorOf(statuses, ownerId, movie.status)}
          size="sm"
        />
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {editable && (
          <>
            <button
              type="button"
              title="Изменить"
              onClick={(event) => {
                event.stopPropagation();
                onEdit(movie);
              }}
              className="rounded-md p-1 text-faint transition hover:bg-surface-2 hover:text-ink"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Удалить"
              onClick={(event) => {
                event.stopPropagation();
                onDelete(movie);
              }}
              className="rounded-md p-1 text-faint transition hover:bg-negative/10 hover:text-negative"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
});

export function MovieTable({
  movies,
  lists,
  historyByMovie,
  settings,
  sort,
  types,
  users,
  statuses,
  hasActiveFilters,
  canEdit,
  canEditMovie,
  canCopy = false,
  onBulkCopy,
  listKey = "",
  onSortChange,
  onOpenMovie,
  onEditMovie,
  onDeleteMovie,
  onUpdateMovie,
  onRevertHistory,
  onBulkUpdate,
  onBulkDelete,
  onBulkAddToList,
  onBulkRecommend,
  onAddMovie,
  addLabel,
  onColumnResize,
  onResetFilters,
  onLayoutChange,
}: MovieTableProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [zoomPoster, setZoomPoster] = useState<Movie | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const statusOptions = useMemo(() => optionsFromDefs(statuses), [statuses]);
  // Во время перетаскивания границы показываем ширину сразу, а в настройки
  // пишем один раз — при отпускании. Иначе localStorage дёргался бы на
  // каждый пиксель.
  const [resizing, setResizing] = useState<{
    key: TableColumnKey;
    width: number;
  } | null>(null);

  // Таблица на 400+ тайтлов моментально становится тяжёлой для браузера:
  // рисуем порциями и дозагружаем при прокрутке (или кнопкой «Показать ещё»).
  const [renderLimit, setRenderLimit] = useState(RENDER_CHUNK);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const shownMovies = useMemo(
    () => movies.slice(0, renderLimit),
    [movies, renderLimit],
  );
  const hiddenCount = Math.max(0, movies.length - shownMovies.length);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- сбрасываем порцию при смене листа/фильтров
    setRenderLimit(RENDER_CHUNK);
  }, [listKey]);

  useEffect(() => {
    if (hiddenCount === 0) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRenderLimit((current) =>
            Math.min(current + RENDER_CHUNK, movies.length),
          );
        }
      },
      { rootMargin: "900px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hiddenCount, movies.length]);

  const listById = useMemo(
    () => new Map(lists.map((list) => [list.id, list])),
    [lists],
  );
  const userById = useMemo(
    () => new Map(users.map((user) => [user.id, user])),
    [users],
  );

  const editableMovies = useMemo(
    () => movies.filter((movie) => canEditMovie(movie)),
    [movies, canEditMovie],
  );
  // В своём листе выделяем то, что можно править, а в чужом доступном —
  // всё, что можно скопировать к себе.
  const selectableMovies = useMemo(
    () => (canEdit ? editableMovies : canCopy ? movies : []),
    [canEdit, canCopy, editableMovies, movies],
  );
  const selectableSet = useMemo(
    () => new Set(selectableMovies.map((movie) => movie.id)),
    [selectableMovies],
  );
  const selectedIds = useMemo(
    () => selectableMovies.filter((movie) => selected.has(movie.id)).map((movie) => movie.id),
    [selectableMovies, selected],
  );
  const allSelected =
    selectableMovies.length > 0 && selectedIds.length === selectableMovies.length;

  const toggleAll = () => {
    setSelected(
      allSelected ? new Set() : new Set(selectableMovies.map((movie) => movie.id)),
    );
  };

  const toggleOne = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = () => setSelected(new Set());

  const totals = useMemo(() => {
    const minutes = movies.reduce(
      (sum, movie) => sum + totalWatchedMinutes(movie),
      0,
    );
    return { minutes, hours: formatHours(minutes) };
  }, [movies]);

  const posterVariant = posterBySetting[settings.poster];
  const rowPadding = settings.density === "compact" ? "py-1.5" : "py-2.5";
  const columns = settings.columns;
  // Порядок столбцов задаётся в «Оформлении». Скрытые галочками столбцы просто
  // выпадают из этого порядка, а не рисуются на старом месте.
  const columnOrder = useMemo(
    () => normalizeColumnOrder(settings.columnOrder),
    [settings.columnOrder],
  );
  const visibleColumnOrder = useMemo(
    () =>
      columnOrder.filter((key) =>
        key === "index" || key === "title" || key === "type" || key === "status"
          ? true
          : columns[key],
      ),
    [columnOrder, columns],
  );

  const widths = useMemo(
    () => ({ ...DEFAULT_COLUMN_WIDTHS, ...(settings.columnWidths ?? {}) }),
    [settings.columnWidths],
  );
  const widthOf = (key: TableColumnKey) =>
    resizing?.key === key ? resizing.width : widths[key];

  // Тянем границу заголовка: как в Excel, ширина запоминается в браузере.
  const startResize = (
    event: React.PointerEvent<HTMLSpanElement>,
    key: TableColumnKey,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = widthOf(key);
    const min = 48;
    const move = (moveEvent: PointerEvent) => {
      const next = Math.max(min, Math.round(startWidth + moveEvent.clientX - startX));
      setResizing({ key, width: next });
    };
    const finish = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      const next = Math.max(min, Math.round(startWidth + upEvent.clientX - startX));
      setResizing(null);
      onColumnResize(key, next);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };

  // Заголовок столбца по его ключу. Порядок задаёт visibleColumnOrder, поэтому
  // перестановка в «Оформлении» сразу меняет и шапку, и ячейки строк.
  const renderHeader = (key: TableColumnKey) => {
    switch (key) {
      case "index":
        return (
          <th
            key="index"
            className="relative px-3 py-2.5 text-right"
            style={{ width: widthOf("index") }}
          >
            {selectableMovies.length > 0 ? (
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                aria-label="Выделить все тайтлы"
                className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
              />
            ) : (
              <span className="th">№</span>
            )}
            <ResizeHandle column="index" onStart={startResize} />
          </th>
        );
      case "title":
        return (
          <th
            key="title"
            className="relative px-3 py-2.5"
            style={{ width: widthOf("title") }}
          >
            <SortHeader
              label="Тайтл"
              sortKey="title"
              sort={sort}
              onSort={onSortChange}
            />
            <ResizeHandle column="title" onStart={startResize} />
          </th>
        );
      case "type":
        return (
          <th
            key="type"
            className="relative hidden px-3 py-2.5 lg:table-cell"
            style={{ width: widthOf("type") }}
          >
            <span className="th">Тип</span>
            <ResizeHandle column="type" onStart={startResize} />
          </th>
        );
      case "status":
        return (
          <th
            key="status"
            className="relative px-3 py-2.5"
            style={{ width: widthOf("status") }}
          >
            <span className="th">Статус</span>
            <ResizeHandle column="status" onStart={startResize} />
          </th>
        );
      case "genres":
        return (
          <th
            key="genres"
            className="relative hidden px-3 py-2.5 lg:table-cell"
            style={{ width: widthOf("genres") }}
          >
            <span className="th">Жанры</span>
            <ResizeHandle column="genres" onStart={startResize} />
          </th>
        );
      case "credits":
        return (
          <th
            key="credits"
            className="relative hidden px-3 py-2.5 2xl:table-cell"
            style={{ width: widthOf("credits") }}
          >
            <span className="th">Режиссёры / актёры</span>
            <ResizeHandle column="credits" onStart={startResize} />
          </th>
        );
      case "episodes":
        return (
          <th
            key="episodes"
            className="relative px-3 py-2.5"
            style={{ width: widthOf("episodes") }}
          >
            <SortHeader
              label="Серии / время"
              sortKey="episodes"
              sort={sort}
              onSort={onSortChange}
            />
            <ResizeHandle column="episodes" onStart={startResize} />
          </th>
        );
      case "year":
        return (
          <th
            key="year"
            className="relative px-3 py-2.5"
            style={{ width: widthOf("year") }}
          >
            <SortHeader
              label="Год"
              sortKey="year"
              sort={sort}
              onSort={onSortChange}
            />
            <ResizeHandle column="year" onStart={startResize} />
          </th>
        );
      case "rating":
        return (
          <th
            key="rating"
            className="relative px-3 py-2.5"
            style={{ width: widthOf("rating") }}
          >
            <SortHeader
              label="Оценка"
              sortKey="rating"
              sort={sort}
              onSort={onSortChange}
            />
            <ResizeHandle column="rating" onStart={startResize} />
          </th>
        );
      case "dates":
        return (
          <th
            key="dates"
            className="relative hidden px-3 py-2.5 xl:table-cell"
            style={{ width: widthOf("dates") }}
          >
            <span className="th">Даты</span>
            <ResizeHandle column="dates" onStart={startResize} />
          </th>
        );
      case "comment":
        return (
          <th
            key="comment"
            className="relative hidden px-3 py-2.5 xl:table-cell"
            style={{ width: widthOf("comment") }}
          >
            <span className="th">Комментарий</span>
            <ResizeHandle column="comment" onStart={startResize} />
          </th>
        );
      case "updated":
        return (
          <th
            key="updated"
            className="relative hidden px-3 py-2.5 2xl:table-cell"
            style={{ width: widthOf("updated") }}
          >
            <SortHeader
              label="Обновлено"
              sortKey="updatedAt"
              sort={sort}
              onSort={onSortChange}
            />
            <ResizeHandle column="updated" onStart={startResize} />
          </th>
        );
      case "actions":
        return (
          <th
            key="actions"
            className="relative sticky right-0 z-20 bg-surface-2/95 px-2 py-2.5 backdrop-blur"
            style={{ width: widthOf("actions") }}
          >
            <ResizeHandle column="actions" onStart={startResize} />
          </th>
        );
      default:
        return null;
    }
  };

  if (movies.length === 0) {
    return (
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
        <EmptyState
          icon={<Film className="h-6 w-6" />}
          title={
            hasActiveFilters
              ? "Ничего не нашлось"
              : canEdit
                ? "Полка пока пустая"
                : "В этом листе пока нет тайтлов"
          }
          description={
            hasActiveFilters
              ? "Попробуйте убрать часть фильтров или изменить поисковый запрос — тайтлы точно где-то здесь."
              : canEdit
                ? "Добавьте первый фильм, сериал или мультфильм. Можно найти тайтл в каталоге TMDb или заполнить поля вручную."
                : "Владелец листа ещё не добавил тайтлы или не открыл к ним доступ."
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" onClick={onResetFilters}>
                Сбросить фильтры
              </Button>
            ) : canEdit ? (
              <Button variant="primary" onClick={onAddMovie}>
                <Plus className="h-4 w-4" />
                {addLabel ?? "Добавить тайтл"}
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const bulkBar = (canEdit || canCopy) && selectedIds.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft/40 px-3 py-2">
          <span className="text-[11.5px] font-semibold text-ink">
            Выбрано: {selectedIds.length}
          </span>
          {canEdit && (
            <>
              <MenuSelect
                value=""
                width={210}
                options={statusOptions.map((option) => ({
                  value: option.value,
                  label: option.label,
                }))}
                onChange={(value) => {
                  onBulkUpdate(selectedIds, { status: value as WatchStatus });
                  clearSelection();
                }}
                trigger={
                  <Button size="sm" variant="secondary" className="h-7 text-[10.5px]">
                    Сменить статус
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                }
              />
              {lists.length > 0 && (
                <MenuSelect
                  value=""
                  width={230}
                  options={lists.map((list) => ({
                    value: list.id,
                    label: list.title,
                    color: list.color,
                  }))}
                  onChange={(value) => {
                    onBulkAddToList(selectedIds, value);
                    clearSelection();
                  }}
                  trigger={
                    <Button size="sm" variant="secondary" className="h-7 text-[10.5px]">
                      <ListPlus className="h-3 w-3" />
                      В список
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  }
                />
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-[10.5px] text-negative hover:bg-negative/10"
                onClick={() => {
                  onBulkDelete(selectedIds);
                  clearSelection();
                }}
              >
                <Trash2 className="h-3 w-3" />
                Удалить
              </Button>
            </>
          )}
          {canCopy && onBulkCopy && (
            <Button
              size="sm"
              variant="primary"
              className="h-7 text-[10.5px]"
              onClick={() => {
                onBulkCopy(selectedIds);
                clearSelection();
              }}
            >
              <Copy className="h-3 w-3" />
              Копировать к себе
            </Button>
          )}
          {onBulkRecommend && (
            <Button
              size="sm"
              variant="secondary"
              className="h-7 text-[10.5px]"
              onClick={() => {
                onBulkRecommend(selectedIds);
                clearSelection();
              }}
            >
              <Send className="h-3 w-3" />
              Посоветовать
            </Button>
          )}
          <button
            type="button"
            onClick={clearSelection}
            className="ml-auto text-[10.5px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            Снять выбор
          </button>
        </div>
      );

  if (settings.layout === "list") {
    return (
      <div>
        {bulkBar}
        <div className="mb-2 flex items-center justify-end">
          <ViewToggle layout={settings.layout} onChange={onLayoutChange} />
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
          <div className="divide-y divide-line/70">
            {shownMovies.map((movie) => (
              <MovieListRow
                key={movie.id}
                movie={movie}
                editable={canEditMovie(movie)}
                types={types}
                statuses={statuses}
                onOpen={onOpenMovie}
                onEdit={onEditMovie}
                onDelete={onDeleteMovie}
                onZoomPoster={setZoomPoster}
                selectable={selectableSet.has(movie.id)}
                selected={selected.has(movie.id)}
                onToggleSelect={() => toggleOne(movie.id)}
              />
            ))}
          </div>

          {hiddenCount > 0 && (
            <div
              ref={sentinelRef}
              className="flex flex-col items-center gap-1.5 border-t border-line bg-surface px-4 py-3"
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setRenderLimit((current) =>
                    Math.min(current + RENDER_CHUNK, movies.length),
                  )
                }
              >
                Показать ещё {Math.min(RENDER_CHUNK, hiddenCount)}
              </Button>
              <span className="text-[10px] text-faint">
                Показано {shownMovies.length} из {movies.length} — остальные
                подгрузятся при прокрутке
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/40 px-4 py-2.5 text-[10.5px] text-muted">
            <div className="flex items-center gap-2.5">
              <span>
                {movies.length}{" "}
                {plural(movies.length, "тайтл", "тайтла", "тайтлов")}
              </span>
              <span className="text-line-strong">·</span>
              <span>{totals.hours} просмотра</span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-faint">
              <MousePointer2 className="h-3 w-3" />
              Клик по строке открывает тайтл
            </span>
          </div>
        </div>

        <PosterLightbox
          open={Boolean(zoomPoster)}
          movie={zoomPoster}
          onClose={() => setZoomPoster(null)}
        />
      </div>
    );
  }

  if (settings.layout === "grid") {
    return (
      <div>
        {bulkBar}
        <div className="mb-2 flex items-center justify-end">
          <ViewToggle layout={settings.layout} onChange={onLayoutChange} />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {shownMovies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              editable={canEditMovie(movie)}
              types={types}
              statuses={statuses}
              listById={listById}
              onOpen={onOpenMovie}
              onEdit={onEditMovie}
              onDelete={onDeleteMovie}
              onUpdate={onUpdateMovie}
              onZoomPoster={setZoomPoster}
              selectable={selectableSet.has(movie.id)}
              selected={selected.has(movie.id)}
              onToggleSelect={() => toggleOne(movie.id)}
            />
          ))}
        </div>

        {hiddenCount > 0 && (
          <div
            ref={sentinelRef}
            className="mt-2 flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-line bg-surface px-4 py-3"
          >
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setRenderLimit((current) =>
                  Math.min(current + RENDER_CHUNK, movies.length),
                )
              }
            >
              Показать ещё {Math.min(RENDER_CHUNK, hiddenCount)}
            </Button>
            <span className="text-[10px] text-faint">
              Показано {shownMovies.length} из {movies.length} — остальные
              подгрузятся при прокрутке
            </span>
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] text-muted">
          <div className="flex items-center gap-2.5">
            <span>
              {movies.length}{" "}
              {plural(movies.length, "тайтл", "тайтла", "тайтлов")}
            </span>
            <span className="text-line-strong">·</span>
            <span>{totals.hours} просмотра</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-faint">
            <MousePointer2 className="h-3 w-3" />
            Клик по карточке открывает тайтл
          </span>
        </div>

        <PosterLightbox
          open={Boolean(zoomPoster)}
          movie={zoomPoster}
          onClose={() => setZoomPoster(null)}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-end gap-1.5">
        <span className="mr-0.5 hidden text-[10px] font-semibold uppercase tracking-wider text-faint sm:inline">
          Столбцы
        </span>
        <IconButton
          label="Прокрутить таблицу влево"
          variant="outline"
          size="sm"
          onClick={() =>
            tableScrollRef.current?.scrollBy({ left: -420, behavior: "smooth" })
          }
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton
          label="Прокрутить таблицу вправо"
          variant="outline"
          size="sm"
          onClick={() =>
            tableScrollRef.current?.scrollBy({ left: 420, behavior: "smooth" })
          }
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </IconButton>
        <ViewToggle layout={settings.layout} onChange={onLayoutChange} />
      </div>
{bulkBar}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
        <div className="overflow-x-auto" ref={tableScrollRef}>
          <table
            className="w-full min-w-[780px] text-left lg:min-w-[920px]"
            style={{ tableLayout: "fixed" }}
          >
            <thead>
              <tr className="border-b border-line bg-surface-2/60">
                {visibleColumnOrder.map((key) => renderHeader(key))}
              </tr>
            </thead>
            <tbody>
              {shownMovies.map((movie, index) => (
                <MovieRow
                  key={movie.id}
                  movie={movie}
                  index={index}
                  movieHistory={historyByMovie.get(movie.id) ?? EMPTY_HISTORY}
                  listById={listById}
                  userById={userById}
                  fallbackUser={users[0]}
                  editable={canEditMovie(movie)}
                  selectable={canEdit ? canEditMovie(movie) : canCopy}
                  isSelected={selected.has(movie.id)}
                  settings={settings}
                  types={types}
                  statuses={statuses}
                  posterVariant={posterVariant}
                  rowPadding={rowPadding}
                  columns={columns}
                  columnOrder={visibleColumnOrder}
                  onToggle={toggleOne}
                  onOpen={onOpenMovie}
                  onEdit={onEditMovie}
                  onDelete={onDeleteMovie}
                  onUpdateMovie={onUpdateMovie}
                  onRevertHistory={onRevertHistory}
                  onZoomPoster={setZoomPoster}
                />
              ))}
            </tbody>
          </table>
        </div>

        {hiddenCount > 0 && (
          <div
            ref={sentinelRef}
            className="flex flex-col items-center gap-1.5 border-t border-line bg-surface px-4 py-3"
          >
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setRenderLimit((current) =>
                  Math.min(current + RENDER_CHUNK, movies.length),
                )
              }
            >
              Показать ещё {Math.min(RENDER_CHUNK, hiddenCount)}
            </Button>
            <span className="text-[10px] text-faint">
              Показано {shownMovies.length} из {movies.length} — остальные
              подгрузятся при прокрутке
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/40 px-4 py-2.5 text-[10.5px] text-muted">
          <div className="flex items-center gap-2.5">
            <span>
              {movies.length}{" "}
              {plural(movies.length, "тайтл", "тайтла", "тайтлов")}
            </span>
            <span className="text-line-strong">·</span>
            <span>{totals.hours} просмотра</span>
            <span className="hidden text-line-strong sm:inline">·</span>
            <span className="hidden items-center gap-1 sm:inline-flex">
              <Star className="h-3 w-3 text-accent" />
              {movies.filter((movie) => movie.rating !== null).length} с оценкой
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-faint md:inline-flex">
              <MousePointer2 className="h-3 w-3" />
              Клик по строке открывает карточку
            </span>
            <span className="hidden items-center gap-1.5 text-faint lg:inline-flex">
              Границы столбцов можно двигать
            </span>
            {visibleColumnOrder.length > 6 && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-accent">
                <ChevronRight className="h-3 w-3" />
                <span className="hidden sm:inline">Прокрутите таблицу вправо —</span>
                столбцы справа
              </span>
            )}
          </div>
        </div>
      </div>

      <PosterLightbox
        open={Boolean(zoomPoster)}
        movie={zoomPoster}
        onClose={() => setZoomPoster(null)}
      />
    </div>
  );
}
