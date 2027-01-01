"use client";

import { useState } from "react";
import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  ExternalLink,
  Globe2,
  History,
  Layers3,
  ListPlus,
  Pencil,
  Play,
  Plus,
  Search,
  Send,
  Star,
  Trash2,
  Tv,
} from "lucide-react";
import type {
  CastMember,
  HistoryEntry,
  ListDef,
  Movie,
  StatusDef,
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
import { collectionParts } from "@/lib/duplicates";
import {
  addRewatch,
  rawRewatches,
  removeRewatch,
  updateRewatch,
} from "@/lib/rewatches";
import {
  advanceEpisode,
  allEpisodesPatch,
  cn,
  formatDateRange,
  formatRuntime,
  formatSeriesPosition,
  isVoiceCast,
  namesLine,
  plural,
  relativeTime,
  seriesProgress,
  totalEpisodes,
  trailerEmbedUrl,
  typeLabel,
  watchedEpisodes,
} from "@/lib/utils";
import { RatingValue, StatusPill, TypeChip } from "./badges";
import { CastLightbox } from "./cast-lightbox";
import { HistoryPanel } from "./history-panel";
import { WatchPlayer } from "./watch-player";
import { Poster } from "./poster";
import { PosterLightbox } from "./poster-lightbox";
import { WatchModal } from "./watch-modal";
import {
  Badge,
  Button,
  Drawer,
  IconButton,
  MenuSelect,
  ProgressBar,
  useToast,
} from "./ui";

function RatingPicker({
  movie,
  onChange,
}: {
  movie: Movie;
  onChange: (rating: number | null) => void;
}) {
  return (
    <MenuSelect
      value={movie.rating === null ? "none" : String(movie.rating)}
      width={190}
      options={[
        ...Array.from({ length: 10 }, (_, index) => ({
          value: String(index + 1),
          label: `${index + 1} из 10`,
        })),
        { value: "none", label: "Без оценки" },
      ]}
      onChange={(value) =>
        onChange(value === "none" ? null : Number(value))
      }
      trigger={
        <button
          type="button"
          className="flex h-[34px] items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 transition hover:border-line-strong"
        >
          {movie.rating !== null ? (
            <RatingValue value={movie.rating} />
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
              <Star className="h-3.5 w-3.5 text-faint" />
              Оценить
            </span>
          )}
          <ChevronDown className="h-3 w-3 text-faint" />
        </button>
      }
    />
  );
}

function DrawerBody({
  movie,
  lists,
  history,
  users,
  customTypes,
  statuses,
  collectionMovies,
  editable,
  onUpdate,
  onRevert,
  onToggleList,
  onOpenTheater,
}: {
  movie: Movie;
  lists: ListDef[];
  history: HistoryEntry[];
  users: User[];
  customTypes: TypeDef[];
  statuses: StatusDef[];
  collectionMovies: Movie[];
  editable: boolean;
  onUpdate: (patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
  onToggleList: (listId: string) => void;
  onOpenTheater?: (options?: {
    wpartyUrl?: string;
    autoplayTab?: "player" | "wparty";
  }) => void;
}) {
  const [comment, setComment] = useState(movie.comment);
  const [savedComment, setSavedComment] = useState(movie.comment);
  const [zoomPoster, setZoomPoster] = useState(false);
  const [zoomPerson, setZoomPerson] = useState<CastMember | null>(null);
  const [watchOpen, setWatchOpen] = useState(false);
  const toast = useToast();
  const movieHistory = history.filter((entry) => entry.movieId === movie.id);
  const rewatches = rawRewatches(movie.rewatches);
  // Пустые строки (только что нажали «Добавить пересмотр», даты ещё не вписаны)
  // не считаем пересмотром и не показываем в счётчике.
  const rewatchCount = rewatches.filter((item) => item.startDate || item.endDate).length;
  const total = totalEpisodes(movie);
  const watched = watchedEpisodes(movie);
  const progress = seriesProgress(movie);
  const updater =
    users.find((user) => user.id === movie.updatedBy) ?? users[0];
  const creator =
    users.find((user) => user.id === movie.createdBy) ?? users[0];
  const changed = comment.trim() !== savedComment;
  // Части коллекции — только того же владельца: у другого человека может быть
  // коллекция с таким же названием («Трансформеры (Коллекция)» была и у
  // «Теста»), и чужие тайтлы в списке выглядели дублями.
  const parts = collectionParts(collectionMovies, movie);
  const activeLists = lists.filter((list) => movie.listIds.includes(list.id));
  const ownerId = statuses[0]?.ownerId ?? "";
  const pill = (
    <StatusPill
      status={movie.status}
      label={statusLabelOf(statuses, ownerId, movie.status)}
      color={statusColorOf(statuses, ownerId, movie.status)}
    />
  );

  return (
    <div className="space-y-5 px-5 py-4">
      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => setZoomPoster(true)}
          className="shrink-0 cursor-zoom-in self-start"
          title="Увеличить постер"
          aria-label={`Увеличить постер «${movie.title}»`}
        >
          <Poster
            movie={movie}
            variant="xl"
            className="shadow-pop"
            customTypes={customTypes}
          />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <TypeChip type={movie.type} customTypes={customTypes} />
            <span className="text-faint">·</span>
            <span className="text-[11px] font-semibold text-muted">
              {movie.year || "год не указан"}
            </span>
            {!editable && <Badge tone="neutral">только чтение</Badge>}
          </div>
          <h2 className="mt-1.5 font-display text-[20px] font-medium leading-[1.2] tracking-[-0.02em] text-ink">
            {movie.title}
          </h2>
          {movie.originalTitle && (
            <p className="mt-1 text-[11px] italic text-faint">
              {movie.originalTitle}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {editable ? (
              <>
                <MenuSelect
                  value={movie.status}
                  options={optionsFromDefs(statuses).map((option) => ({
                    value: option.value,
                    label: option.label,
                  }))}
                  width={210}
                  onChange={(value) => {
                    const next = value as WatchStatus;
                    const watched = isWatchedStatus(next);
                    // Для сериала «Просмотрено» сразу заполняет прогресс до
                    // последнего сезона — как и в окне редактирования.
                    const series =
                      movie.episodesTotal !== null ||
                      movie.seasonsTotal !== null;
                    onUpdate(
                      watched && series
                        ? { ...allEpisodesPatch(movie), status: next }
                        : { status: next },
                    );
                  }}
                  trigger={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-full transition hover:brightness-110"
                    >
                      {pill}
                      <ChevronDown className="h-3 w-3 text-faint" />
                    </button>
                  }
                />
                <RatingPicker
                  movie={movie}
                  onChange={(rating) => onUpdate({ rating })}
                />
              </>
            ) : (
              <>
                {pill}
                <span className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-2 px-2 py-1.5">
                  <RatingValue value={movie.rating} emptyLabel="без оценки" />
                </span>
              </>
            )}
          </div>

          {movie.genres.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {movie.genres.map((genre) => (
                <span
                  key={genre}
                  className="rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[9.5px] font-medium text-muted"
                >
                  {genre}
                </span>
              ))}
            </div>
          )}

          {(movie.tags ?? []).length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {(movie.tags ?? []).map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-accent/20 bg-accent-soft px-1.5 py-0.5 text-[9.5px] font-medium text-accent"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {total > 0 && (
        <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
                Прогресс просмотра
              </p>
              <p className="mt-1 text-[13px] font-semibold text-ink">
                {formatSeriesPosition(movie)}
                <span className="ml-1.5 text-[11px] font-medium text-muted">
                  · {watched} из {total} серий
                  {(movie.seasonsTotal || 1) > 1
                    ? ` · ${movie.seasonsTotal} ${plural(
                        movie.seasonsTotal || 1,
                        "сезон",
                        "сезона",
                        "сезонов",
                      )}`
                    : ""}
                </span>
              </p>
            </div>
            {editable && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={watched >= total}
                  onClick={() => {
                    const next = advanceEpisode(movie);
                    if (!next) {
                      toast("Все серии уже отмечены");
                      return;
                    }
                    onUpdate(next);
                    if (next.seasonCurrent) {
                      toast(
                        `Начался ${next.seasonCurrent}-й сезон — отмечена 1-я серия`,
                      );
                    } else {
                      toast(
                        `Отмечена ${next.episodeCurrent}-я серия${
                          (movie.seasonsTotal || 1) > 1
                            ? ` · сезон ${movie.seasonCurrent || 1}`
                            : ""
                        }`,
                      );
                    }
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Серия
                </Button>
                {watched > 0 && watched < total && (
                  <IconButton
                    label="Отметить все серии"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onUpdate(allEpisodesPatch(movie));
                      toast("Отмечены все серии и сезоны");
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </IconButton>
                )}
              </div>
            )}
          </div>
          <ProgressBar value={progress} className="mt-2.5" />
          <div className="mt-1.5 flex justify-between text-[9.5px] text-faint">
            <span>{Math.round(progress)}%</span>
            <span>
              Осталось {Math.max(0, total - watched)}{" "}
              {plural(Math.max(0, total - watched), "серия", "серии", "серий")}
            </span>
          </div>
        </div>
      )}

      <WatchPlayer
        movieId={movie.id}
        watchUrl={movie.watchUrl}
        title={movie.title}
        year={movie.year}
        durationMin={movie.durationMin}
        editable={editable}
        onSave={(patch) => onUpdate(patch)}
        onOpenTheater={onOpenTheater}
      />

      {trailerEmbedUrl(movie.trailerKey) ? (
        <section className="rounded-xl border border-line bg-surface-2/50 p-3.5">
          <div className="mb-2 flex items-center gap-2">
            <Play className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Трейлер
            </h3>
          </div>
          <div className="aspect-video overflow-hidden rounded-lg border border-line bg-black">
            <iframe
              src={trailerEmbedUrl(movie.trailerKey) ?? ""}
              title={`Трейлер «${movie.title}»`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              className="h-full w-full"
            />
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-dashed border-line bg-surface-2/30 p-3.5">
          <div className="flex items-center gap-2">
            <Play className="h-3.5 w-3.5 text-faint" />
            <div className="min-w-0 flex-1">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                Трейлер
              </h3>
              <p className="mt-0.5 text-[9.5px] leading-relaxed text-faint">
                В карточке пока нет видео. Можно найти его на YouTube или
                добавить ссылку при редактировании.
              </p>
            </div>
          </div>
          <a
            href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
              `${movie.title} ${movie.year} трейлер`,
            )}`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[10px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
          >
            <ExternalLink className="h-3 w-3" />
            Найти на YouTube
          </a>
        </section>
      )}

      <section className="rounded-xl border border-line bg-surface-2/40 p-3.5">
        <div className="flex items-center gap-2.5">
          <Tv className="h-4 w-4 text-accent" />
          <div className="min-w-0 flex-1">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Где смотреть
            </h3>
            <p className="mt-0.5 text-[9.5px] leading-relaxed text-faint">
              Проверим официальные сервисы и подскажем, как найти тайтл в
              интернете.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setWatchOpen(true)}
            className="shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
            Найти
          </Button>
        </div>
      </section>

      {movie.collection.trim() && (
        <section className="rounded-xl border border-accent/20 bg-accent-soft/30 p-3.5">
          <div className="flex items-center gap-2">
            <Layers3 className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-accent">
              Коллекция «{movie.collection.trim()}»
            </h3>
            <Badge tone="accent" className="ml-auto">
              {parts.length + 1}{" "}
              {plural(parts.length + 1, "часть", "части", "частей")}
            </Badge>
          </div>
          {parts.length > 0 ? (
            <div className="mt-2 space-y-1">
              {[...parts, movie]
                .sort((a, b) => a.year - b.year)
                .map((part) => {
                  const isCurrent = part.id === movie.id;
                  const watchedPart =
                    part.status === "watched" || part.status === "rewatch";
                  return (
                    <div
                      key={part.id}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5",
                        isCurrent && "border-accent/30",
                      )}
                    >
                      <Poster
                        movie={part}
                        variant="xs"
                        customTypes={customTypes}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-semibold text-ink">
                          {part.title}
                          {isCurrent && (
                            <span className="ml-1 text-[9px] font-normal text-faint">
                              (этот тайтл)
                            </span>
                          )}
                        </span>
                        <span className="block text-[9px] text-faint">
                          {part.year || "—"} · {formatRuntime(part)}
                        </span>
                      </span>
                      <Badge tone={watchedPart ? "positive" : "neutral"}>
                        {watchedPart ? "смотрел" : "не смотрел"}
                      </Badge>
                    </div>
                  );
                })}
            </div>
          ) : (
            <p className="mt-1.5 text-[10px] leading-relaxed text-faint">
              Это первая часть коллекции. Добавьте следующий фильм с таким же
              названием коллекции — он появится здесь и на вкладке «Списки».
            </p>
          )}
        </section>
      )}

      <section>
        <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
          Описание
        </h3>
        <p className="text-[12px] leading-relaxed text-muted">
          {movie.description || "Описание пока не добавлено."}
        </p>
      </section>

      <section className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl border border-line bg-surface-2/40 p-3">
        <div className="flex items-start gap-2">
          <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
          <div>
            <p className="text-[9px] uppercase tracking-wider text-faint">
              Хронометраж
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink">
              {formatRuntime(movie)}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
          <div>
            <p className="text-[9px] uppercase tracking-wider text-faint">
              Первый просмотр
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink">
              {formatDateRange(movie.startDate, movie.endDate)}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
          <div>
            <p className="text-[9px] uppercase tracking-wider text-faint">
              Страна
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink">
              {movie.country || "—"}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
          <div>
            <p className="text-[9px] uppercase tracking-wider text-faint">
              Компании
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink">
              {namesLine(movie.companies) || "—"}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Play className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
          <div>
            <p className="text-[9px] uppercase tracking-wider text-faint">
              Тип
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink">
              {typeLabel(movie.type, customTypes)}
            </p>
          </div>
        </div>
        {/* Пересмотры: отдельно от первого просмотра, каждый со своими датами. */}
        {(editable || rewatches.length > 0) && (
          <div className="col-span-2 flex items-start gap-2 border-t border-line pt-2.5">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-[9px] uppercase tracking-wider text-faint">
                  Пересмотры{rewatchCount > 0 ? ` (${rewatchCount})` : ""}
                </p>
                {editable && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({ rewatches: addRewatch(movie.rewatches) })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent"
                  >
                    <Plus className="h-3 w-3" />
                    Добавить пересмотр
                  </button>
                )}
              </div>
              {rewatches.length === 0 ? (
                <p className="mt-1 text-[10px] leading-relaxed text-faint">
                  Пересмотров пока нет. Добавьте даты, если смотрели тайтл
                  повторно.
                </p>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  {rewatches.map((rewatch, index) => (
                    <div
                      key={index}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5"
                    >
                      <span className="text-[10px] font-semibold text-faint">
                        #{index + 1}
                      </span>
                      {editable ? (
                        <>
                          <input
                            type="date"
                            value={rewatch.startDate}
                            aria-label={`Пересмотр ${index + 1}: начало`}
                            onChange={(event) =>
                              onUpdate({
                                rewatches: updateRewatch(
                                  movie.rewatches,
                                  index,
                                  { startDate: event.target.value },
                                ),
                              })
                            }
                            className="field w-[125px] px-2 py-1 text-[10.5px]"
                          />
                          <span className="text-[10px] text-faint">—</span>
                          <input
                            type="date"
                            value={rewatch.endDate}
                            aria-label={`Пересмотр ${index + 1}: окончание`}
                            onChange={(event) =>
                              onUpdate({
                                rewatches: updateRewatch(
                                  movie.rewatches,
                                  index,
                                  { endDate: event.target.value },
                                ),
                              })
                            }
                            className="field w-[125px] px-2 py-1 text-[10.5px]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdate({
                                rewatches: removeRewatch(
                                  movie.rewatches,
                                  index,
                                ),
                              })
                            }
                            title="Удалить пересмотр"
                            aria-label={`Удалить пересмотр ${index + 1}`}
                            className="rounded-md border border-line bg-surface p-1 text-faint transition hover:border-negative/40 hover:text-negative"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] font-medium text-ink">
                          {formatDateRange(rewatch.startDate, rewatch.endDate)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface-2/40 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
            Создатели и рейтинг
          </h3>
          {movie.ageRating && <Badge tone="neutral">{movie.ageRating}</Badge>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <p className="text-[9px] uppercase tracking-wider text-faint">
              Режиссёры
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-ink">
              {namesLine(movie.directors) || "—"}
            </p>
          </div>
          <div>
            <p className="text-[9px] uppercase tracking-wider text-faint">
              Главные актёры
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-ink">
              {namesLine(movie.actors, 10) || "—"}
            </p>
          </div>
        </div>
        {(movie.cast ?? []).length > 0 && (
          <div className="mt-2.5 border-t border-line pt-2">
            <p className="mb-1.5 text-[9px] uppercase tracking-wider text-faint">
              {isVoiceCast(movie)
                ? "Актёры озвучки и роли"
                : "Актёры и роли"}
            </p>
            <div className="max-h-[230px] space-y-1.5 overflow-y-auto pr-1">
              {(movie.cast ?? []).map((person, index) => (
                <div
                  key={`${person.name}-${index}`}
                  className="flex items-center gap-2"
                >
                  {person.profileUrl ? (
                    <button
                      type="button"
                      title="Увеличить фото"
                      onClick={() => setZoomPerson(person)}
                      className="shrink-0 cursor-zoom-in rounded-full transition hover:brightness-110"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- фото TMDb идёт через наш кэш */}
                      <img
                        src={person.profileUrl}
                        alt=""
                        loading="lazy"
                        className="h-7 w-7 rounded-full object-cover"
                      />
                    </button>
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[8px] font-semibold text-faint">
                      {person.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[10.5px] font-medium text-ink">
                      {person.name}
                    </p>
                    {person.character && (
                      <p className="truncate text-[9.5px] text-faint">
                        {person.character}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
            Мои заметки
          </h3>
          {editable && changed && (
            <button
              type="button"
              onClick={() => setComment(savedComment)}
              className="text-[10px] font-semibold text-faint hover:text-negative"
            >
              отменить
            </button>
          )}
        </div>
        {editable ? (
          <>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              placeholder="Что запомнилось? Кому советовать?"
              className="field resize-none text-[12px] leading-relaxed"
            />
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-[9.5px] text-faint">
                {changed ? "Есть несохранённые изменения" : "Сохранено"}
              </span>
              <Button
                size="sm"
                variant={changed ? "primary" : "secondary"}
                disabled={!changed}
                onClick={() => {
                  onUpdate({ comment: comment.trim() });
                  setSavedComment(comment.trim());
                  toast("Комментарий сохранён");
                }}
              >
                Сохранить
              </Button>
            </div>
          </>
        ) : (
          <p className="rounded-lg border border-line bg-surface-2/40 px-2.5 py-2 text-[12px] leading-relaxed text-muted">
            {movie.comment || "Заметок пока нет."}
          </p>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
            Списки
          </h3>
          <ListPlus className="h-3.5 w-3.5 text-faint" />
        </div>
        {editable ? (
          lists.length > 0 ? (
            <div className="grid gap-1 sm:grid-cols-2">
              {lists.map((list) => {
                const active = movie.listIds.includes(list.id);
                return (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => onToggleList(list.id)}
                    className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-2 py-1.5 text-left transition hover:border-line-strong"
                  >
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center text-[11px]"
                      style={{ color: list.color }}
                    >
                      {list.emoji || (
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ background: list.color }}
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink">
                      {list.title}
                    </span>
                    {active ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
                    ) : (
                      <Plus className="h-3.5 w-3.5 shrink-0 text-faint" />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-faint">
              Пользовательских списков пока нет.
            </p>
          )
        ) : activeLists.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {activeLists.map((list) => (
              <span
                key={list.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 py-1 text-[10.5px] font-medium text-ink"
              >
                {list.emoji || (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: list.color }}
                  />
                )}
                {list.title}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-faint">Тайтл не входит в списки.</p>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-faint" />
            <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
              История изменений
            </h3>
          </div>
          <Badge tone={movieHistory.length ? "accent" : "neutral"}>
            {movieHistory.length}
          </Badge>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 p-3">
          <HistoryPanel
            entries={movieHistory}
            onRevert={editable ? onRevert : undefined}
            showField
            limit={15}
            emptyText="Этот тайтл ещё не меняли после добавления."
          />
        </div>
        <p className="mt-2 text-[9px] leading-relaxed text-faint">
          Добавил(а): {creator?.name ?? "—"} · обновил(а):{" "}
          {updater?.name ?? "—"} {relativeTime(movie.updatedAt)}
        </p>
      </section>

      <PosterLightbox
        open={zoomPoster}
        movie={movie}
        onClose={() => setZoomPoster(false)}
      />
      <CastLightbox
        open={Boolean(zoomPerson)}
        person={zoomPerson}
        onClose={() => setZoomPerson(null)}
      />
      <WatchModal
        open={watchOpen}
        movie={movie}
        onClose={() => setWatchOpen(false)}
      />
    </div>
  );
}

export function MovieDrawer({
  movie,
  lists,
  history,
  users,
  customTypes,
  statuses,
  collectionMovies,
  editable,
  onClose,
  onEdit,
  onDelete,
  onCopy,
  onRecommend,
  onUpdate,
  onRevert,
  onToggleList,
  onOpenTheater,
}: {
  movie: Movie | null;
  lists: ListDef[];
  history: HistoryEntry[];
  users: User[];
  customTypes: TypeDef[];
  statuses: StatusDef[];
  collectionMovies: Movie[];
  editable: boolean;
  onClose: () => void;
  onEdit: (movie: Movie) => void;
  onDelete: (movie: Movie) => void;
  onCopy?: (movie: Movie) => void;
  onRecommend?: (movie: Movie) => void;
  onUpdate: (id: string, patch: Partial<Movie>) => void;
  onRevert: (entryId: string) => void;
  onToggleList: (movieId: string, listId: string) => void;
  onOpenTheater?: (options?: {
    wpartyUrl?: string;
    autoplayTab?: "player" | "wparty";
  }) => void;
}) {
  if (!movie) return null;
  return (
    <Drawer
      open={Boolean(movie)}
      onClose={onClose}
      title="Карточка тайтла"
      subtitle={`Обновлено ${relativeTime(movie.updatedAt)}${
        editable ? "" : " · только чтение"
      }`}
      width="max-w-[520px]"
      footer={
        <>
          {editable && (
            <Button
              variant="ghost"
              size="md"
              className="text-negative hover:bg-negative/10 hover:text-negative"
              onClick={() => onDelete(movie)}
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Удалить</span>
            </Button>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {onRecommend && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => onRecommend(movie)}
              >
                <Send className="h-4 w-4" />
                Посоветовать
              </Button>
            )}
            <Button variant="secondary" size="md" onClick={onClose}>
              Закрыть
            </Button>
            {!editable && onCopy && (
              <Button variant="primary" size="md" onClick={() => onCopy(movie)}>
                <Copy className="h-4 w-4" />
                Добавить себе
              </Button>
            )}
            {editable && (
              <Button variant="primary" size="md" onClick={() => onEdit(movie)}>
                <Pencil className="h-4 w-4" />
                Редактировать
              </Button>
            )}
          </div>
        </>
      }
    >
      <DrawerBody
        key={movie.id}
        movie={movie}
        lists={lists}
        history={history}
        users={users}
        customTypes={customTypes}
        statuses={statuses}
        collectionMovies={collectionMovies}
        editable={editable}
        onUpdate={(patch) => onUpdate(movie.id, patch)}
        onRevert={onRevert}
        onToggleList={(listId) => onToggleList(movie.id, listId)}
        onOpenTheater={onOpenTheater}
      />
    </Drawer>
  );
}
