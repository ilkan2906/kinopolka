import { NextResponse } from "next/server";
import { parseRutubeId } from "@/lib/rutube";
import { autoPick, rankHits, type WatchHit } from "@/lib/watch-search";

// Автоподбор видео для карточки тайтла: один запрос — ответы сразу от
// Rutube и Internet Archive. Ничего не сохраняет, только возвращает варианты.

const RUTUBE_SEARCH = "https://rutube.ru/api/search/video/";
const ARCHIVE_SEARCH = "https://archive.org/advancedsearch.php";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36";

interface RutubeItem {
  id?: string;
  title?: string;
  description?: string;
  duration?: number | null;
  embed_url?: string;
  video_url?: string;
  is_hidden?: boolean;
  is_deleted?: boolean;
  is_adult?: boolean;
  is_locked?: boolean;
  is_paid?: boolean;
  is_livestream?: boolean;
  is_audio?: boolean;
  author?: { name?: string } | null;
}

function pickYear(text: string): number | null {
  for (const match of text.matchAll(/(?:19|20)\d{2}/g)) {
    const before = text.slice(Math.max(0, (match.index ?? 0) - 12), match.index);
    if (/[(\[,]\s*(?:фильм|сериал|год|год выпуска)?[^\d]{0,4}$/i.test(before)) {
      const year = Number(match[0]);
      if (year >= 1900 && year <= 2100) return year;
    }
  }
  return null;
}

async function searchRutube(query: string, year: number | null): Promise<WatchHit[]> {
  try {
    // Год добавляем только если его ещё нет в запросе — иначе «Трансформеры
    // 2007 2007» и Rutube возвращает мусор.
    const search =
      year && !query.includes(String(year)) ? `${query} ${year}` : query;
    const response = await fetch(
      `${RUTUBE_SEARCH}?query=${encodeURIComponent(search)}&limit=20`,
      {
        headers: { accept: "application/json", "user-agent": UA },
        signal: AbortSignal.timeout(9000),
      },
    );
    if (!response.ok) return [];
    const data = (await response.json()) as { results?: RutubeItem[] };
    const hits: WatchHit[] = [];
    for (const item of data.results ?? []) {
      if (item.is_hidden || item.is_deleted || item.is_adult || item.is_paid) continue;
      if (item.is_locked || item.is_livestream || item.is_audio) continue;
      const id =
        parseRutubeId(item.id) ??
        parseRutubeId(item.video_url) ??
        parseRutubeId(item.embed_url);
      const title = (item.title ?? "").trim();
      if (!id || !title) continue;
      hits.push({
        source: "rutube",
        id,
        title,
        year: pickYear(title) ?? pickYear((item.description ?? "").slice(0, 200)),
        durationSec: typeof item.duration === "number" ? item.duration : null,
        author: item.author?.name ?? "",
        thumbnail: `https://rutube.ru/api/video/${id}/thumbnail/`,
        url: `https://rutube.ru/video/${id}/`,
      });
    }
    return hits;
  } catch {
    return [];
  }
}

interface ArchiveDoc {
  identifier?: string;
  title?: string;
  year?: string | number;
  description?: string | string[];
}

async function searchArchive(query: string): Promise<WatchHit[]> {
  try {
    const titleQuery = `title:("${query.replace(/"/g, " ")}") AND mediatype:movies`;
    const params = new URLSearchParams({
      q: titleQuery,
      rows: "12",
      output: "json",
    });
    for (const field of ["identifier", "title", "year", "downloads"]) {
      params.append("fl[]", field);
    }
    const response = await fetch(`${ARCHIVE_SEARCH}?${params.toString()}`, {
      headers: { accept: "application/json", "user-agent": UA },
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) return [];
    const data = (await response.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = data.response?.docs ?? [];
    // Берём метаданные только по первым нескольким: там длительность и файлы.
    const hits: WatchHit[] = [];
    for (const doc of docs.slice(0, 6)) {
      const identifier = doc.identifier?.trim();
      const title = String(doc.title ?? "").trim();
      if (!identifier || !title) continue;
      let durationSec: number | null = null;
      let author = "Internet Archive";
      try {
        const meta = await fetch(
          `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
          { headers: { "user-agent": UA }, signal: AbortSignal.timeout(5000) },
        )
          .then((res) => res.json())
          .then((value) => value as { metadata?: { creator?: string }; files?: { length?: string }[] });
        const lengths = (meta.files ?? [])
          .map((file) => Number(file.length))
          .filter((value) => Number.isFinite(value) && value > 0);
        if (lengths.length) durationSec = Math.max(...lengths);
        if (meta.metadata?.creator) author = String(meta.metadata.creator).slice(0, 40);
      } catch {
        // Без метаданных карточка всё равно показывается.
      }
      const parsedYear = Number(doc.year);
      hits.push({
        source: "archive",
        id: identifier,
        title,
        year: Number.isFinite(parsedYear) ? parsedYear : pickYear(title),
        durationSec,
        author,
        thumbnail: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
        url: `https://archive.org/details/${encodeURIComponent(identifier)}`,
      });
    }
    return hits;
  } catch {
    return [];
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();
  const year = Number(searchParams.get("year") ?? 0) || null;
  // Хронометраж тайтла в минутах (если есть): помогает выбрать полный фильм,
  // а не 10-минутную нарезку.
  const duration = Number(searchParams.get("duration") ?? 0) || null;
  if (query.length < 2) {
    return NextResponse.json(
      { error: "Введите название тайтла" },
      { status: 400 },
    );
  }
  const [rutube, archive] = await Promise.all([
    searchRutube(query, year),
    searchArchive(query),
  ]);
  const all = [...rutube, ...archive];
  const ranked = rankHits(query, year, all, duration);
  const top = autoPick(ranked);
  return NextResponse.json({
    hits: ranked.slice(0, 20),
    // Год и длительность сами по себе не дают права на автоподбор: в best
    // попадает только ролик, у которого совпало ещё и название.
    best: top && top.overlap >= 0.5 ? top : null,
    found: ranked.length,
    rutubeCount: rutube.length,
    archiveCount: archive.length,
  });
}
