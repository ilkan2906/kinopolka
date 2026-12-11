import type { WatchStatus } from "./types";

// Разбор списков аниме для импорта: из ответа Anixart (JSON), из файла или
// из текста, который человек скопировал из приложения.
//
// Модуль чистый (без React и сети), поэтому покрыт тестами.

export interface AnimeEntry {
  title: string;
  originalTitle: string;
  year: number;
  episodes: number | null;
  status: WatchStatus;
  rating: number | null;
}

const STATUS_WORDS: { status: WatchStatus; words: string[] }[] = [
  {
    status: "watched",
    words: ["просмотрено", "просмотрен", "completed", "watched", "завершён", "завершен", "просмотрел"],
  },
  {
    status: "watching",
    words: ["смотрю", "watching", "current", "онгоинг"],
  },
  {
    status: "postponed",
    words: ["отложено", "отложен", "on_hold", "on hold", "отложил"],
  },
  {
    status: "dropped",
    words: ["брошено", "брошен", "dropped", "dropped", "бросил"],
  },
  {
    status: "want",
    words: ["запланировано", "план", "планы", "planned", "plan to watch", "хочу", "буду смотреть"],
  },
];

// В Anixart статусы хранятся числами: 1 — смотрю, 2 — просмотрено,
// 3 — отложено, 4 — брошено, 5 — запланировано.
const STATUS_CODES: Record<string, WatchStatus> = {
  "1": "watching",
  "2": "watched",
  "3": "postponed",
  "4": "dropped",
  "5": "want",
};

export function anixartStatus(value: unknown): WatchStatus {
  if (typeof value === "number" && Number.isFinite(value)) {
    return STATUS_CODES[String(Math.trunc(value))] ?? "want";
  }
  const text = String(value ?? "").trim().toLocaleLowerCase("ru");
  if (!text) return "want";
  if (STATUS_CODES[text]) return STATUS_CODES[text];
  for (const item of STATUS_WORDS) {
    if (item.words.some((word) => text.includes(word))) return item.status;
  }
  return "want";
}

function num(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Id профиля из ссылки вида https://anixart.tv/profile/12345 или просто числа.
export function parseProfileId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  const digits = value.match(/\d{2,}/g);
  if (!digits) return null;
  return digits[digits.length - 1] ?? null;
}

function entryFromObject(raw: unknown): AnimeEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  // В ответах Anixart тайтл лежит либо в release, либо прямо в объекте.
  const release =
    source.release && typeof source.release === "object"
      ? (source.release as Record<string, unknown>)
      : source;

  const title =
    text(release.russian_name) ||
    text(release.name) ||
    text(release.title) ||
    text(release.original_name);
  if (!title) return null;

  return {
    title,
    originalTitle:
      text(release.original_name) || text(release.original_title) || "",
    year: num(release.year) ? Number(release.year) : 0,
    episodes: num(release.episodes_total) ?? num(release.episodes),
    status: anixartStatus(source.status),
    rating: num(source.score) ?? num(source.rating),
  };
}

function collectArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  const source = value as Record<string, unknown>;
  for (const key of ["items", "list", "releases", "data", "content"]) {
    if (Array.isArray(source[key])) return source[key] as unknown[];
  }
  // Ответ вида { profile: {...}, list: [...] } уже разобран выше.
  return [];
}

export function parseAnixartJson(input: unknown): AnimeEntry[] {
  const rows = collectArray(input);
  const entries: AnimeEntry[] = [];
  for (const row of rows) {
    const entry = entryFromObject(row);
    if (entry) entries.push(entry);
  }
  return dedupe(entries);
}

// Строка вида «Матрица; просмотрено; 9» или «Матрица — смотрю, 8».
function entryFromLine(line: string): AnimeEntry | null {
  const cleaned = line.replace(/^\s*[-*•\d.)]+\s*/, "").trim();
  if (cleaned.length < 2) return null;

  const parts = cleaned
    .split(/\s*[;\t|]\s*|\s+—\s+|\s+–\s+|\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const title = parts[0];
  if (!title || title.length < 2) return null;

  let status: WatchStatus = "want";
  let rating: number | null = null;
  for (const part of parts.slice(1)) {
    const lower = part.toLocaleLowerCase("ru");
    const asNumber = Number(lower.replace(",", "."));
    if (Number.isFinite(asNumber) && asNumber >= 1 && asNumber <= 10 && !/[а-яa-z]/.test(lower)) {
      rating = asNumber;
      continue;
    }
    if (STATUS_WORDS.some((item) => item.words.some((word) => lower.includes(word)))) {
      status = anixartStatus(lower);
    }
  }

  const yearMatch = cleaned.match(/\((\d{4})\)/);
  const year = yearMatch ? Number(yearMatch[1]) : 0;

  return {
    title: title.replace(/\s*\((\d{4})\)\s*$/, "").trim(),
    originalTitle: "",
    year,
    episodes: null,
    status,
    rating,
  };
}

export function parseAnimeText(source: string): AnimeEntry[] {
  const entries: AnimeEntry[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim()) continue;
    // Заголовки вроде «Смотрю (12)» пропускаем, если после них нет названия.
    const entry = entryFromLine(line);
    if (entry) entries.push(entry);
  }
  return dedupe(entries);
}

function dedupe(entries: AnimeEntry[]) {
  const seen = new Set<string>();
  const result: AnimeEntry[] = [];
  for (const entry of entries) {
    const key = entry.title.toLocaleLowerCase("ru").replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(entry);
  }
  return result;
}
