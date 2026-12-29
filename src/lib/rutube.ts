// Rutube: разбор ссылок и идентификаторов, сборка адресов плеера.
// Вынесено из маршрута и компонентов, чтобы покрыть тестами.

const ID_RE = /^[a-f0-9]{32}$/i;

/** Достаёт 32-символьный id из ссылки rutube.ru/video/<id>/… или из самого id. */
export function parseRutubeId(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  if (ID_RE.test(text)) return text.toLowerCase();
  const patterns = [
    /rutube\.ru\/(?:video|play\/embed)\/([a-f0-9]{32})/i,
    /rutube\.ru\/shorts\/([a-f0-9]{32})/i,
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match) return match[1].toLowerCase();
  }
  return null;
}

/** Адрес встраиваемого плеера. */
export function rutubeEmbedUrl(id: string | null | undefined): string | null {
  const clean = parseRutubeId(id);
  return clean ? `https://rutube.ru/play/embed/${clean}` : null;
}

/** Человеческая длительность: 8178 → «2:16:18», 230 → «3:50». */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (!totalSeconds || totalSeconds <= 0) return "";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}

/** Отсекает заведомо короткие ролики (трейлеры, отрывки). */
export const RUTUBE_FULL_FROM_SEC = 600;

export function isFullLength(durationSec: number | null | undefined): boolean {
  return typeof durationSec === "number" && durationSec >= RUTUBE_FULL_FROM_SEC;
}
