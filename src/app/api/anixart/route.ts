import { NextResponse } from "next/server";
import { parseAnixartJson, parseProfileId, type AnimeEntry } from "@/lib/anime-import";

// Импорт списка аниме из Anixart.
//
// У Anixart нет официального публичного API, поэтому пробуем несколько
// известных адресов. Если сервис недоступен (он бывает заблокирован) или
// сменил схему — возвращаем понятную ошибку, и человек импортирует список
// файлом или текстом: этот путь работает всегда.

const BASE = "https://api.anixart.tv";

const HEADERS = {
  accept: "application/json",
  "accept-language": "ru-RU,ru;q=0.9",
  "user-agent": "Anixart/9.0 (Android 13; Mobile)",
};

async function tryJson(url: string) {
  const response = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) return null;
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = parseProfileId(searchParams.get("user") ?? "");
  if (!id) {
    return NextResponse.json(
      { error: "Нужен номер профиля Anixart или ссылка на него" },
      { status: 400 },
    );
  }

  const tried: string[] = [];
  const urls = [
    `${BASE}/profile/list/${id}?status=0&sort=0&page=1`,
    `${BASE}/profile/all/${id}`,
    `${BASE}/profile/${id}`,
  ];

  for (const url of urls) {
    tried.push(url.replace(BASE, ""));
    try {
      const data = await tryJson(url);
      if (!data) continue;
      const items: AnimeEntry[] = parseAnixartJson(data);
      if (items.length > 0) {
        return NextResponse.json({ items, source: url.replace(BASE, "") });
      }
    } catch {
      // Пробуем следующий адрес.
    }
  }

  return NextResponse.json(
    {
      error:
        "Anixart не отдал список. Обычно это значит, что профиль закрыт или сервис блокирует запросы с сервера. Импортируйте файлом или вставьте список текстом.",
      tried,
    },
    { status: 502 },
  );
}
