import { NextResponse } from "next/server";

// TMDb отдаёт постеры с image.tmdb.org, а этот домен в России заблокирован.
// Поэтому картинки качаем нашим сервером (Netlify) и отдаём с нашего домена.
const BASE = "https://image.tmdb.org/t/p";

const sizes = new Set(["w92", "w154", "w185", "w342", "w500", "w780", "original"]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("p") ?? "";
  const size = searchParams.get("size") ?? "w342";

  if (!path.startsWith("/") || path.includes("..") || !sizes.has(size)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  try {
    const response = await fetch(`${BASE}/${size}${path}`, {
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!response.ok || !response.body) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    return new Response(response.body, {
      headers: {
        "content-type": response.headers.get("content-type") ?? "image/jpeg",
        // Без кэша: кэш Netlify игнорирует query-параметры и путает постеры.
        // Старые ссылки из базы продолжают работать через этот маршрут.
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "upstream" }, { status: 502 });
  }
}
