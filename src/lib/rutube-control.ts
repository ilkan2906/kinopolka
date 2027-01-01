// Управление встроенным плеером Rutube из родительской страницы.
// Официальный embed слушает window.message с JSON { type, data } и namespace
// "video_frame" (проверено на живом плеере: player:play и player:setCurrentTime
// реально перематывают). Здесь — чистые хелперы без DOM, чтобы покрыть тестами.

export const RUTUBE_PLAYER_ID = "video_frame";

export type RutubeCommand =
  | "player:play"
  | "player:pause"
  | "player:setCurrentTime"
  | "player:relativelySeek";

/** Сообщение для iframe Rutube: строка JSON ровно в том формате, что ждёт плеер. */
export function rutubeMessage(
  type: RutubeCommand,
  data: Record<string, unknown> = {},
): string {
  return JSON.stringify({
    type,
    data: { playerId: RUTUBE_PLAYER_ID, ...data },
  });
}

export interface RutubeState {
  type: string;
  data: Record<string, unknown>;
}

/** Разбор входящего сообщения плеера; чужие/битые сообщения — null. */
export function parseRutubeMessage(raw: unknown): RutubeState | null {
  if (typeof raw !== "string" || !raw.includes("player:")) return null;
  try {
    const parsed = JSON.parse(raw) as { type?: unknown; data?: unknown };
    if (typeof parsed.type !== "string" || !parsed.type.startsWith("player:")) {
      return null;
    }
    const data =
      parsed.data && typeof parsed.data === "object"
        ? (parsed.data as Record<string, unknown>)
        : {};
    return { type: parsed.type, data };
  } catch {
    return null;
  }
}

/** Новая позиция после шага ±delta секунд, зажатая в [0, duration]. */
export function steppedTime(
  current: number,
  delta: number,
  duration: number,
): number {
  const base = Number.isFinite(current) && current > 0 ? current : 0;
  const max = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
  return Math.min(Math.max(base + delta, 0), max);
}

/** Время плеера для подписи: «1:05» или «1:02:05». */
export function formatPlayerTime(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
