"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  FileSpreadsheet,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Upload,
  Wand2,
} from "lucide-react";
import { DEFAULT_TYPES, STATUS_LABELS } from "@/lib/constants";
import type {
  CastMember,
  ListDef,
  MovieDraft,
  TypeDef,
  WatchStatus,
} from "@/lib/types";
import type { TmdbSearchItem } from "@/lib/tmdb";
import { cn, normalizeTitle, plural } from "@/lib/utils";
import { Badge, Button, Modal } from "./ui";

type Step = "file" | "sheet" | "mapping" | "review" | "done";

type RowFilter = "all" | "matched" | "unmatched" | "duplicates";

// Сколько строк показывать за раз. Остальные подгружаются кнопкой «Показать ещё».
const PAGE_SIZE = 100;

type TargetField =
  | "title"
  | "originalTitle"
  | "year"
  | "type"
  | "status"
  | "genres"
  | "country"
  | "durationMin"
  | "seasonsTotal"
  | "episodesTotal"
  | "episodeDurationMin"
  | "rating"
  | "comment"
  | "collection"
  | "startDate"
  | "endDate";

const TARGETS: {
  key: TargetField;
  label: string;
  hint: string;
  required?: boolean;
}[] = [
  { key: "title", label: "Название", hint: "обязательно", required: true },
  { key: "originalTitle", label: "Оригинальное название", hint: "для поиска" },
  { key: "year", label: "Год", hint: "число" },
  { key: "type", label: "Тип", hint: "фильм / сериал / аниме…" },
  { key: "status", label: "Статус", hint: "просмотрено / смотрю…" },
  { key: "genres", label: "Жанры", hint: "через запятую" },
  { key: "country", label: "Страна", hint: "текст" },
  { key: "durationMin", label: "Длительность, мин", hint: "фильм" },
  { key: "seasonsTotal", label: "Сезонов", hint: "сериал" },
  { key: "episodesTotal", label: "Серий", hint: "сериал" },
  {
    key: "episodeDurationMin",
    label: "Минут на серию",
    hint: "сериал",
  },
  { key: "rating", label: "Оценка", hint: "0–10" },
  { key: "comment", label: "Комментарий", hint: "впечатления" },
  { key: "collection", label: "Коллекция", hint: "франшиза" },
  { key: "startDate", label: "Дата начала", hint: "дд.мм.гггг" },
  { key: "endDate", label: "Дата окончания", hint: "дд.мм.гггг" },
];

const HEADER_SYNONYMS: Record<TargetField, string[]> = {
  title: ["название", "тайтл", "наименование", "фильм", "title", "name"],
  originalTitle: ["оригинальное", "оригинал", "original"],
  year: ["год", "year"],
  type: ["тип", "вид", "категория", "type", "kind"],
  status: ["статус", "просмотр", "status"],
  genres: ["жанр", "genre"],
  country: ["страна", "country"],
  durationMin: ["длительность", "хронометраж", "duration", "runtime", "минут"],
  seasonsTotal: ["сезон", "season"],
  episodesTotal: ["серии", "серий", "эпизод", "episode"],
  episodeDurationMin: ["минут на серию", "серия мин", "episode runtime"],
  rating: ["оценка", "рейтинг", "rating", "балл"],
  comment: ["комментарий", "заметк", "мнение", "отзыв", "comment"],
  collection: ["коллекция", "франшиз", "collection", "цикл"],
  startDate: ["начал", "дата начала", "start"],
  endDate: ["закончил", "окончания", "финиш", "end"],
};

const TYPE_SYNONYMS: Record<string, string> = {
  фильм: "movie",
  кино: "movie",
  movie: "movie",
  сериал: "series",
  series: "series",
  мультфильм: "cartoon",
  мультик: "cartoon",
  cartoon: "cartoon",
  мультсериал: "animatedSeries",
  animatedseries: "animatedSeries",
  аниме: "anime",
  anime: "anime",
  дорама: "dorama",
  dorama: "dorama",
  другое: "other",
  other: "other",
};

const STATUS_SYNONYMS: Record<string, WatchStatus> = {
  просмотрено: "watched",
  "просмотрено, будет продолжение": "watched_continue",
  "просмотрено будет продолжение": "watched_continue",
  смотрю: "watching",
  смотрюсь: "watching",
  хочу: "want",
  "хочу посмотреть": "want",
  впланах: "want",
  отложено: "postponed",
  брошено: "dropped",
  пересмотреть: "rewatch",
  пересматриваю: "rewatch",
};

interface ImportRow {
  id: string;
  sourceRow: number;
  draft: MovieDraft;
  mapped: Partial<Record<TargetField, boolean>>;
  tmdb: TmdbSearchItem | null;
  suggestions: TmdbSearchItem[];
  query: string;
  state: "pending" | "searching" | "matched" | "unmatched" | "skipped";
  duplicate: boolean;
  include: boolean;
  note: string;
  busy: boolean;
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function splitList(value: string) {
  return value
    .split(/[;,/|]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function toNumber(value: string): number | null {
  const cleaned = value.replace(/\s+/g, "").replace(",", ".");
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const number = Number(match[0]);
  return Number.isFinite(number) ? number : null;
}

function toInt(value: string): number | null {
  const number = toNumber(value);
  return number === null ? null : Math.max(0, Math.round(number));
}

function normalizeDate(value: string) {
  const text = value.trim();
  if (!text) return "";
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }
  const ru = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (ru) {
    const year = ru[3].length === 2 ? `20${ru[3]}` : ru[3];
    return `${year}-${ru[2].padStart(2, "0")}-${ru[1].padStart(2, "0")}`;
  }
  return "";
}

function emptyDraft(): MovieDraft {
  return {
    title: "",
    originalTitle: "",
    type: "movie",
    status: "want",
    year: 0,
    genres: [],
    country: "",
    companies: [],
    description: "",
    posterUrl: "",
    directors: [],
    actors: [],
    cast: [],
    ageRating: "",
    recommended: false,
    durationMin: null,
    seasonsTotal: null,
    seasonCurrent: 1,
    episodesTotal: null,
    episodeDurationMin: null,
    episodeCurrent: 0,
    rating: null,
    comment: "",
    startDate: "",
    endDate: "",
    collection: "",
    listIds: [],
  };
}

function scoreMatch(item: TmdbSearchItem, title: string, year: number) {
  const wanted = normalize(title);
  const found = normalize(item.title);
  let score = 0;
  if (found === wanted) score += 12;
  else if (found.startsWith(wanted)) score += 7;
  else if (wanted && found.includes(wanted)) score += 4;
  else if (wanted && wanted.includes(found)) score += 3;
  if (year > 0 && item.year > 0) {
    const diff = Math.abs(item.year - year);
    if (diff === 0) score += 5;
    else if (diff === 1) score += 3;
    else if (diff > 5) score -= 2;
  }
  return score;
}

function mergeDetails(
  draft: MovieDraft,
  mapped: Partial<Record<TargetField, boolean>>,
  details: {
    title: string;
    originalTitle: string;
    type: string;
    year: number;
    genres: string[];
    country: string;
    companies?: { id: number; name: string }[];
    overview: string;
    posterUrl: string;
    directors?: string[];
    actors?: string[];
    cast?: CastMember[];
    ageRating?: string;
    durationMin: number | null;
    seasonsTotal: number | null;
    episodesTotal: number | null;
    episodeDurationMin: number | null;
  },
  typeIds: Set<string>,
  kind: "movie" | "tv",
): MovieDraft {
  const type = typeIds.has(details.type)
    ? details.type
    : kind === "tv"
      ? "series"
      : "movie";
  return {
    ...draft,
    title: draft.title || details.title,
    originalTitle: draft.originalTitle || details.originalTitle,
    type: mapped.type ? draft.type : type,
    year: draft.year || details.year,
    genres: mapped.genres ? draft.genres : [...details.genres],
    country: mapped.country ? draft.country : details.country,
    companies: details.companies?.length
      ? details.companies.map((company) => company.name)
      : draft.companies,
    description: details.overview || draft.description,
    posterUrl: details.posterUrl || draft.posterUrl,
    directors: details.directors?.length ? details.directors : draft.directors,
    actors: details.actors?.length ? details.actors : draft.actors,
    cast: details.cast?.length ? details.cast : draft.cast,
    ageRating: details.ageRating || draft.ageRating,
    durationMin: mapped.durationMin
      ? draft.durationMin
      : details.durationMin ?? draft.durationMin,
    seasonsTotal: mapped.seasonsTotal
      ? draft.seasonsTotal
      : details.seasonsTotal ?? draft.seasonsTotal,
    episodesTotal: mapped.episodesTotal
      ? draft.episodesTotal
      : details.episodesTotal ?? draft.episodesTotal,
    episodeDurationMin: mapped.episodeDurationMin
      ? draft.episodeDurationMin
      : details.episodeDurationMin ?? draft.episodeDurationMin,
  };
}

export function ExcelImportModal({
  open,
  onClose,
  customTypes,
  existingTitles,
  existingMovieKeys = [],
  lists,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  customTypes: TypeDef[];
  existingTitles: string[];
  existingMovieKeys?: string[];
  lists: ListDef[];
  onImport: (drafts: MovieDraft[], listId: string | null) => number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("file");
  const [fileName, setFileName] = useState("");
  const [tables, setTables] = useState<Record<string, string[][]>>({});
  const [sheetName, setSheetName] = useState("");
  const [hasHeader, setHasHeader] = useState(true);
  const [mapping, setMapping] = useState<Partial<Record<TargetField, number>>>(
    {},
  );
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [targetListId, setTargetListId] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [matching, setMatching] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [importedCount, setImportedCount] = useState(0);
  const [rowFilter, setRowFilter] = useState<RowFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // На больших файлах (1000+ строк) храним строки ещё и в ref, чтобы
  // обновлять их пачками: иначе каждая проверенная строка вызывает
  // перерисовку всего списка и окно начинает подтормаживать.
  const rowsRef = useRef<ImportRow[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopRef = useRef(false);
  const runIdRef = useRef(0);

  const flushRows = () => {
    if (flushTimerRef.current !== null) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    setRows(rowsRef.current);
  };

  const scheduleFlush = () => {
    if (flushTimerRef.current !== null) return;
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      setRows(rowsRef.current);
    }, 140);
  };

  const updateRow = (
    id: string,
    patch: Partial<ImportRow>,
    immediate = false,
  ) => {
    const index = rowsRef.current.findIndex((row) => row.id === id);
    if (index < 0) return;
    const next = rowsRef.current.slice();
    next[index] = { ...next[index], ...patch };
    rowsRef.current = next;
    if (immediate) flushRows();
    else scheduleFlush();
  };

  const replaceRows = (next: ImportRow[]) => {
    rowsRef.current = next;
    flushRows();
  };

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) clearTimeout(flushTimerRef.current);
      stopRef.current = true;
    };
  }, []);

  const typeOptions = useMemo(
    () => [...DEFAULT_TYPES, ...customTypes],
    [customTypes],
  );
  const typeIds = useMemo(
    () => new Set(typeOptions.map((type) => type.id)),
    [typeOptions],
  );

  const matrix = useMemo(
    () => tables[sheetName] ?? [],
    [tables, sheetName],
  );
  const headerRow = useMemo(
    () => (hasHeader ? (matrix[0] ?? []) : []),
    [hasHeader, matrix],
  );
  const columnCount = useMemo(
    () => matrix.reduce((max, row) => Math.max(max, row.length), 0),
    [matrix],
  );
  const dataRows = useMemo(
    () => (hasHeader ? matrix.slice(1) : matrix),
    [matrix, hasHeader],
  );

  const columnLabels = useMemo(() => {
    return Array.from({ length: columnCount }, (_, index) => {
      const letter = String.fromCharCode(65 + (index % 26));
      const header = (headerRow[index] ?? "").trim();
      return header ? `${header} · ${letter}` : `Столбец ${letter}`;
    });
  }, [columnCount, headerRow]);

  const resetAll = () => {
    stopRef.current = true;
    setStep("file");
    setFileName("");
    setTables({});
    setSheetName("");
    setHasHeader(true);
    setMapping({});
    setRows([]);
    rowsRef.current = [];
    setTargetListId("");
    setError("");
    setReading(false);
    setMatching(false);
    setPaused(false);
    setProgress({ done: 0, total: 0 });
    setImportedCount(0);
    setRowFilter("all");
    setVisibleCount(PAGE_SIZE);
  };

  const close = () => {
    stopRef.current = true;
    resetAll();
    onClose();
  };

  const detectMapping = (header: string[]) => {
    const next: Partial<Record<TargetField, number>> = {};
    const used = new Set<number>();
    for (const target of TARGETS) {
      const index = header.findIndex((cell, columnIndex) => {
        if (used.has(columnIndex)) return false;
        const normalized = normalize(cell);
        if (!normalized) return false;
        return HEADER_SYNONYMS[target.key].some((word) =>
          normalized.includes(normalize(word)),
        );
      });
      if (index >= 0) {
        next[target.key] = index;
        used.add(index);
      }
    }
    return next;
  };

  const detectHeader = (header: string[]) =>
    TARGETS.some((target) =>
      header.some((cell) =>
        HEADER_SYNONYMS[target.key].some((word) =>
          normalize(cell).includes(normalize(word)),
        ),
      ),
    );

  const autoMap = (header: string[]) => setMapping(detectMapping(header));

  const chooseSheet = (name: string) => {
    setSheetName(name);
    const header = (tables[name]?.[0] ?? []).map(String);
    const looksLikeHeader = detectHeader(header);
    setHasHeader(looksLikeHeader);
    setMapping(looksLikeHeader ? detectMapping(header) : {});
    setError("");
    setStep("mapping");
  };

  const readFile = async (file: File) => {
    setReading(true);
    setError("");
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), {
        type: "array",
        cellDates: true,
      });
      const parsed: Record<string, string[][]> = {};
      for (const name of workbook.SheetNames) {
        const sheet = workbook.Sheets[name];
        if (!sheet) continue;
        const data = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          raw: false,
          defval: "",
          blankrows: false,
        }) as unknown as unknown[][];
        parsed[name] = data.map((row) =>
          (row ?? []).map((cell) => String(cell ?? "").trim()),
        );
      }
      setTables(parsed);
      setFileName(file.name);
      setSheetName(workbook.SheetNames[0] ?? "");
      setMapping({});
      setRows([]);
      rowsRef.current = [];
      setRowFilter("all");
      setVisibleCount(PAGE_SIZE);
      setStep("sheet");
    } catch {
      setError(
        "Не получилось прочитать файл. Подойдёт .xlsx, .xls или .csv — проверьте, что это не защищённый паролем файл.",
      );
    } finally {
      setReading(false);
    }
  };

  const toggleHeader = (value: boolean) => {
    setHasHeader(value);
    if (value) autoMap(matrix[0] ?? []);
    else setMapping({});
  };

  const buildDraft = (row: string[]): { draft: MovieDraft; mapped: Partial<Record<TargetField, boolean>> } => {
    const draft = emptyDraft();
    const mapped: Partial<Record<TargetField, boolean>> = {};
    const get = (field: TargetField) => {
      const index = mapping[field];
      if (index === undefined || index < 0) return "";
      return (row[index] ?? "").trim();
    };

    for (const target of TARGETS) {
      const index = mapping[target.key];
      if (
        index !== undefined &&
        index >= 0 &&
        (row[index] ?? "").trim() !== ""
      ) {
        mapped[target.key] = true;
      }
    }

    draft.title = get("title");
    draft.originalTitle = get("originalTitle");
    draft.year = toInt(get("year")) ?? 0;

    const typeText = normalize(get("type"));
    if (typeText) {
      const byLabel = typeOptions.find(
        (type) => normalize(type.label) === typeText,
      );
      draft.type =
        byLabel?.id ?? TYPE_SYNONYMS[typeText] ?? draft.type;
    }

    const statusText = normalize(get("status"));
    if (statusText) {
      const byLabel = (
        Object.entries(STATUS_LABELS) as [WatchStatus, string][]
      ).find(([, label]) => normalize(label) === statusText);
      draft.status =
        byLabel?.[0] ?? STATUS_SYNONYMS[statusText] ?? draft.status;
    }

    draft.genres = splitList(get("genres"));
    draft.country = get("country");
    draft.durationMin = toInt(get("durationMin"));
    draft.seasonsTotal = toInt(get("seasonsTotal"));
    draft.episodesTotal = toInt(get("episodesTotal"));
    draft.episodeDurationMin = toInt(get("episodeDurationMin"));
    const rating = toNumber(get("rating"));
    draft.rating =
      rating !== null && rating >= 0 && rating <= 10
        ? Math.round(rating * 10) / 10
        : null;
    draft.comment = get("comment");
    draft.collection = get("collection");
    draft.startDate = normalizeDate(get("startDate"));
    draft.endDate = normalizeDate(get("endDate"));
    return { draft, mapped };
  };

  const buildRows = () => {
    const existing = new Set(existingTitles.map((title) => normalize(title)));
    const existingKeys = new Set(existingMovieKeys);
    const result: ImportRow[] = [];
    dataRows.forEach((row, index) => {
      const { draft, mapped } = buildDraft(row);
      if (!draft.title) return;
      // Если в файле есть год, сравниваем название вместе с годом: ремейк с
      // тем же названием — это другой тайтл. Без года остаётся проверка по
      // названию, чтобы не пропустить настоящий дубль.
      const duplicate =
        draft.year > 0 && existingMovieKeys.length > 0
          ? existingKeys.has(`${normalizeTitle(draft.title)}:${draft.year}`)
          : existing.has(normalize(draft.title));
      result.push({
        id: `row-${index}`,
        sourceRow: index + (hasHeader ? 2 : 1),
        draft,
        mapped,
        tmdb: null,
        suggestions: [],
        query: draft.title,
        state: "pending",
        duplicate,
        include: !duplicate,
        note: duplicate ? "Такое название уже есть на полке" : "",
        busy: false,
      });
    });
    return result;
  };

  const searchTmdb = async (query: string) => {
    const response = await fetch(`/api/tmdb?q=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error("search");
    const data = (await response.json()) as { items?: TmdbSearchItem[] };
    return data.items ?? [];
  };

  const loadDetails = async (item: TmdbSearchItem) => {
    const response = await fetch(
      `/api/tmdb?kind=${item.kind}&id=${item.tmdbId}`,
    );
    if (!response.ok) throw new Error("details");
    const data = (await response.json()) as {
      item?: {
        title: string;
        originalTitle: string;
        type: string;
        year: number;
        genres: string[];
        country: string;
        companies?: { id: number; name: string }[];
        overview: string;
        posterUrl: string;
        directors?: string[];
        actors?: string[];
        cast?: CastMember[];
        ageRating?: string;
        durationMin: number | null;
        seasonsTotal: number | null;
        episodesTotal: number | null;
        episodeDurationMin: number | null;
      };
    };
    if (!data.item) throw new Error("empty");
    return data.item;
  };

  const runMatching = async (targets: ImportRow[]) => {
    if (targets.length === 0) return;
    runIdRef.current += 1;
    const runId = runIdRef.current;
    stopRef.current = false;
    setMatching(true);
    setPaused(false);
    setProgress({ done: 0, total: targets.length });

    let cursor = 0;
    let done = 0;
    const worker = async () => {
      while (cursor < targets.length && !stopRef.current) {
        const index = cursor++;
        const row = targets[index];
        if (!row) continue;
        try {
          const items = await searchTmdb(row.draft.title);
          if (stopRef.current || runIdRef.current !== runId) return;
          const best = [...items]
            .map((item) => ({
              item,
              score: scoreMatch(item, row.draft.title, row.draft.year),
            }))
            .sort((a, b) => b.score - a.score)[0];
          if (best && best.score >= 6) {
            try {
              const details = await loadDetails(best.item);
              if (stopRef.current || runIdRef.current !== runId) return;
              updateRow(row.id, {
                tmdb: best.item,
                suggestions: items.slice(0, 4),
                draft: mergeDetails(
                  row.draft,
                  row.mapped,
                  details,
                  typeIds,
                  best.item.kind,
                ),
                state: "matched",
                busy: false,
                note: "Найдено в TMDb",
              });
            } catch {
              if (stopRef.current || runIdRef.current !== runId) return;
              updateRow(row.id, {
                suggestions: items.slice(0, 4),
                state: "unmatched",
                busy: false,
                note: "Карточка TMDb не загрузилась — можно добавить без неё",
              });
            }
          } else {
            updateRow(row.id, {
              suggestions: items.slice(0, 4),
              state: "unmatched",
              busy: false,
              note:
                items.length > 0
                  ? "Похожие есть — выберите вручную"
                  : "В TMDb не нашлось",
            });
          }
        } catch {
          if (stopRef.current || runIdRef.current !== runId) return;
          updateRow(row.id, {
            state: "unmatched",
            busy: false,
            note: "TMDb недоступен — можно добавить как есть",
          });
        } finally {
          done += 1;
          if (runIdRef.current === runId) {
            setProgress({ done, total: targets.length });
          }
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(3, targets.length) }, () => worker()),
    );
    if (runIdRef.current !== runId) return;
    setMatching(false);
    if (stopRef.current) {
      setPaused(true);
      rowsRef.current = rowsRef.current.map((row) =>
        row.state === "searching"
          ? { ...row, state: "pending", busy: false }
          : row,
      );
      flushRows();
    }
  };

  const startReview = () => {
    if (mapping.title === undefined || mapping.title < 0) {
      setError("Укажите, в каком столбце лежит название тайтла.");
      return;
    }
    const built = buildRows();
    if (built.length === 0) {
      setError(
        "В выбранных строках нет названий. Проверьте сопоставление столбцов.",
      );
      return;
    }
    setError("");
    replaceRows(built);
    setRowFilter("all");
    setVisibleCount(PAGE_SIZE);
    setStep("review");
    void runMatching(built);
  };

  const stopMatching = () => {
    stopRef.current = true;
    runIdRef.current += 1;
    setMatching(false);
    setPaused(true);
    rowsRef.current = rowsRef.current.map((row) =>
      row.state === "searching" ? { ...row, state: "pending", busy: false } : row,
    );
    flushRows();
  };

  const resumeMatching = () => {
    const targets = rowsRef.current.filter((row) => row.state === "pending");
    if (targets.length === 0) {
      setPaused(false);
      return;
    }
    void runMatching(targets);
  };

  const applySuggestion = async (rowId: string, item: TmdbSearchItem) => {
    updateRow(rowId, { busy: true }, true);
    const row = rowsRef.current.find((entry) => entry.id === rowId);
    if (!row) return;
    try {
      const details = await loadDetails(item);
      updateRow(
        rowId,
        {
          tmdb: item,
          draft: mergeDetails(
            row.draft,
            row.mapped,
            details,
            typeIds,
            item.kind,
          ),
          state: "matched",
          busy: false,
          note: "Выбрано вручную",
        },
        true,
      );
    } catch {
      updateRow(
        rowId,
        {
          busy: false,
          note: "Не удалось загрузить карточку TMDb",
        },
        true,
      );
    }
  };

  const searchRow = async (rowId: string) => {
    const row = rowsRef.current.find((item) => item.id === rowId);
    if (!row || !row.query.trim()) return;
    updateRow(rowId, { busy: true, note: "Ищу…" }, true);
    try {
      const items = await searchTmdb(row.query.trim());
      updateRow(
        rowId,
        {
          suggestions: items.slice(0, 5),
          busy: false,
          state: row.state === "matched" ? "matched" : "unmatched",
          note:
            items.length > 0
              ? "Выберите вариант"
              : "Ничего не нашлось — можно добавить как есть",
        },
        true,
      );
    } catch {
      updateRow(rowId, { busy: false, note: "TMDb недоступен" }, true);
    }
  };

  const included = rows.filter((row) => row.include);
  const matchedCount = included.filter((row) => row.state === "matched").length;
  const unmatchedCount = included.filter(
    (row) => row.state !== "matched",
  ).length;
  const duplicateCount = rows.filter((row) => row.duplicate).length;
  const matchedTotal = rows.filter((row) => row.state === "matched").length;
  const unmatchedTotal = rows.length - matchedTotal;
  const pendingCount = rows.filter(
    (row) => row.state === "pending" || row.state === "searching",
  ).length;

  const setIncludeFor = (ids: Set<string>, value: boolean) => {
    rowsRef.current = rowsRef.current.map((row) =>
      ids.has(row.id) ? { ...row, include: value } : row,
    );
    flushRows();
  };

  const filteredRows = useMemo(() => {
    switch (rowFilter) {
      case "matched":
        return rows.filter((row) => row.state === "matched");
      case "unmatched":
        return rows.filter((row) => row.state !== "matched");
      case "duplicates":
        return rows.filter((row) => row.duplicate);
      default:
        return rows;
    }
  }, [rows, rowFilter]);

  const visibleRows = filteredRows.slice(0, visibleCount);
  const hiddenCount = filteredRows.length - visibleRows.length;

  const finishImport = () => {
    const drafts = included.map((row) => row.draft);
    const count = onImport(drafts, targetListId || null);
    setImportedCount(count);
    setStep("done");
  };

  const canGoMapping =
    matrix.length > 0 && mapping.title !== undefined && mapping.title >= 0;

  const sheetNames = Object.keys(tables);

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title={
        <span className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-accent" />
          Импорт из Excel
        </span>
      }
      description="Перенесём полку из таблицы: вы сами выберете столбцы, а TMDb дополнит карточки. Всё, что не найдётся, останется в списке — добавите вручную."
    >
      <div className="px-5 py-4 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
          {(
            [
              ["file", "1. Файл"],
              ["sheet", "2. Лист"],
              ["mapping", "3. Столбцы"],
              ["review", "4. Проверка"],
              ["done", "5. Готово"],
            ] as [Step, string][]
          ).map(([key, label]) => {
            const order = ["file", "sheet", "mapping", "review", "done"];
            const active = order.indexOf(step) >= order.indexOf(key);
            return (
              <span
                key={key}
                className={cn(
                  "rounded-full border px-2 py-1",
                  active
                    ? "border-accent/35 bg-accent-soft text-accent"
                    : "border-line text-faint",
                )}
              >
                {label}
              </span>
            );
          })}
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-negative/25 bg-negative/5 px-3 py-2 text-[11px] text-negative">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === "file" && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={reading}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface-2/40 px-6 py-12 text-center transition hover:border-accent/50 hover:bg-accent-soft/20 disabled:opacity-60"
            >
              {reading ? (
                <Loader2 className="h-7 w-7 animate-spin text-accent" />
              ) : (
                <Upload className="h-7 w-7 text-accent" />
              )}
              <span className="font-display text-[13px] font-medium text-ink">
                {reading
                  ? "Читаю файл…"
                  : fileName
                    ? fileName
                    : "Выбрать Excel-файл"}
              </span>
              <span className="max-w-md text-[11px] leading-relaxed text-faint">
                .xlsx, .xls или .csv. Выпадающие списки, цвета и формулы не
                помешают — читаем только значения. Файл никуда не отправляется,
                разбор идёт в браузере.
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readFile(file);
                event.target.value = "";
              }}
            />
            <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-[10.5px] leading-relaxed text-faint">
              <Sparkles className="mr-1 inline h-3 w-3 text-accent" />
              Подсказка: не обязательно приводить таблицу к одному виду. На
              следующем шаге вы выберете, какой столбец Excel соответствует
              названию, году, статусу и другим полям. Лишние столбцы можно не
              переносить.
            </div>
          </div>
        )}

        {step === "sheet" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] leading-relaxed text-muted">
                Выберите лист из файла «{fileName}». В каждом листе может быть
                своя таблица — перенесём только выбранный.
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="text-[10.5px] font-semibold text-accent transition hover:underline"
              >
                Другой файл
              </button>
            </div>

            <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
              {sheetNames.map((name) => {
                const data = tables[name] ?? [];
                const columns = data.reduce(
                  (max, row) => Math.max(max, row.length),
                  0,
                );
                const filled = data.filter((row) =>
                  row.some((cell) => cell !== ""),
                ).length;
                const preview = (data[0] ?? [])
                  .filter((cell) => cell)
                  .slice(0, 4)
                  .join(" · ");
                const selected = name === sheetName;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => chooseSheet(name)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition",
                      selected
                        ? "border-accent/45 bg-accent-soft/40"
                        : "border-line bg-surface-2/40 hover:border-accent/35 hover:bg-accent-soft/20",
                    )}
                  >
                    <Table2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-semibold text-ink">
                        {name}
                      </span>
                      <span className="block text-[9.5px] text-faint">
                        {filled}{" "}
                        {plural(filled, "строка", "строки", "строк")} ·{" "}
                        {columns}{" "}
                        {plural(columns, "столбец", "столбца", "столбцов")}
                      </span>
                      {preview && (
                        <span className="mt-0.5 block truncate text-[9.5px] text-muted">
                          {preview}
                        </span>
                      )}
                    </span>
                    <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === "mapping" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setStep("sheet")}
                className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/50 px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-accent/35 hover:text-ink"
              >
                <Table2 className="h-3.5 w-3.5 text-accent" />
                <span className="max-w-[190px] truncate">
                  {sheetName || "Лист"}
                </span>
                <span className="text-[9.5px] font-normal text-faint">
                  другой лист
                </span>
              </button>
              <label className="flex items-center gap-2 text-[11px] text-muted">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(event) => toggleHeader(event.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                Первая строка — заголовки
              </label>
              <span className="text-[10.5px] text-faint">
                {dataRows.length}{" "}
                {plural(dataRows.length, "строка", "строки", "строк")} с данными
              </span>
            </div>

            {dataRows.length > 300 && (
              <div className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent-soft/30 px-3 py-2 text-[10.5px] leading-relaxed text-muted">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                <span>
                  Файл большой: {dataRows.length}{" "}
                  {plural(dataRows.length, "строка", "строки", "строк")}. Сверка
                  с TMDb займёт примерно{" "}
                  {Math.max(
                    1,
                    Math.round((dataRows.length * 0.25) / 60),
                  )}{" "}
                  {plural(
                    Math.max(1, Math.round((dataRows.length * 0.25) / 60)),
                    "минуту",
                    "минуты",
                    "минут",
                  )}
                  . Её можно остановить и продолжить в любой момент — ничего не
                  потеряется.
                </span>
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              {TARGETS.map((target) => (
                <label
                  key={target.key}
                  className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/40 px-2.5 py-1.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] font-semibold text-ink">
                      {target.label}
                      {target.required && (
                        <span className="text-negative"> *</span>
                      )}
                    </span>
                    <span className="block truncate text-[9px] text-faint">
                      {target.hint}
                    </span>
                  </span>
                  <select
                    value={mapping[target.key] ?? -1}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setMapping((prev) => ({
                        ...prev,
                        [target.key]: value < 0 ? undefined : value,
                      }));
                    }}
                    className="field h-8 w-[150px] shrink-0 py-0 text-[10.5px]"
                  >
                    <option value={-1}>Не переносить</option>
                    {columnLabels.map((label, index) => (
                      <option key={index} value={index}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full border-collapse text-left text-[10.5px]">
                <thead>
                  <tr className="border-b border-line bg-surface-2/70">
                    {columnLabels.map((label, index) => (
                      <th
                        key={index}
                        className="whitespace-nowrap px-2 py-1.5 font-semibold text-muted"
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dataRows.slice(0, 4).map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-b border-line/60">
                      {columnLabels.map((_, index) => (
                        <td
                          key={index}
                          className="max-w-[180px] truncate whitespace-nowrap px-2 py-1.5 text-muted"
                        >
                          {row[index] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[11px] text-muted">
                Сразу добавить в список:
                <select
                  value={targetListId}
                  onChange={(event) => setTargetListId(event.target.value)}
                  className="field h-8 py-0 text-[11px]"
                >
                  <option value="">Не добавлять</option>
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.emoji ? `${list.emoji} ` : ""}
                      {list.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="md" onClick={close}>
                  Отмена
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  disabled={!canGoMapping}
                  onClick={() => void startReview()}
                >
                  <Wand2 className="h-4 w-4" />
                  Сверить с TMDb
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === "review" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive">{matchedCount} найдено</Badge>
              {unmatchedCount > 0 && (
                <Badge tone="accent">{unmatchedCount} без TMDb</Badge>
              )}
              <span className="text-[10.5px] text-faint">
                Отметьте, что переносить. Найденные карточки уже заполнены
                постером, жанрами и страной.
              </span>
            </div>

            {(matching || (paused && pendingCount > 0)) && (
              <div className="space-y-1.5 rounded-xl border border-line bg-surface-2/50 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted">
                  <span className="flex items-center gap-1.5">
                    {matching ? (
                      <Loader2 className="h-3 w-3 animate-spin text-accent" />
                    ) : (
                      <Pause className="h-3 w-3 text-accent" />
                    )}
                    {matching
                      ? "Ищу совпадения в TMDb… можно остановить и вернуться позже"
                      : `Сверка на паузе — осталось ${pendingCount}`}
                  </span>
                  <span className="flex items-center gap-2">
                    <span>
                      {progress.done} / {progress.total}
                    </span>
                    {matching ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={stopMatching}
                      >
                        <Pause className="h-3 w-3" />
                        Остановить
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={resumeMatching}
                      >
                        <Play className="h-3 w-3" />
                        Продолжить
                      </Button>
                    )}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div
                    className="h-full rounded-full bg-accent transition-all"
                    style={{
                      width: `${
                        progress.total
                          ? Math.round((progress.done / progress.total) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `Все · ${rows.length}`],
                  ["matched", `Найденные · ${matchedTotal}`],
                  ["unmatched", `Без карточки · ${unmatchedTotal}`],
                  ["duplicates", `Дубликаты · ${duplicateCount}`],
                ] as [RowFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setRowFilter(key);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[10px] font-semibold transition",
                    rowFilter === key
                      ? "border-accent/45 bg-accent-soft text-accent"
                      : "border-line bg-surface-2/40 text-muted hover:border-accent/35 hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setIncludeFor(
                      new Set(filteredRows.map((row) => row.id)),
                      true,
                    )
                  }
                  className="text-[10px] font-semibold text-accent transition hover:underline"
                >
                  Выбрать все
                </button>
                <span className="text-faint">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setIncludeFor(
                      new Set(filteredRows.map((row) => row.id)),
                      false,
                    )
                  }
                  className="text-[10px] font-semibold text-muted transition hover:text-ink hover:underline"
                >
                  Снять все
                </button>
              </span>
            </div>

            <div className="max-h-[46vh] space-y-1.5 overflow-y-auto pr-1">
              {visibleRows.length === 0 && (
                <div className="rounded-xl border border-line bg-surface-2/40 px-3 py-6 text-center text-[11px] leading-relaxed text-faint">
                  {rows.length === 0
                    ? "Строк пока нет."
                    : "В этой категории пусто. Переключите фильтр — например, на «Все»."}
                </div>
              )}
              {visibleRows.map((row) => (
                <div
                  key={row.id}
                  className={cn(
                    "rounded-xl border px-2.5 py-2",
                    row.include
                      ? "border-line bg-surface-2/40"
                      : "border-line/60 bg-surface/30 opacity-60",
                  )}
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={row.include}
                      onChange={(event) =>
                        updateRow(
                          row.id,
                          { include: event.target.checked },
                          true,
                        )
                      }
                      className="mt-1 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[11.5px] font-semibold text-ink">
                          {row.draft.title}
                        </span>
                        {row.draft.year > 0 && (
                          <span className="text-[10px] text-faint">
                            {row.draft.year}
                          </span>
                        )}
                        {row.state === "matched" && (
                          <Badge tone="positive">TMDb</Badge>
                        )}
                        {row.state === "searching" && (
                          <Badge tone="neutral">ищу…</Badge>
                        )}
                        {row.state !== "matched" && row.state !== "searching" && (
                          <Badge tone="accent">без карточки</Badge>
                        )}
                        {row.duplicate && (
                          <Badge tone="neutral">уже на полке</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[9.5px] leading-relaxed text-faint">
                        строка {row.sourceRow}
                        {row.note ? ` · ${row.note}` : ""}
                      </p>

                      {row.state !== "matched" && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <input
                            value={row.query}
                            onChange={(event) =>
                              updateRow(
                                row.id,
                                { query: event.target.value },
                                true,
                              )
                            }
                            className="field h-7 min-w-[150px] flex-1 py-0 text-[10.5px]"
                            placeholder="Уточнить название для TMDb"
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={row.busy}
                            onClick={() => void searchRow(row.id)}
                          >
                            <Search className="h-3 w-3" />
                            Найти
                          </Button>
                        </div>
                      )}

                      {row.suggestions.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {row.suggestions.slice(0, 3).map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              disabled={row.busy}
                              onClick={() => void applySuggestion(row.id, item)}
                              className={cn(
                                "max-w-full truncate rounded-full border px-2 py-0.5 text-[9.5px] transition",
                                row.tmdb?.key === item.key
                                  ? "border-accent/45 bg-accent-soft text-accent"
                                  : "border-line bg-surface text-muted hover:border-accent/35 hover:text-ink",
                              )}
                            >
                              {item.title}
                              {item.year > 0 ? ` · ${item.year}` : ""}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {hiddenCount > 0 && (
              <div className="flex items-center justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                >
                  Показать ещё {Math.min(PAGE_SIZE, hiddenCount)} из{" "}
                  {hiddenCount}
                </Button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="md"
                onClick={() => setStep("mapping")}
                disabled={matching}
              >
                <ArrowLeft className="h-4 w-4" />
                К столбцам
              </Button>
              <div className="flex items-center gap-2">
                <span className="text-[10.5px] text-faint">
                  К переносу: {included.length}{" "}
                  {plural(included.length, "тайтл", "тайтла", "тайтлов")}
                </span>
                <Button
                  variant="primary"
                  size="md"
                  disabled={matching || included.length === 0}
                  onClick={finishImport}
                >
                  <Check className="h-4 w-4" />
                  Импортировать
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-positive/30 bg-positive/10 text-positive">
              <Check className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-[14px] font-medium text-ink">
                Перенесено {importedCount}{" "}
                {plural(importedCount, "тайтл", "тайтла", "тайтлов")}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-faint">
                Всё добавлено в ваш лист. Карточки без TMDb тоже на месте — их
                можно открыть и дополнить постером, жанрами и описанием, когда
                будет удобно.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" size="md" onClick={resetAll}>
                <RotateCcw className="h-4 w-4" />
                Ещё один файл
              </Button>
              <Button variant="primary" size="md" onClick={close}>
                Готово
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

