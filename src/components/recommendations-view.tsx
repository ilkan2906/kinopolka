"use client";

import { useMemo, useState } from "react";
import {
  BrainCircuit,
  Check,
  Clapperboard,
  FlaskConical,
  GitMerge,
  Plus,
  Sparkles,
  UserRound,
  Wand2,
} from "lucide-react";
import { GENRES, TYPE_LABELS } from "@/lib/constants";
import type { Movie, User } from "@/lib/types";
import {
  buildRecommendations,
  type Recommendation,
  type RecommendationMode,
} from "@/lib/recommendations";
import { cn, plural } from "@/lib/utils";
import { Button } from "./ui";
import { Poster } from "./poster";
import {
  EMPTY_QUICK_FILTERS,
  QuickFilters,
  countQuickFilters,
  matchesQuickFilters,
  type QuickFilterState,
} from "./view-filters";
import { TitlePreviewModal, type PreviewSeed } from "./title-preview";

const MODES: {
  id: RecommendationMode;
  label: string;
  short: string;
  hint: string;
  icon: typeof Sparkles;
}[] = [
  {
    id: "hybrid",
    label: "Гибрид",
    short: "Гибрид",
    hint: "Смесь контентных и коллаборативных сигналов: похожие по смыслу тайтлы плюс вкусы участников с похожими оценками. Работает лучше всего и не пустеет, когда оценок мало.",
    icon: GitMerge,
  },
  {
    id: "embeddings",
    label: "Эмбеддинги и нейросети",
    short: "Эмбеддинги",
    hint: "Векторная близость: описание, жанры, ключевые слова, режиссёры и актёры превращаются в TF-IDF-вектор, а рекомендации — это тайтлы с самым близким вектором к вашему вкусу.",
    icon: BrainCircuit,
  },
  {
    id: "content",
    label: "Контентные",
    short: "Контент",
    hint: "Явные признаки без векторной модели: совпадение жанров, года, режиссёра, актёров, ключевых слов и слов из описания. Понятно, почему тайтл попал в список.",
    icon: Wand2,
  },
  {
    id: "collab",
    label: "Коллаборативная фильтрация",
    short: "Коллаборативная",
    hint: "«Тем, кто смотрел это, понравилось вот это». Сравниваем ваши оценки, статусы и просмотры с другими участниками полки и ищем пересечения вкусов.",
    icon: UserRound,
  },
  {
    id: "cold",
    label: "Холодный старт",
    short: "Холодный старт",
    hint: "Для новичков без истории: популярное на доступных полках. Можно выбрать любимые жанры — тогда в рекомендации попадут только они.",
    icon: FlaskConical,
  },
];

const EPISODIC = new Set(["series", "animatedSeries", "dorama", "anime"]);

function typeName(type: string) {
  return (TYPE_LABELS[type] ?? "Тайтл").toLowerCase();
}

export function RecommendationsView({
  movies,
  users,
  currentUserId,
  canAdd,
  onAdd,
}: {
  movies: Movie[];
  users: User[];
  currentUserId: string;
  canAdd: boolean;
  onAdd: (movie: Movie) => void;
}) {
  const [mode, setMode] = useState<RecommendationMode>("hybrid");
  const [added, setAdded] = useState<string[]>([]);
  const [coldGenres, setColdGenres] = useState<string[]>([]);
  const [quick, setQuick] = useState<QuickFilterState>(EMPTY_QUICK_FILTERS);
  const [preview, setPreview] = useState<{
    item: Recommendation;
    seed: PreviewSeed;
  } | null>(null);

  const result = useMemo(
    () =>
      buildRecommendations(movies, currentUserId, users, mode, { coldGenres }),
    [movies, currentUserId, users, mode, coldGenres],
  );

  const activeMode = MODES.find((item) => item.id === mode) ?? MODES[0];

  const available = useMemo(
    () => result.items.filter((item) => !added.includes(item.movie.id)),
    [result.items, added],
  );

  const filtered = useMemo(
    () =>
      available.filter((item) =>
        matchesQuickFilters(
          {
            type: EPISODIC.has(item.movie.type) ? "series" : "movie",
            genres: item.movie.genres,
            year: item.movie.year,
            rating: item.movie.rating,
          },
          quick,
        ),
      ),
    [available, quick],
  );

  const maxScore = filtered[0]?.score ?? available[0]?.score ?? 1;

  const typeOptions = useMemo(() => {
    const present = new Set(available.map((item) => item.movie.type));
    const options: { value: string; label: string }[] = [];
    if ([...present].some((type) => !EPISODIC.has(type))) {
      options.push({ value: "movie", label: "Фильмы" });
    }
    if ([...present].some((type) => EPISODIC.has(type))) {
      options.push({ value: "series", label: "Сериалы" });
    }
    return options;
  }, [available]);

  const genreOptions = useMemo(() => {
    const set = new Set(GENRES);
    for (const item of available) {
      item.movie.genres.forEach((genre) => set.add(genre));
    }
    return [...set].sort((a, b) => a.localeCompare(b, "ru"));
  }, [available]);

  const coldGenreChoices = useMemo(() => {
    const set = new Set(GENRES);
    for (const movie of movies) {
      movie.genres.forEach((genre) => set.add(genre));
    }
    return [...set].sort((a, b) => a.localeCompare(b, "ru"));
  }, [movies]);

  // Тематические полки внутри выдачи. Они помогают быстро выбрать, если
  // рекомендаций много: короткое на вечер, сериалы и фильмы.
  const shelves = useMemo(() => {
    const short = filtered.filter(
      (item) =>
        (item.movie.durationMin ?? 0) > 0 &&
        (item.movie.durationMin ?? 0) <= 100,
    );
    const series = filtered.filter((item) =>
      EPISODIC.has(item.movie.type),
    );
    const films = filtered.filter((item) => !EPISODIC.has(item.movie.type));
    return [
      { id: "short", title: "Короткое на вечер", items: short },
      { id: "series", title: "Сериалы и аниме", items: series },
      { id: "films", title: "Фильмы", items: films },
    ].filter((shelf) => shelf.items.length >= 4);
  }, [filtered]);

  const handleAdd = (item: Recommendation) => {
    onAdd(item.movie);
    setAdded((prev) => [...prev, item.movie.id]);
  };

  const openPreview = (item: Recommendation) => {
    const movie = item.movie;
    setPreview({
      item,
      seed: {
        tmdbId: movie.tmdbId,
        kind: movie.tmdbKind ?? null,
        title: movie.title,
        originalTitle: movie.originalTitle,
        year: movie.year,
        type: movie.type,
        genres: movie.genres,
        country: movie.country,
        posterUrl: movie.posterUrl,
        overview: movie.description,
        rating: null,
        tags: movie.tags ?? [],
        reasons: item.reasons,
      },
    });
  };

  const closePreview = () => setPreview(null);

  const emptyCopy = () => {
    if (mode === "collab" && !result.collabReady) {
      return {
        title: "Пока недостаточно общих оценок",
        text: "Коллаборативный способ сравнивает ваши оценки и просмотры с другими людьми. Добавьте оценки своим тайтлам и откройте доступ к чужим листам — тогда появятся совпадения. А пока включите «Гибрид» или «Эмбеддинги»: они работают даже без оценок.",
      };
    }
    if (mode === "cold" && coldGenres.length > 0) {
      return {
        title: "В выбранных жанрах пока пусто",
        text: "Снимите часть жанров или выберите другие — рекомендации холодного старта берут тайтлы из доступных вам листов.",
      };
    }
    return {
      title: "Пока нечего рекомендовать",
      text: "Добавьте хотя бы несколько тайтлов в свой лист и откройте доступ к листам других участников. Рекомендации строятся по вашему вкусу и по тому, что смотрят люди с похожими интересами.",
    };
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-ink">
              Что посмотреть дальше
            </h2>
            <p className="mt-1 max-w-2xl text-[10.5px] leading-relaxed text-muted">
              {activeMode.hint}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[9.5px] text-faint">
            <span className="rounded-full border border-line bg-surface-2 px-2 py-1">
              в вашем листе: {result.profileMovies}
            </span>
            <span className="rounded-full border border-line bg-surface-2 px-2 py-1">
              похожих участников: {result.similarUsers}
            </span>
            {mode !== "cold" && (
              <span
                className={cn(
                  "rounded-full border px-2 py-1",
                  result.collabReady
                    ? "border-positive/25 bg-positive/10 text-positive"
                    : "border-line bg-surface-2",
                )}
              >
                {result.collabReady
                  ? "коллаборативные данные есть"
                  : "мало общих оценок"}
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {MODES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                title={item.hint}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
                  mode === item.id
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {mode === "cold" && (
          <div className="mt-3 rounded-xl border border-line bg-surface-2/40 px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">
              Выберите любимые жанры
            </p>
            <div className="mt-1.5 flex max-h-24 flex-wrap gap-1 overflow-y-auto pr-1">
              {coldGenreChoices.map((genre) => {
                const active = coldGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setColdGenres((prev) =>
                        prev.includes(genre)
                          ? prev.filter((value) => value !== genre)
                          : [...prev, genre],
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition",
                      active
                        ? "border-accent/40 bg-accent-soft text-accent"
                        : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {active && <Check className="h-2.5 w-2.5" />}
                    {genre}
                  </button>
                );
              })}
            </div>
            {coldGenres.length > 0 && (
              <button
                type="button"
                onClick={() => setColdGenres([])}
                className="mt-1.5 text-[10px] font-semibold text-faint transition hover:text-negative"
              >
                Сбросить жанры
              </button>
            )}
          </div>
        )}
      </section>

      <QuickFilters
        filters={quick}
        onChange={setQuick}
        typeOptions={typeOptions}
        genreOptions={genreOptions}
        showRating={false}
        hint="Фильтры применяются к текущей выдаче рекомендаций."
      />

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-5 py-10 text-center">
          <p className="text-[12px] font-semibold text-ink">{emptyCopy().title}</p>
          <p className="mx-auto mt-1.5 max-w-xl text-[10.5px] leading-relaxed text-muted">
            {emptyCopy().text}
          </p>
          {(mode === "collab" && !result.collabReady) ||
          (countQuickFilters(quick) > 0 && filtered.length === 0) ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                if (mode === "collab" && !result.collabReady) setMode("hybrid");
                setQuick(EMPTY_QUICK_FILTERS);
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {mode === "collab" && !result.collabReady
                ? "Перейти к гибриду"
                : "Сбросить фильтры"}
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-faint">
              {filtered.length}{" "}
              {plural(filtered.length, "тайтл", "тайтла", "тайтлов")} · сначала
              самые близкие
            </p>
            <span className="rounded-full border border-line bg-surface-2 px-2 py-1 text-[9.5px] text-faint">
              {activeMode.short}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {filtered.map((item) => {
              const movie = item.movie;
              const matched = Math.max(
                8,
                Math.round((item.score / maxScore) * 100),
              );
              return (
                <div
                  key={movie.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface p-2 shadow-soft transition hover:border-accent/30"
                >
                  <button
                    type="button"
                    onClick={() => openPreview(item)}
                    className="relative block text-left"
                    title={`Открыть карточку «${movie.title}»`}
                  >
                    <Poster
                      movie={{
                        title: movie.title,
                        type: movie.type,
                        year: movie.year,
                        posterUrl: movie.posterUrl,
                      }}
                      variant="fill"
                    />
                    <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[9.5px] font-bold text-[#f5c451] backdrop-blur-sm">
                      {matched}%
                    </span>
                  </button>
                  <div className="mt-2 flex min-h-0 flex-1 flex-col">
                    <button
                      type="button"
                      onClick={() => openPreview(item)}
                      className="line-clamp-2 text-left text-[11.5px] font-semibold leading-tight text-ink transition hover:text-accent"
                      title={movie.title}
                    >
                      {movie.title}
                    </button>
                    <p className="mt-0.5 text-[9.5px] text-faint">
                      {movie.year > 0 ? `${movie.year} · ` : ""}
                      {typeName(movie.type)}
                      {item.owners > 1 ? ` · у ${item.owners} человек` : ""}
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {item.reasons.slice(0, 2).map((reason) => (
                        <li
                          key={reason}
                          className="line-clamp-2 text-[9px] leading-snug text-muted"
                        >
                          {reason}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        disabled={!canAdd}
                        onClick={() => handleAdd(item)}
                      >
                        {canAdd ? (
                          <Plus className="h-3 w-3" />
                        ) : (
                          <Check className="h-3 w-3" />
                        )}
                        {canAdd ? "Добавить себе" : "Только просмотр"}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {shelves.length > 0 && (
            <div className="space-y-4 pt-2">
              <div>
                <h3 className="font-display text-[14px] font-semibold text-ink">
                  Тематические полки
                </h3>
                <p className="mt-0.5 text-[10px] text-muted">
                  Быстрый выбор внутри текущей выдачи — без смены режима.
                </p>
              </div>
              {shelves.map((shelf) => (
                <div key={shelf.id} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Clapperboard className="h-3.5 w-3.5 text-accent" />
                    <p className="text-[11.5px] font-semibold text-ink">
                      {shelf.title}
                    </p>
                    <span className="text-[9.5px] text-faint">
                      {shelf.items.length}
                    </span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {shelf.items.slice(0, 12).map((item) => (
                      <button
                        key={item.movie.id}
                        type="button"
                        onClick={() => openPreview(item)}
                        className="w-[92px] shrink-0 text-left"
                        title={item.movie.title}
                      >
                        <Poster
                          movie={{
                            title: item.movie.title,
                            type: item.movie.type,
                            year: item.movie.year,
                            posterUrl: item.movie.posterUrl,
                          }}
                          variant="fill"
                        />
                        <p className="mt-1 line-clamp-2 text-[9.5px] font-medium leading-tight text-muted">
                          {item.movie.title}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <p className="text-[9.5px] leading-relaxed text-faint">
        Рекомендации не меняют чужие листы и не копируют оценки: кнопка
        «Добавить себе» создаёт вашу собственную запись со статусом «Хочу
        посмотреть». «Эмбеддинги» используют TF-IDF + косинусную близость,
        «контентные» — явные признаки, «коллаборативные» — пересечения оценок
        и статусов участников, «гибрид» смешивает контент и коллаборацию, а
        «холодный старт» показывает популярное для новичков.
      </p>

      <TitlePreviewModal
        seed={preview?.seed ?? null}
        canAdd={canAdd}
        added={preview ? added.includes(preview.item.movie.id) : false}
        onAdd={() => {
          if (preview) handleAdd(preview.item);
        }}
        onClose={closePreview}
      />
    </div>
  );
}
