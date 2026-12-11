// Общие запросы к TMDb для серверных маршрутов: русские названия и запросы
// к API. Вынесено из маршрутов, чтобы один и тот же код не расходился в
// `/api/tmdb` и `/api/catalog`.

const BASE = "https://api.themoviedb.org/3";

const apiKey = process.env.TMDB_API_KEY ?? "";
const accessToken = process.env.TMDB_ACCESS_TOKEN ?? "";

export const tmdbConfigured = Boolean(apiKey || accessToken);

export async function tmdbFetch<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  if (apiKey && !accessToken) url.searchParams.set("api_key", apiKey);

  // TMDb отвечает 429 при массовых запросах. Пара повторов с паузой спасает
  // вместо того, чтобы показать карточку без данных.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, {
      headers: accessToken
        ? { Authorization: `Bearer ${accessToken}`, accept: "application/json" }
        : { accept: "application/json" },
      next: { revalidate: 3600 },
    });

    if (response.ok) {
      return (await response.json()) as T;
    }
    if (response.status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      continue;
    }
    throw new Error(`TMDb ответил ${response.status}`);
  }

  throw new Error("TMDb временно недоступен");
}

export function hasCyrillic(value: string) {
  return /[А-Яа-яЁё]/.test(value);
}

interface TranslationsResponse {
  translations?: {
    iso_639_1?: string;
    data?: { title?: string; name?: string };
  }[];
}

// TMDb с language=ru-RU отдаёт русское название, только если перевод есть в
// базе именно как основной. Часто он лежит в /translations — оттуда и берём.
export async function russianTitle(
  kind: "movie" | "tv",
  id: number,
): Promise<string | null> {
  try {
    const data = await tmdbFetch<TranslationsResponse>(
      `/${kind}/${id}/translations`,
    );
    const russian = (data.translations ?? []).find(
      (item) => item.iso_639_1 === "ru",
    );
    const value = (russian?.data?.title ?? russian?.data?.name ?? "").trim();
    return value || null;
  } catch {
    // Перевод — украшение: без него карточка всё равно показывается.
    return null;
  }
}

// Догружает русские названия для тех карточек, где TMDb вернул латиницу.
// Запросы идут небольшими пачками: двадцать одновременных переводов ловят 429.
export async function fillRussianTitles<
  T extends { kind: "movie" | "tv"; tmdbId: number; title: string },
>(items: T[]): Promise<T[]> {
  const indexes = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.title && !hasCyrillic(item.title));
  if (indexes.length === 0) return items;

  const CHUNK = 5;
  const result = [...items];
  for (let start = 0; start < indexes.length; start += CHUNK) {
    const chunk = indexes.slice(start, start + CHUNK);
    const titles = await Promise.all(
      chunk.map(({ item }) => russianTitle(item.kind, item.tmdbId)),
    );
    chunk.forEach(({ item, index }, offset) => {
      const title = titles[offset];
      if (title) result[index] = { ...item, title };
    });
  }
  return result;
}
