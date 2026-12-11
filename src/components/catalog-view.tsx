"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Compass,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Star,
  X,
} from "lucide-react";
import {
  CATALOG_COLLECTIONS,
  CATALOG_MOVIE_GENRES,
  CATALOG_NEW,
  CATALOG_TOP_CRITERIA,
  CATALOG_TOPS,
  CATALOG_TV_GENRES,
  catalogKindLabel,
  type CatalogItem,
  type CatalogKind,
  type CatalogResponse,
  type CatalogListDef,
  type CatalogTopCriterion,
} from "@/lib/catalog";
import { cn, plural } from "@/lib/utils";
import { Badge, Button } from "./ui";
import { Poster } from "./poster";
import {
  EMPTY_QUICK_FILTERS,
  QuickFilters,
  matchesQuickFilters,
  type QuickFilterState,
} from "./view-filters";
import { TitlePreviewModal } from "./title-preview";
import { TmdbFilters } from "./tmdb-filters";
import {
  EMPTY_TMDB_FILTERS,
  countTmdbFilters,
  hasTmdbFilters,
  tmdbDiscoverUrl,
  type TmdbFilterState,
} from "@/lib/tmdb-filters";

type SelectionGroup = "tops" | "new" | "collections" | "genre" | "country" | "year";

interface Selection {
  group: SelectionGroup;
  id: string;
}

function listToSelection(list: CatalogListDef): Selection {
  return { group: list.group, id: list.key };
}

function votesLabel(votes: number) {
  if (votes >= 1000) {
    const value = votes / 1000;
    return `${value >= 10 ? Math.round(value) : value.toFixed(1)} тыс.`;
  }
  return String(votes);
}

// Низкоуровневые сетевые ошибки вроде «fetch failed» ничего не говорят
// человеку. Показываем понятный текст, а техническую подробность оставляем
// в консоли браузера.
function readableError(cause: unknown, fallback: string) {
  const message = cause instanceof Error ? cause.message : "";
  if (!message) return fallback;
  if (
    /fetch failed|failed to fetch|networkerror|load failed|network request failed|timed? ?out|abort|econn|enotfound|socket|offline/i.test(
      message,
    )
  ) {
    return fallback;
  }
  return message;
}

// Один разбор ответа на оба запроса: первая страница и «Показать ещё».
// Так ошибка сервера не превращается в пустой список.
async function readCatalog(response: Response): Promise<CatalogResponse> {
  const data = (await response.json()) as CatalogResponse & {
    error?: string;
  };
  if (!response.ok || data.error) {
    throw new Error(data.error || "Не удалось загрузить каталог");
  }
  return data;
}

// Поля подбора по фильтрам приходят от /api/tmdb?discover=1 в формате карточки
// каталога, поэтому список результатов можно рисовать тем же гридом.
async function readDiscover(response: Response): Promise<{
  items: CatalogItem[];
  page: number;
  totalPages: number;
  totalResults: number;
  hasMore: boolean;
}> {
  const data = (await response.json()) as {
    items?: CatalogItem[];
    page?: number;
    totalPages?: number;
    totalResults?: number;
    hasMore?: boolean;
    error?: string;
  };
  if (!response.ok || data.error) {
    throw new Error(data.error || "Не удалось подобрать тайтлы");
  }
  return {
    items: data.items ?? [],
    page: data.page ?? 1,
    totalPages: data.totalPages ?? 1,
    totalResults: data.totalResults ?? 0,
    hasMore: Boolean(data.hasMore),
  };
}

// Поиск по названию через /api/tmdb?q=. Вынесено из эффекта, чтобы догрузка
// следующей страницы не дублировала разбор ответа.
async function readSearchItems(response: Response): Promise<CatalogItem[]> {
  const data = (await response.json()) as {
    items?: {
      tmdbId: number;
      kind: CatalogKind;
      title: string;
      originalTitle: string;
      year: number;
      type: string;
      genres?: string[];
      posterUrl: string;
      overview: string;
      country?: string;
      rating?: number | null;
      votes?: number;
    }[];
    error?: string;
  };
  if (!response.ok || data.error) {
    throw new Error(data.error || "Не удалось выполнить поиск");
  }
  return (data.items ?? []).map<CatalogItem>((raw) => ({
    tmdbId: raw.tmdbId,
    kind: raw.kind,
    title: raw.title,
    originalTitle: raw.originalTitle,
    year: raw.year,
    type: raw.type,
    genres: raw.genres ?? [],
    country: raw.country ?? "",
    posterUrl: raw.posterUrl,
    overview: raw.overview,
    rating: raw.rating ?? null,
    votes: raw.votes ?? 0,
  }));
}

function CatalogListItemCard({
  list,
  onOpen,
}: {
  list: CatalogListDef;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex min-h-[150px] flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface p-4 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-accent/40"
    >
      <span
        className="pointer-events-none absolute inset-0 opacity-90 transition group-hover:opacity-100"
        style={{ background: list.gradient }}
        aria-hidden
      />
      <span
        className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/5 blur-2xl"
        aria-hidden
      />
      <span className="relative flex items-start justify-between gap-2">
        <span className="text-[26px] leading-none">{list.emoji}</span>
        <span className="rounded-full border border-white/15 bg-black/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/70">
          {list.badge}
        </span>
      </span>
      <span className="relative mt-6 block">
        <span className="block font-display text-[15px] font-semibold leading-tight text-white">
          {list.title}
        </span>
        <span className="mt-1 line-clamp-2 block text-[10.5px] leading-relaxed text-white/65">
          {list.description}
        </span>
      </span>
    </button>
  );
}

function KindToggle({
  value,
  onChange,
}: {
  value: CatalogKind;
  onChange: (kind: CatalogKind) => void;
}) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-surface-2/40 p-0.5">
      {(["movie", "tv"] as CatalogKind[]).map((kind) => (
        <button
          key={kind}
          type="button"
          onClick={() => onChange(kind)}
          className={cn(
            "rounded-[10px] px-3 py-1.5 text-[11px] font-semibold transition",
            value === kind
              ? "bg-surface text-ink shadow-soft"
              : "text-faint hover:text-ink",
          )}
        >
          {catalogKindLabel(kind)}
        </button>
      ))}
    </div>
  );
}

function CatalogItemCard({
  item,
  added,
  canAdd,
  onAdd,
  onOpen,
}: {
  item: CatalogItem;
  added: boolean;
  canAdd: boolean;
  onAdd: () => void;
  onOpen: () => void;
}) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface p-2 shadow-soft transition hover:border-accent/30">
      <button
        type="button"
        onClick={onOpen}
        className="relative block text-left"
        title={`Открыть карточку «${item.title}»`}
      >
        <Poster
          movie={{
            title: item.title,
            type: item.type,
            year: item.year,
            posterUrl: item.posterUrl,
          }}
          variant="fill"
        />
        {item.rating !== null && (
          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-[#f5c451] backdrop-blur-sm">
            <Star className="h-2.5 w-2.5 fill-current" />
            {item.rating.toFixed(1)}
          </span>
        )}
      </button>
      <div className="mt-2 flex min-h-0 flex-1 flex-col">
        <button
          type="button"
          onClick={onOpen}
          className="line-clamp-2 text-left text-[11.5px] font-semibold leading-tight text-ink transition hover:text-accent"
          title={item.title}
        >
          {item.title}
        </button>
        <p className="mt-0.5 text-[9.5px] text-faint">
          {item.year > 0 ? `${item.year} · ` : ""}
          {catalogKindLabel(item.kind).toLowerCase()}
          {item.votes > 0 ? ` · ${votesLabel(item.votes)} оценок` : ""}
        </p>
        {item.genres.length > 0 && (
          <p className="mt-1 line-clamp-1 text-[9.5px] text-muted">
            {item.genres.join(" · ")}
          </p>
        )}
        <div className="mt-auto pt-2">
          {added ? (
            <span className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-positive/25 bg-positive/10 px-2 py-1.5 text-[10.5px] font-semibold text-positive">
              <Check className="h-3 w-3" />
              Уже на полке
            </span>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              disabled={!canAdd}
              onClick={onAdd}
            >
              <Plus className="h-3 w-3" />
              {canAdd ? "Добавить себе" : "Только просмотр"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyFiltered({ onReset }: { onReset: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-10 text-center">
      <p className="text-[11.5px] text-muted">
        По выбранным фильтрам здесь ничего нет.
      </p>
      <Button
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={onReset}
      >
        <X className="h-3.5 w-3.5" />
        Сбросить фильтры
      </Button>
    </div>
  );
}

export function CatalogView({
  canAdd,
  isOnShelf,
  onAdd,
}: {
  canAdd: boolean;
  isOnShelf: (item: CatalogItem) => boolean;
  onAdd: (item: CatalogItem) => void;
}) {
  const [listsOpen, setListsOpen] = useState(true);
  const [kind, setKind] = useState<CatalogKind>("movie");
  const [topSort, setTopSort] = useState<CatalogTopCriterion>("rating");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [meta, setMeta] = useState<CatalogResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<CatalogItem[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchPage, setSearchPage] = useState(1);
  const [searchMore, setSearchMore] = useState(false);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [quick, setQuick] = useState<QuickFilterState>(EMPTY_QUICK_FILTERS);
  const [preview, setPreview] = useState<CatalogItem | null>(null);
  // Подбор по фильтрам TMDb — отдельный режим: фильтры ищут по всей базе, а
  // не внутри уже загруженной подборки.
  const [filters, setFilters] = useState<TmdbFilterState>(EMPTY_TMDB_FILTERS);
  const [discover, setDiscover] = useState<CatalogItem[]>([]);
  const [discoverMeta, setDiscoverMeta] = useState<{
    page: number;
    totalResults: number;
    hasMore: boolean;
  } | null>(null);
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [discoverMore, setDiscoverMore] = useState(false);
  const [discoverError, setDiscoverError] = useState("");
  const filtersActive = hasTmdbFilters(filters);

  const genreOptions = useMemo(() => {
    const set = new Set<string>();
    for (const option of [...CATALOG_MOVIE_GENRES, ...CATALOG_TV_GENRES]) {
      set.add(option.label);
    }
    for (const item of [...items, ...(searchResults ?? [])]) {
      item.genres.forEach((genre) => set.add(genre));
    }
    return [...set].sort((a, b) => a.localeCompare(b, "ru"));
  }, [items, searchResults]);

  // Очистка результатов синхронно с вводом: эффект не должен вызывать
  // setState в своём теле, а пустой запрос просто не запускает поиск.
  const changeSearch = (value: string) => {
    setSearch(value);
    setSearchPage(1);
    setSearchHasMore(false);
    if (value.trim().length < 2) {
      setSearchResults(null);
      setSearchBusy(false);
      setSearchError("");
    }
  };

  // Догрузка следующей страницы поиска: TMDb отдаёт по 20 результатов.
  const loadMoreSearch = async () => {
    const query = search.trim();
    if (query.length < 2 || searchMore) return;
    setSearchMore(true);
    try {
      const response = await fetch(
        `/api/tmdb?q=${encodeURIComponent(query)}&page=${searchPage + 1}`,
      );
      const data = (await readSearchItems(response)) as CatalogItem[];
      setSearchResults((prev) => [...(prev ?? []), ...data]);
      setSearchPage((prev) => prev + 1);
      setSearchHasMore(data.length >= 12);
    } catch {
      setSearchHasMore(false);
    } finally {
      setSearchMore(false);
    }
  };

  // Подбор по фильтрам: запрос уходит на сервер (TMDb discover), поэтому
  // можно листать дальше и получать точные совпадения по стране и актёру.
  useEffect(() => {
    if (!filtersActive) return;
    const controller = new AbortController();
    void (async () => {
      setDiscoverBusy(true);
      setDiscoverError("");
      try {
        const data = await readDiscover(
          await fetch(tmdbDiscoverUrl(filters, 1), {
            signal: controller.signal,
          }),
        );
        if (controller.signal.aborted) return;
        setDiscover(data.items);
        setDiscoverMeta({
          page: data.page,
          totalResults: data.totalResults,
          hasMore: data.hasMore,
        });
      } catch (cause) {
        if (controller.signal.aborted) return;
        setDiscover([]);
        setDiscoverMeta(null);
        setDiscoverError(
          readableError(cause, "Не удалось подобрать тайтлы"),
        );
      } finally {
        if (!controller.signal.aborted) setDiscoverBusy(false);
      }
    })();
    return () => controller.abort();
  }, [filters, filtersActive]);

  const loadMoreDiscover = async () => {
    if (!discoverMeta?.hasMore || discoverMore) return;
    setDiscoverMore(true);
    try {
      const data = await readDiscover(
        await fetch(tmdbDiscoverUrl(filters, discoverMeta.page + 1)),
      );
      setDiscover((prev) => [...prev, ...data.items]);
      setDiscoverMeta({
        page: data.page,
        totalResults: data.totalResults,
        hasMore: data.hasMore,
      });
    } catch (cause) {
      setDiscoverError(
        readableError(cause, "Не удалось загрузить ещё"),
      );
    } finally {
      setDiscoverMore(false);
    }
  };

  const resetForLoad = () => {
    setLoading(true);
    setLoadingMore(false);
    setError("");
    setItems([]);
    setMeta(null);
    setPage(1);
  };

  useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();

    const params = new URLSearchParams({
      group: selection.group,
      id: selection.id,
    });
    if (
      selection.group === "genre" ||
      selection.group === "country" ||
      selection.group === "year"
    ) {
      params.set("kind", kind);
    }
    if (selection.group === "tops") {
      params.set("sort", topSort);
    }

    fetch(`/api/catalog?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(readCatalog)
      .then((data) => {
        setMeta(data);
        setItems(data.items);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(readableError(cause, "Не удалось загрузить каталог"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [selection, kind, reloadKey, topSort]);

  // Поиск по всему TMDb с задержкой: запрос уходит, когда человек перестал
  // печатать. Работает в любом разделе «Подборок».
  useEffect(() => {
    const query = search.trim();
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchBusy(true);
      setSearchError("");
      fetch(`/api/tmdb?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      })
        .then(readSearchItems)
        .then((found) => {
          if (controller.signal.aborted) return;
          setSearchResults(found);
          setSearchPage(1);
          setSearchHasMore(found.length >= 12);
        })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          setSearchResults([]);
          setSearchError(
            readableError(cause, "Не удалось выполнить поиск"),
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchBusy(false);
        });
    }, 420);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  const filteredItems = useMemo(
    () =>
      items.filter((item) =>
        matchesQuickFilters(
          {
            type: item.kind,
            genres: item.genres,
            year: item.year,
            rating: item.rating,
          },
          quick,
        ),
      ),
    [items, quick],
  );

  const filteredSearchResults = useMemo(
    () =>
      (searchResults ?? []).filter((item) =>
        matchesQuickFilters(
          {
            type: item.kind,
            genres: item.genres,
            year: item.year,
            rating: item.rating,
          },
          quick,
        ),
      ),
    [searchResults, quick],
  );

  const scrollPageTop = () => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  const openList = (next: Selection) => {
    scrollPageTop();
    changeSearch("");
    setSearchResults(null);
    resetForLoad();
    setSelection(next);
  };

  const changeKind = (next: CatalogKind) => {
    if (next === kind) return;
    if (selection) resetForLoad();
    setKind(next);
  };

  const retry = () => {
    resetForLoad();
    setReloadKey((value) => value + 1);
  };

  const loadMore = async () => {
    if (!selection || !meta?.hasMore || loadingMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    setError("");
    const params = new URLSearchParams({
      group: selection.group,
      id: selection.id,
      page: String(nextPage),
    });
    if (
      selection.group === "genre" ||
      selection.group === "country" ||
      selection.group === "year"
    ) {
      params.set("kind", kind);
    }
    if (selection.group === "tops") {
      params.set("sort", topSort);
    }
    try {
      const response = await fetch(`/api/catalog?${params.toString()}`);
      const data = await readCatalog(response);
      setItems((prev) => [...prev, ...data.items]);
      setMeta(data);
      setPage(nextPage);
    } catch (cause) {
      setError(readableError(cause, "Не удалось загрузить каталог"));
    } finally {
      setLoadingMore(false);
    }
  };

  const renderGrid = (list: CatalogItem[]) => (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {list.map((item) => (
        <CatalogItemCard
          key={`${item.kind}:${item.tmdbId}`}
          item={item}
          added={isOnShelf(item)}
          canAdd={canAdd}
          onAdd={() => onAdd(item)}
          onOpen={() => setPreview(item)}
        />
      ))}
    </div>
  );

  const renderSearch = () => {
    const query = search.trim();
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-ink">
              Поиск по TMDb
            </h2>
            <p className="mt-0.5 text-[10.5px] text-muted">
              {searchBusy
                ? "Ищем…"
                : searchError
                  ? searchError
                  : `${filteredSearchResults.length} ${
                      filteredSearchResults.length === 1
                        ? "результат"
                        : "результатов"
                    } по запросу «${query}»`}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              changeSearch("");
              setSearchResults(null);
            }}
          >
            <X className="h-3.5 w-3.5" />
            Очистить поиск
          </Button>
        </div>

        {searchBusy ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/30 py-12 text-faint">
            <Loader2 className="h-5 w-5 animate-spin" />
            <p className="text-[11px]">Ищем в TMDb…</p>
          </div>
        ) : filteredSearchResults.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-10 text-center">
            <p className="text-[11.5px] text-muted">
              {searchError
                ? `${searchError}. Проверьте интернет и попробуйте ещё раз.`
                : `По запросу «${query}» в TMDb ничего не нашлось. Проверьте название или попробуйте задать фильтры.`}
            </p>
          </div>
        ) : (
          <>
            {renderGrid(filteredSearchResults)}
            {searchHasMore && (
              <div className="flex justify-center pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void loadMoreSearch()}
                  disabled={searchMore}
                >
                  {searchMore ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {searchMore ? "Загружаем…" : "Показать ещё"}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const renderSelection = () => {
    if (!selection) return null;
    const title = meta?.title ?? "Подборка";
    const description = meta?.description ?? "";
    const total = meta?.totalResults ?? 0;

    return (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-soft sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => {
                scrollPageTop();
                setSelection(null);
                setItems([]);
                setMeta(null);
                setError("");
              }}
              className="mb-2 inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-faint transition hover:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Назад к подборкам
            </button>
            <h2 className="font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink">
              {title}
            </h2>
            <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted">
              {description}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Badge tone="neutral">рейтинг TMDb</Badge>
            {total > 0 && (
              <Badge tone="accent">
                {total} {plural(total, "тайтл", "тайтла", "тайтлов")}
              </Badge>
            )}
            {(selection.group === "genre" ||
              selection.group === "country" ||
              selection.group === "year") && (
              <KindToggle value={kind} onChange={changeKind} />
            )}
            {selection.group === "tops" && (
              <label className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 py-1 text-[10.5px] text-muted">
                <span className="font-semibold uppercase tracking-wider text-faint">
                  Критерий
                </span>
                <select
                  value={meta?.criterion ?? topSort}
                  onChange={(event) => {
                    const next = event.target.value as CatalogTopCriterion;
                    if (next === topSort) return;
                    resetForLoad();
                    setTopSort(next);
                  }}
                  className="bg-transparent text-[10.5px] font-semibold text-ink outline-none"
                >
                  {CATALOG_TOP_CRITERIA.map((criterion) => (
                    <option
                      key={criterion.id}
                      value={criterion.id}
                      className="bg-surface text-ink"
                    >
                      {criterion.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/30 py-16 text-faint">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-[11px]">Загружаем подборку из TMDb…</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-negative/30 bg-negative/5 px-4 py-10 text-center">
            <p className="text-[12px] font-medium text-ink">
              Не удалось загрузить подборку
            </p>
            <p className="max-w-md text-[10.5px] leading-relaxed text-muted">
              {error}. Проверьте интернет и попробуйте ещё раз — каталог
              запрашивает данные у TMDb на сервере.
            </p>
            <Button variant="outline" size="sm" onClick={retry}>
              <RefreshCw className="h-3.5 w-3.5" />
              Повторить
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-10 text-center">
            <p className="text-[11.5px] text-muted">
              В этой подборке пока нет тайтлов с рейтингом.
            </p>
          </div>
        ) : (
          <>
            {/* Фильтры — только внутри открытого списка: вне его они бы
                применялись к тому, что человек ещё не выбрал. */}
            <QuickFilters
              filters={quick}
              onChange={setQuick}
              typeOptions={[
                { value: "movie", label: "Фильмы" },
                { value: "tv", label: "Сериалы" },
              ]}
              genreOptions={genreOptions}
              ratingLabel="Рейтинг TMDb"
              hint="Фильтры сужают открытую подборку и не меняют порядок каталога."
            />
            {filteredItems.length === 0 ? (
              <EmptyFiltered onReset={() => setQuick(EMPTY_QUICK_FILTERS)} />
            ) : (
              <>
                {renderGrid(filteredItems)}
                {meta?.hasMore && (
                  <div className="flex justify-center pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void loadMore()}
                      disabled={loadingMore}
                    >
                      {loadingMore ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      {loadingMore ? "Загружаем…" : "Показать ещё"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    );
  };

  const renderDiscover = () => {
    const total = discoverMeta?.totalResults ?? discover.length;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/20 bg-accent-soft/40 px-4 py-3">
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-semibold text-ink">
              Подбор по фильтрам
            </h2>
            <p className="mt-0.5 text-[10.5px] text-muted">
              {discoverBusy
                ? "Ищем в TMDb…"
                : discoverError
                  ? discoverError
                  : `${total} ${plural(total, "тайтл", "тайтла", "тайтлов")} · фильтров: ${countTmdbFilters(filters)}`}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFilters(EMPTY_TMDB_FILTERS)}
          >
            <X className="h-3.5 w-3.5" />
            Сбросить фильтры
          </Button>
        </div>

        {discoverBusy ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/30 py-16 text-faint">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-[11px]">Подбираем тайтлы в TMDb…</p>
          </div>
        ) : discoverError ? (
          <div className="rounded-2xl border border-negative/30 bg-negative/5 px-4 py-10 text-center text-[11.5px] text-muted">
            {discoverError}. Проверьте интернет и попробуйте ещё раз.
          </div>
        ) : discover.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-10 text-center">
            <p className="text-[11.5px] text-muted">
              По этим условиям ничего не нашлось. Попробуйте убрать страну
              или год.
            </p>
          </div>
        ) : (
          <>
            {renderGrid(discover)}
            {discoverMeta?.hasMore && (
              <div className="flex justify-center pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void loadMoreDiscover()}
                  disabled={discoverMore}
                >
                  {discoverMore ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {discoverMore ? "Загружаем…" : "Показать ещё"}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const renderLists = () => {
    // Готовые подборки больше не вкладки: это один блок, который можно
    // свернуть. Всё остальное — жанры, страны, годы, актёры — в фильтрах.
    const groups = [
      { id: "tops", title: "Топы", lists: CATALOG_TOPS },
      { id: "new", title: "Новинки", lists: CATALOG_NEW },
      {
        id: "collections",
        title: "Тематические подборки",
        lists: CATALOG_COLLECTIONS,
      },
    ];

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setListsOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-left shadow-soft transition hover:border-accent/30"
        >
          <span className="min-w-0">
            <span className="block font-display text-[13.5px] font-semibold text-ink">
              Готовые подборки
            </span>
            <span className="mt-0.5 block text-[10.5px] text-muted">
              Топы по рейтингу, новинки и тематические коллекции TMDb
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[10.5px] font-semibold text-faint">
            {listsOpen ? "Свернуть" : `Открыть · ${CATALOG_TOPS.length + CATALOG_NEW.length + CATALOG_COLLECTIONS.length}`}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition",
                listsOpen && "rotate-180",
              )}
            />
          </span>
        </button>

        {listsOpen &&
          groups.map((group) => (
            <div key={group.id} className="space-y-2">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-faint">
                {group.title}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {group.lists.map((list) => (
                  <CatalogListItemCard
                    key={`${list.group}:${list.key}`}
                    list={list}
                    onOpen={() => openList(listToSelection(list))}
                  />
                ))}
              </div>
            </div>
          ))}
      </div>
    );
  };

  const searchActive = search.trim().length > 0;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-accent/20 bg-accent-soft/40 px-4 py-3">
        <p className="flex items-center gap-2 font-display text-[12px] font-medium text-ink">
          <Compass className="h-4 w-4 text-accent" />
          Каталог TMDb — что посмотреть дальше
        </p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
          Топы, новинки, жанры, страны, годы и тематические подборки. У каждого
          тайтла виден рейтинг TMDb и число оценок. Нажмите на постер, чтобы
          открыть карточку, или добавьте тайтл в свой лист одним нажатием.
        </p>
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
            placeholder="Найти фильм или сериал в TMDb — работает в любом разделе"
            className="field bg-surface py-1.5 pl-8 pr-8 text-[12px]"
          />
          {search.trim() && (
            <button
              type="button"
              onClick={() => {
                changeSearch("");
                setSearchResults(null);
              }}
              aria-label="Очистить поиск"
              className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-faint transition hover:bg-surface-2 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Фильтры-условия — только в режиме подбора: внутри списка они бы
          спорили с порядком каталога, а в поиске по названию бесполезны. */}
      {!searchActive && !selection && (
        <TmdbFilters value={filters} onChange={setFilters} />
      )}

      {searchActive
        ? renderSearch()
        : selection
          ? renderSelection()
          : filtersActive
            ? renderDiscover()
            : renderLists()}

      <TitlePreviewModal
        seed={
          preview
            ? {
                tmdbId: preview.tmdbId,
                kind: preview.kind,
                title: preview.title,
                originalTitle: preview.originalTitle,
                year: preview.year,
                type: preview.type,
                genres: preview.genres,
                country: preview.country,
                posterUrl: preview.posterUrl,
                overview: preview.overview,
                rating: preview.rating,
                votes: preview.votes,
              }
            : null
        }
        canAdd={canAdd}
        added={preview ? isOnShelf(preview) : false}
        onAdd={() => {
          if (preview) onAdd(preview);
        }}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
