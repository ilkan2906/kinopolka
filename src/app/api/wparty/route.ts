import { NextResponse } from "next/server";

// Комната совместного просмотра на wparty.net: создаём её на сервере
// (чтобы не упираться в CORS) и отдаём ссылку для встраивания в iframe.
// Встрадание стороннее: условия wparty должны быть приняты пользователем.

const WPARTY = "https://wparty.net";

export async function POST() {
  try {
    const response = await fetch(`${WPARTY}/api/createRoom`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0" },
      body: "{}",
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) {
      return NextResponse.json({ error: "wparty не создал комнату" }, { status: 502 });
    }
    const data = (await response.json()) as { name?: string };
    const name = (data.name ?? "").trim();
    if (!/^[a-z0-9]{4,32}$/i.test(name)) {
      return NextResponse.json({ error: "wparty вернул странный код комнаты" }, { status: 502 });
    }
    return NextResponse.json({
      room: name,
      url: `${WPARTY}/s/${name}`,
      embedUrl: `${WPARTY}/s/${name}`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "wparty недоступен";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
