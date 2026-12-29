import { NextResponse } from "next/server";
import { pickWpartyMatch } from "@/lib/wparty-match";

// Комната совместного просмотра wparty.net: ищем тайтл в их поиске по
// названию, создаём комнату (на сервере, чтобы не упираться в CORS) и
// отдаём ссылку. wparty понимает ?kp=<id> — тогда комната сразу откроется
// с нужным фильмом. Это сторонний сервис, свои условия использования.

const WPARTY = "https://wparty.net";

interface WpartyHit {
  id?: number;
  name?: string;
  year?: string | number;
}

export async function POST(request: Request) {
  let body: { title?: string; year?: number | null; kp?: number | null } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    // Пустое тело — просто создадим комнату без тайтла.
  }
  const title = (body.title ?? "").trim();
  const year =
    typeof body.year === "number" && Number.isFinite(body.year)
      ? body.year
      : null;

  try {
    let kp: number | null =
      typeof body.kp === "number" && Number.isFinite(body.kp)
        ? Math.floor(body.kp)
        : null;

    // Если готовый id не передали — ищем по названию в поиске wparty.
    if (!kp && title) {
      try {
        const search = await fetch(`${WPARTY}/api/movieSearch`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ q: title }),
          signal: AbortSignal.timeout(8000),
        });
        if (search.ok) {
          const hits = (await search.json()) as WpartyHit[];
          const match = pickWpartyMatch(
            hits.map((hit) => ({
              id: Number(hit.id ?? 0),
              name: hit.name ?? "",
              year: hit.year ?? null,
            })),
            title,
            year,
          );
          kp = match?.id ?? null;
        }
      } catch {
        // Поиск необязателен: комнату всё равно создадим.
      }
    }

    const create = await fetch(`${WPARTY}/api/createRoom`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0" },
      body: JSON.stringify(kp ? { kp } : {}),
      signal: AbortSignal.timeout(9000),
    });
    if (!create.ok) {
      return NextResponse.json({ error: "wparty не создал комнату" }, { status: 502 });
    }
    const data = (await create.json()) as { name?: string };
    const name = (data.name ?? "").trim();
    if (!/^[a-z0-9]{4,32}$/i.test(name)) {
      return NextResponse.json({ error: "wparty вернул странный код комнаты" }, { status: 502 });
    }
    const suffix = kp ? `?kp=${kp}` : "";
    const url = `${WPARTY}/s/${name}${suffix}`;
    return NextResponse.json({
      room: name,
      kp,
      matched: Boolean(kp),
      url,
      embedUrl: url,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "wparty недоступен";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
