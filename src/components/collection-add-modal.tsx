"use client";

import { useCallback, useRef, useState } from "react";
import {
  Building2,
  Check,
  Film,
  Layers3,
  Loader2,
  Search,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { MovieDraft } from "@/lib/types";
import type {
  TmdbCompanyHit,
  TmdbDetails,
  TmdbPersonHit,
} from "@/lib/tmdb";
import { normalizeTitle, plural } from "@/lib/utils";
import { PosterLightbox } from "./poster-lightbox";
import type { PosterData } from "./poster";
import { Badge, Button, Modal } from "./ui";

// По какому признаку собираем подборку. Официальная коллекция TMDb — это
// готовый набор частей («Гарри Поттер»), а студия и режиссёр собираются
// запросами к TMDb: так можно взять, например, все фильмы Pixar.
type PickMode = "collection" | "company" | "director" | "actor";

const MODES: { id: PickMode; label: string; hint: string; icon: typeof Film }[] =
  [
    {
      id: "collection",
      label: "Коллекция",
      hint: "Официальная подборка TMDb: все части франшизы",
      icon: Layers3,
    },
    {
      id: "company",
      label: "Студия",
      hint: "Все фильмы и сериалы одной компании",
      icon: Building2,
    },
    {
      id: "director",
      label: "Режиссёр",
      hint: "Фильмы режиссёра и сериалы, которые он создал",
      icon: UserRound,
    },
    {
      id: "actor",
      label: "Актёр",
      hint: "Фильмы и сериалы, где актёр играл или озвучивал роль",
      icon: UserRound,
    },
  ];

interface ShelfPart {
  tmdbId: number;
  kind: "movie" | "tv";
  title: string;
  originalTitle: string;
  year: number;
  posterUrl: string;
  overview: string;
}

interface Shelf {
  name: string;
  collectionTmdbId: number | null;
  parts: ShelfPart[];
}

function keyOf(part: { tmdbId: number; kind: "movie" | "tv" }) {
  return `${part.kind}-${part.tmdbId}`;
}

export function CollectionAddModal({
  open,
  onClose,
  onAdd,
  existingTitles = [],
  existingMovieKeys = [],
  existingTmdbKeys = [],
  initialQuery = "",
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (drafts: MovieDraft[], collectionName: string) => void;
  existingTitles?: string[];
  existingMovieKeys?: string[];
  existingTmdbKeys?: string[];
  initialQuery?: string;
}) {
  const [mode, setMode] = useState<PickMode>("collection");
  const [query, setQuery] = useState(initialQuery);
  const [hits, setHits] = useState<
    | { kind: "collection"; items: { id: number; name: string; posterUrl: string; overview: string }[] }
    | { kind: "company"; items: TmdbCompanyHit[] }
    | { kind: "director"; items: TmdbPersonHit[] }
    | { kind: "actor"; items: TmdbPersonHit[] }
    | null
  >(null);
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [zoomPoster, setZoomPoster] = useState<PosterData | null>(null);
  const detailsCache = useRef(new Map<string, TmdbDetails>());

  // «Уже на полке» проверяем так же, как при добавлении: по номеру TMDb или
  // по названию вместе с годом. Иначе ремейк с тем же названием («Король Лев»
  // 1994 и 2019) ошибочно считался бы уже добавленным.
  const lowered = new Set(
    existingTitles.map((title) => normalizeTitle(title)),
  );
  const existingKeys = new Set(existingMovieKeys);
  const existingTmdb = new Set(existingTmdbKeys);
  const isExisting = (part: ShelfPart) =>
    existingTmdb.has(`${part.kind}-${part.tmdbId}`) ||
    (existingMovieKeys.length > 0 && part.year > 0
      ? existingKeys.has(`${normalizeTitle(part.title)}:${part.year}`)
      : lowered.has(normalizeTitle(part.title)));

  const resetShelf = () => {
    setShelf(null);
    setPicked([]);
    setError(null);
  };

  const switchMode = (next: PickMode) => {
    setMode(next);
    setHits(null);
    resetShelf();
    setError(null);
  };

  const search = useCallback(async () => {
    const clean = query.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setHits(null);
    resetShelf();
    try {
      if (mode === "collection") {
        const response = await fetch(
          `/api/tmdb?collectionQuery=${encodeURIComponent(clean)}`,
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
        setHits({ kind: "collection", items: data.collections ?? [] });
      } else if (mode === "company") {
        const response = await fetch(
          `/api/tmdb?companyQuery=${encodeURIComponent(clean)}`,
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
        setHits({ kind: "company", items: data.companies ?? [] });
      } else {
        const response = await fetch(
          `/api/tmdb?personQuery=${encodeURIComponent(clean)}`,
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
        setHits({
          kind: mode === "director" ? "director" : "actor",
          items: data.people ?? [],
        });
      }
    } catch (event) {
      setError(
        event instanceof Error
          ? event.message
          : "Не удалось найти подборку в TMDb",
      );
    } finally {
      setLoading(false);
    }
  }, [mode, query]);

  const applyShelf = (next: Shelf) => {
    setShelf(next);
    setNameDraft(next.name);
    // Отмечаем все части, включая уже существующие: для них коллекция тоже
    // должна примениться, а не только для новых.
    setPicked(next.parts.map((part) => keyOf(part)));
  };

  const openCollection = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/tmdb?collection=${id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
      const next = data.collection as {
        id: number;
        name: string;
        parts: {
          tmdbId: number;
          title: string;
          originalTitle: string;
          year: number;
          posterUrl: string;
          overview: string;
        }[];
      };
      applyShelf({
        name: next.name,
        collectionTmdbId: next.id,
        parts: next.parts.map((part) => ({ ...part, kind: "movie" as const })),
      });
    } catch (event) {
      setError(
        event instanceof Error ? event.message : "Не удалось загрузить коллекцию",
      );
    } finally {
      setLoading(false);
    }
  };

  const openShelf = async (url: string, name: string, collectionId: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(url);
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
      applyShelf({
        name,
        collectionTmdbId: collectionId,
        parts: (data.shelves ?? []) as ShelfPart[],
      });
    } catch (event) {
      setError(
        event instanceof Error ? event.message : "Не удалось загрузить подборку",
      );
    } finally {
      setLoading(false);
    }
  };

  const togglePart = (id: string) => {
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id],
    );
  };

  const detailsOf = async (part: ShelfPart) => {
    const key = keyOf(part);
    const cached = detailsCache.current.get(key);
    if (cached) return cached;
    const response = await fetch(
      `/api/tmdb?kind=${part.kind}&id=${part.tmdbId}`,
    );
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
    const item = data.item as TmdbDetails;
    detailsCache.current.set(key, item);
    return item;
  };

  const submit = async () => {
    if (!shelf || picked.length === 0) return;
    const collectionName = nameDraft.trim() || shelf.name;
    const parts = shelf.parts.filter((part) => picked.includes(keyOf(part)));
    setPreparing({ done: 0, total: parts.length });
    setError(null);
    try {
      const drafts: MovieDraft[] = [];
      for (const part of parts) {
        let details: TmdbDetails | null = null;
        try {
          details = await detailsOf(part);
        } catch {
          details = null;
        }
        drafts.push({
          tmdbId: part.tmdbId,
          tmdbKind: part.kind,
          title: details?.title || part.title,
          originalTitle: details?.originalTitle || part.originalTitle,
          type: details?.type ?? (part.kind === "tv" ? "series" : "movie"),
          // Статус всегда ручной: по умолчанию «Хочу посмотреть».
          status: "want",
          year: details?.year ?? part.year,
          genres: details?.genres ?? [],
          country: details?.country ?? "",
          companies: (details?.companies ?? []).map(
            (company) => company.name,
          ),
          description: details?.overview || part.overview || "",
          posterUrl: details?.posterUrl || part.posterUrl || "",
          directors: details?.directors ?? [],
          actors: details?.actors ?? [],
          cast: details?.cast ?? [],
          ageRating: details?.ageRating ?? "",
          recommended: false,
          durationMin: details?.durationMin ?? null,
          seasonsTotal: details?.seasonsTotal ?? null,
          seasonCurrent: 1,
          episodesTotal: details?.episodesTotal ?? null,
          episodeDurationMin: details?.episodeDurationMin ?? null,
          episodeCurrent: 0,
          trackEpisodes: false,
          seasonEpisodes: details?.seasonEpisodes ?? [],
          rating: null,
          comment: "",
          startDate: "",
          endDate: "",
          collection: collectionName,
          collectionTmdbId: shelf.collectionTmdbId,
          listIds: [],
        });
        setPreparing((prev) =>
          prev ? { ...prev, done: prev.done + 1 } : prev,
        );
      }
      onAdd(drafts, collectionName);
      setPreparing(null);
      setShelf(null);
      setHits(null);
      setQuery("");
      onClose();
    } catch (event) {
      setPreparing(null);
      setError(
        event instanceof Error ? event.message : "Не удалось подготовить тайтлы",
      );
    }
  };

  const currentMode = MODES.find((item) => item.id === mode) ?? MODES[0];
  const alreadyCount = shelf
    ? shelf.parts.filter((part) => isExisting(part)).length
    : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Добавить подборку целиком"
      description="Соберите сразу всю франшизу, фильмографию режиссёра или каталог студии. Метаданные TMDb заполнятся сами, а статусы, оценки и заметки останутся ручными."
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="max-w-[300px] text-[10px] leading-relaxed text-faint">
            Уже добавленные тайтлы не дублируются — к ним просто применится
            выбранная коллекция.
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={onClose}>
              Закрыть
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!shelf || picked.length === 0 || Boolean(preparing)}
              onClick={() => void submit()}
            >
              {preparing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Layers3 className="h-4 w-4" />
              )}
              {preparing
                ? `Готовим ${preparing.done} из ${preparing.total}…`
                : picked.length === 0
                  ? "Выберите тайтлы"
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
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2/50 p-1 sm:grid-cols-4">
          {MODES.map((item) => {
            const Icon = item.icon;
            const active = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchMode(item.id)}
                className={
                  active
                    ? "flex items-center justify-center gap-1.5 rounded-lg border border-accent/50 bg-accent-soft px-1.5 py-1.5 text-[10.5px] font-semibold text-accent"
                    : "flex items-center justify-center gap-1.5 rounded-lg border border-transparent px-1.5 py-1.5 text-[10.5px] font-medium text-muted transition hover:bg-surface-3 hover:text-ink"
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
        <p className="px-1 text-[10px] leading-relaxed text-faint">
          {currentMode.hint}
        </p>

        <div className="flex gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void search();
              }}
              placeholder={
                mode === "collection"
                  ? "Например: Три богатыря"
                  : mode === "company"
                    ? "Например: Pixar, Союзмультфильм"
                    : mode === "director"
                      ? "Например: Кристофер Нолан"
                      : "Например: Леонардо ДиКаприо"
              }
              className="field bg-surface pl-8 text-[12.5px]"
            />
          </div>
          <Button
            variant="secondary"
            size="md"
            disabled={loading || !query.trim()}
            onClick={() => void search()}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Найти"}
          </Button>
        </div>

        <p className="rounded-xl border border-dashed border-line bg-surface-2/40 px-3 py-2 text-[10px] leading-relaxed text-faint">
          <Sparkles className="mr-1 inline h-3 w-3 text-accent" />
          {mode === "collection"
            ? "Официальные коллекции есть не у всех серий. Если TMDb не нашёл её по названию, попробуйте оригинальное название, студию, режиссёра или актёра."
            : mode === "company"
              ? "Студия находится по английскому или русскому названию. В подборку попадут фильмы и сериалы, где она указана производителем."
              : mode === "director"
                ? "Режиссёр находится по имени и фамилии. В подборку попадут фильмы, где он режиссёр, и сериалы, где он создатель."
                : "Актёр находится по имени и фамилии. В подборку попадут фильмы и сериалы с его участием, включая озвучку."}
        </p>

        {error && (
          <p className="rounded-lg border border-negative/30 bg-negative/10 px-3 py-2 text-[11px] text-negative">
            {error}
          </p>
        )}

        {hits && hits.items.length === 0 && !loading && (
          <p className="px-1 py-4 text-center text-[11.5px] text-faint">
            Ничего не нашлось. Проверьте название или смените критерий.
          </p>
        )}

        {hits?.kind === "collection" && hits.items.length > 0 && !shelf && (
          <div className="space-y-1">
            {hits.items.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => void openCollection(hit.id)}
                className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-line hover:bg-surface-2"
              >
                <span
                  className="h-12 w-8 shrink-0 cursor-zoom-in overflow-hidden rounded bg-surface-3 transition hover:brightness-110"
                  title="Увеличить постер"
                  onClick={(event) => {
                    event.stopPropagation();
                    event.preventDefault();
                    if (hit.posterUrl) {
                      setZoomPoster({
                        title: hit.name,
                        type: "movie",
                        year: 0,
                        posterUrl: hit.posterUrl,
                      });
                    }
                  }}
                >
                  {hit.posterUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
                    <img
                      src={hit.posterUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-ink">
                    {hit.name}
                  </span>
                  {hit.overview && (
                    <span className="mt-0.5 line-clamp-2 block text-[10px] leading-relaxed text-faint">
                      {hit.overview}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}

        {hits?.kind === "company" && hits.items.length > 0 && !shelf && (
          <div className="space-y-1">
            {hits.items.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() =>
                  void openShelf(
                    `/api/tmdb?company=${hit.id}`,
                    hit.name,
                    null,
                  )
                }
                className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-line hover:bg-surface-2"
              >
                <span className="flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-3 text-faint">
                  {hit.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- логотип идёт через прокси
                    <img
                      src={hit.logoUrl}
                      alt=""
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <Building2 className="h-4 w-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-ink">
                    {hit.name}
                  </span>
                  {hit.country && (
                    <span className="block text-[9.5px] text-faint">
                      {hit.country}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}

        {(hits?.kind === "director" || hits?.kind === "actor") &&
          hits.items.length > 0 &&
          !shelf && (
          <div className="space-y-1">
            {hits.items.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() =>
                  void openShelf(
                    `/api/tmdb?person=${hit.id}${
                      hits.kind === "actor" ? "&personRole=actor" : ""
                    }`,
                    hit.name,
                    null,
                  )
                }
                className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-line hover:bg-surface-2"
              >
                <span className="h-11 w-8 shrink-0 overflow-hidden rounded-full bg-surface-3">
                  {hit.profileUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- фото идёт через прокси
                    <img
                      src={hit.profileUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-ink">
                    {hit.name}
                  </span>
                  {hit.knownFor && (
                    <span className="block truncate text-[9.5px] text-faint">
                      {hit.knownFor}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}

        {shelf && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-ink">
                {shelf.name}
              </p>
              <Badge tone="neutral">
                {shelf.parts.length}{" "}
                {plural(shelf.parts.length, "тайтл", "тайтла", "тайтлов")}
              </Badge>
              <button
                type="button"
                className="text-[10px] font-semibold text-accent hover:underline"
                onClick={() => {
                  setShelf(null);
                  setPicked([]);
                }}
              >
                Другая
              </button>
            </div>
            <label className="block">
              <span className="label">Название коллекции на полке</span>
              <input
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                placeholder="Например, Гарри Поттер"
                className="field h-8 py-1 text-[11.5px]"
                maxLength={80}
              />
              <span className="mt-0.5 block text-[9px] text-faint">
                Под этим названием тайтлы объединятся в коллекцию.{" "}
                {alreadyCount > 0
                  ? `Уже на полке: ${alreadyCount} — им тоже назначим эту коллекцию.`
                  : ""}
              </span>
            </label>
            <div className="max-h-[320px] space-y-1 overflow-y-auto pr-1">
              {shelf.parts.map((part) => {
                const active = picked.includes(keyOf(part));
                const already = isExisting(part);
                return (
                  <button
                    key={keyOf(part)}
                    type="button"
                    onClick={() => togglePart(keyOf(part))}
                    className={
                      active
                        ? "flex w-full items-center gap-3 rounded-xl border border-accent/45 bg-accent-soft/40 px-2.5 py-1.5 text-left"
                        : "flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-1.5 text-left transition hover:border-line hover:bg-surface-2"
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
                    <span
                      className="h-11 w-7 shrink-0 cursor-zoom-in overflow-hidden rounded bg-surface-3 transition hover:brightness-110"
                      title="Увеличить постер"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.preventDefault();
                        if (part.posterUrl) {
                          setZoomPoster({
                            title: part.title,
                            type: part.kind === "tv" ? "series" : "movie",
                            year: part.year,
                            posterUrl: part.posterUrl,
                          });
                        }
                      }}
                    >
                      {part.posterUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
                        <img
                          src={part.posterUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-semibold text-ink">
                        {part.title}
                      </span>
                      <span className="block text-[9.5px] text-faint">
                        {part.kind === "tv" ? "сериал" : "фильм"} ·{" "}
                        {part.year || "год неизвестен"}
                        {already ? " · уже на полке, обновим коллекцию" : ""}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <PosterLightbox
        open={Boolean(zoomPoster)}
        movie={zoomPoster}
        onClose={() => setZoomPoster(null)}
      />
    </Modal>
  );
}
