import { NextResponse } from "next/server";
import { parseRutubeId } from "@/lib/rutube";

// Поиск ролика на Rutube через их публичный поиск.
// GET /api/rutube?q=Матрица&year=1999
// Возвращает список подходящих роликов: id, название, длительность, автор.

const SEARCH = "https://rutube.ru/api/search/video/";

interface RutubeSearchItem {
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
  created_ts?: number | null;
  publication_ts?: number | null;
  movie_meta?: unknown;
}

interface RutubeSearchResponse {
  results?: RutubeSearchItem[];
}

export interface RutubeHit {
  id: string;
  title: string;
  durationSec: number | null;
  author: string;
  thumbnail: string;
  year: number | null;
}

function pickYear(text: string): number | null {
  const matches = [...text.matchAll(/(?:19|20)\d{2}/g)];
  for (const match of matches) {
    // Берём год из контекста «(фильм, 1999)» или «Год выпуска: 1999»,
    // а не случайное число из названия вроде «Бегущий по лезвию 2049».
    const before = text.slice(Math.max(0, (match.index ?? 0) - 12), match.index);
    if (/(19|20)\d{2}/.test(before)) continue;
    const year = Number(match[0]);
    if (year >= 1900 && year <= new Date().getFullYear() + 2) return year;
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const movieId = parseRutubeId(searchParams.get("id"));
  if (movieId) {
    // Проверка конкретного ролика: нужна, чтобы не показывать в карточке
    // «сохранённый» 3-минутный обрывок вместо полного фильма.
    try {
      const detail = await fetch(`https://rutube.ru/api/video/${movieId}/`, {
        headers: {
          accept: "application/json",
          "accept-language": "ru-RU,ru;q=0.9",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120",
        },
        signal: AbortSignal.timeout(8_000),
      });
      if (!detail.ok) {
        return NextResponse.json({ error: `Rutube ответил ошибкой ${detail.status}` }, { status: 502 });
      }
      const info = (await detail.json()) as {
        title?: string;
        duration?: number | null;
        is_hidden?: boolean;
        is_deleted?: boolean;
        author?: { name?: string } | null;
      };
      return NextResponse.json({
        id: movieId,
        title: info.title ?? "",
        durationSec: typeof info.duration === "number" ? info.duration : null,
        author: info.author?.name ?? "",
        unavailable: Boolean(info.is_hidden || info.is_deleted),
      });
    } catch {
      return NextResponse.json({ error: "Rutube недоступен" }, { status: 502 });
    }
  }
  const query = (searchParams.get("q") ?? "").trim();
  const year = Number(searchParams.get("year") ?? 0) || null;
  if (query.length < 2) {
    return NextResponse.json(
      { error: "Укажите название тайтла (минимум 2 буквы)" },
      { status: 400 },
    );
  }

  const search = year ? `${query} ${year}` : query;
  const url = new URL(SEARCH);
  url.searchParams.set("query", search);
  url.searchParams.set("limit", "20");

  try {
    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        "accept-language": "ru-RU,ru;q=0.9",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: `Rutube ответил ошибкой ${response.status}` },
        { status: 502 },
      );
    }
    const data = (await response.json()) as RutubeSearchResponse;
    const hits: RutubeHit[] = [];
    for (const item of data.results ?? []) {
      if (!item.id) continue;
      if (item.is_hidden || item.is_deleted || item.is_adult || item.is_locked || item.is_paid) continue;
      if (item.is_livestream || item.is_audio) continue;
      const id = parseRutubeId(item.id) ?? parseRutubeId(item.video_url) ?? parseRutubeId(item.embed_url);
      if (!id) continue;
      const title = (item.title ?? "").trim();
      if (!title) continue;
      // Длительность: у трейлеров/отрывков она маленькая, у полного ролика
      // обычно от 10 минут. Отдаём как есть, сортировку делает клиент.
      const rawDuration = typeof item.duration === "number" ? item.duration : null;
      hits.push({
        id,
        title,
        durationSec: rawDuration,
        author: item.author?.name ?? "",
        thumbnail: `https://rutube.ru/api/video/${id}/thumbnail/`,
        year: pickYear(title) ?? pickYear((item.description ?? "").slice(0, 200)),
      });
    }
    // Сначала то, что совпадает по году, потом длинные (их обычно и смотрят).
    hits.sort((a, b) => {
      if (year && a.year !== year && b.year === year) return 1;
      if (year && a.year === year && b.year !== year) return -1;
      return (b.durationSec ?? 0) - (a.durationSec ?? 0);
    });
    return NextResponse.json({ hits: hits.slice(0, 12) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Rutube недоступен";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
