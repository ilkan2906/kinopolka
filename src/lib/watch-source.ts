// «Смотреть» в карточке: любая ссылка на видео или плеер.
// Определяем площадку и превращаем обычную ссылку в ссылку для встраивания.

import { parseRutubeId } from "./rutube";

export type WatchSourceKind =
  | "rutube"
  | "youtube"
  | "vk"
  | "archive"
  | "video"
  | "iframe";

export interface WatchSource {
  kind: WatchSourceKind;
  /** Адрес, по которому открывается страница видео. */
  url: string;
  /** Адрес для iframe или тега <video>. */
  embedUrl: string;
  label: string;
}

const YOUTUBE_EMBED = "https://www.youtube-nocookie.com/embed/";
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;
const VIDEO_EXT = /\.(mp4|m4v|webm|mov|ogv|m4v|3gp|mkv)$/i;
const STREAM_EXT = /\.(m3u8|mpd)$/i;

function withScheme(raw: string): string {
  const text = raw.trim();
  if (/^https?:\/\//i.test(text)) return text;
  if (text.startsWith("//")) return `https:${text}`;
  return `https://${text.replace(/^\/+/, "")}`;
}

function archiveIdentifier(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
  if (host !== "archive.org") return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts[0] === "details" || parts[0] === "embed") {
    const id = parts[1] ?? "";
    if (!id) return null;
    // Разрешаем только безопасные символы идентификатора.
    return /^[A-Za-z0-9._-]+$/.test(id) ? decodeURIComponent(id) : null;
  }
  return null;
}

function youtubeId(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (host === "youtu.be") {
    const id = parts[0] ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }
  const shortHosts = [
    "youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtube-nocookie.com",
  ];
  if (!shortHosts.includes(host)) return null;
  const v = parsed.searchParams.get("v");
  if (v && YOUTUBE_ID.test(v)) return v;
  if (["embed", "shorts", "live", "v"].includes(parts[0] ?? "")) {
    const id = parts[1] ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }
  return null;
}

function vkEmbed(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
  if (!["vk.com", "m.vk.com", "vkvideo.ru", "m.vkvideo.ru"].includes(host)) {
    return null;
  }
  // Уже ссылка на встраиваемый плеер: /video_ext.php?oid=…&id=…&hash=…
  if (parsed.pathname.includes("video_ext.php")) {
    const oid = parsed.searchParams.get("oid");
    const id = parsed.searchParams.get("id");
    const hash = parsed.searchParams.get("hash");
    if (oid && id && hash) {
      const params = new URLSearchParams({ oid, id, hash, hd: "2" });
      return `https://vk.com/video_ext.php?${params.toString()}`;
    }
    return null;
  }
  // Обычная ссылка: /video-123_456?hash=abc
  const match = parsed.pathname.match(/\/video(-?\d+)_(\d+)/);
  if (!match) return null;
  const hash = parsed.searchParams.get("hash");
  if (!hash) return null;
  const params = new URLSearchParams({
    oid: match[1].replace(/^-/, ""),
    id: match[2],
    hash,
    hd: "2",
  });
  return `https://vk.com/video_ext.php?${params.toString()}`;
}

/**
 * Разбирает то, что вставил человек: ссылку Rutube / YouTube / VK Видео,
 * прямую ссылку на видеофайл или произвольный адрес (пойдёт в iframe).
 * Пустая строка и не-ссылка → null.
 */
export function parseWatchSource(
  raw: string | null | undefined,
): WatchSource | null {
  const input = (raw ?? "").trim();
  if (!input) return null;
  // Ссылка не содержит пробелов; иначе «просто текст» превращался бы в URL.
  if (/\s/.test(input)) return null;

  // Просто 32-символьный id Rutube.
  const rutubeOnly = parseRutubeId(input);
  if (rutubeOnly) {
    return {
      kind: "rutube",
      url: `https://rutube.ru/video/${rutubeOnly}/`,
      embedUrl: `https://rutube.ru/play/embed/${rutubeOnly}`,
      label: "Rutube",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(withScheme(input));
  } catch {
    return null;
  }
  if (!/^https?:$/.test(parsed.protocol)) return null;
  // Домена без точки не бывает (кроме localhost): отсекаем случайные слова.
  if (!parsed.hostname.includes(".") && parsed.hostname !== "localhost") {
    return null;
  }
  const original = parsed.toString();

  // Rutube.
  const rutube = parseRutubeId(original);
  if (rutube) {
    return {
      kind: "rutube",
      url: `https://rutube.ru/video/${rutube}/`,
      embedUrl: `https://rutube.ru/play/embed/${rutube}`,
      label: "Rutube",
    };
  }
  // Rutube-канал или плейлист — только ссылкой.
  if (parsed.hostname.replace(/^www\./i, "").toLowerCase() === "rutube.ru") {
    return { kind: "iframe", url: original, embedUrl: original, label: "Rutube" };
  }

  // YouTube.
  const yt = youtubeId(parsed);
  if (yt) {
    return {
      kind: "youtube",
      url: original,
      embedUrl: `${YOUTUBE_EMBED}${yt}`,
      label: "YouTube",
    };
  }
  if (
    /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(
      parsed.hostname.replace(/^www\./i, ""),
    )
  ) {
    return { kind: "iframe", url: original, embedUrl: original, label: "YouTube" };
  }

  // VK Видео.
  const vk = vkEmbed(parsed);
  if (vk) {
    return { kind: "vk", url: original, embedUrl: vk, label: "VK Видео" };
  }
  if (/(^|\.)(vk\.com|vkvideo\.ru)$/i.test(parsed.hostname.replace(/^www\./i, ""))) {
    return { kind: "iframe", url: original, embedUrl: original, label: "VK Видео" };
  }

  // Internet Archive: страница details/<id> → официальный iframe-плеер.
  const archiveId = archiveIdentifier(parsed);
  if (archiveId) {
    return {
      kind: "archive",
      url: `https://archive.org/details/${encodeURIComponent(archiveId)}`,
      embedUrl: `https://archive.org/embed/${encodeURIComponent(archiveId)}`,
      label: "Internet Archive",
    };
  }

  // Прямая ссылка на видеофайл.
  if (VIDEO_EXT.test(parsed.pathname) || STREAM_EXT.test(parsed.pathname)) {
    return {
      kind: "video",
      url: original,
      embedUrl: original,
      label: "Видеофайл",
    };
  }

  // Всё остальное — как iframe: часть сайтов разрешает встраивание, часть нет.
  return {
    kind: "iframe",
    url: original,
    embedUrl: original,
    label: "Ссылка",
  };
}

/** Нормализованная ссылка для хранения (или null, если это не ссылка). */
export function normalizeWatchUrl(raw: string | null | undefined): string | null {
  return parseWatchSource(raw)?.url ?? null;
}
