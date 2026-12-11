import { NextResponse } from "next/server";

// TMDb отдаёт постеры с image.tmdb.org, а этот домен в России заблокирован.
// Поэтому картинки качаем нашим сервером (Netlify) и отдаём с нашего домена.
//
// Размер и путь стоят в самом адресе (/api/poster/w342/abc.jpg), а не в
// query-параметрах: кэш Netlify не учитывает query, и все постеры
// превращались в одну и ту же картинку.
const BASE = "https://image.tmdb.org/t/p";

const sizes = new Set([
  "w92",
  "w154",
  "w185",
  "w342",
  "w500",
  "w780",
  "original",
]);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ size: string; path: string[] }> },
) {
  const { size, path } = await params;

  if (!sizes.has(size) || !path?.length || path.some((part) => part.includes(".."))) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  try {
    const response = await fetch(`${BASE}/${size}/${path.join("/")}`, {
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!response.ok || !response.body) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    return new Response(response.body, {
      headers: {
        "content-type": response.headers.get("content-type") ?? "image/jpeg",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "upstream" }, { status: 502 });
  }
}
