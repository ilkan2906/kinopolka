// Совместный просмотр «как в wparty»: комната с чатом, участниками и
// трансляцией экрана ведущего (WebRTC). Контент не проходит через наш сервер:
// видео идёт напрямую между браузерами, а Supabase Realtime только передаёт
// сигналы и сообщения.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

/** Код из ссылки ?party=XXXXXX или из ввода (без пробелов и дефисов). */
export function normalizeRoomCode(value: string | null | undefined): string {
  const text = (value ?? "").trim();
  if (/^https?:\/\//i.test(text) || text.includes("?party=")) {
    const match = text.match(/[?&]party=([^&#\s]+)/i);
    if (!match) return "";
    return normalizeRoomCode(decodeURIComponent(match[1]));
  }
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
}

export function roomLink(code: string): string {
  return `${window.location.origin}/?party=${code}`;
}

export function partyChannelName(code: string): string {
  return `kinopolka-party:${code}`;
}

export interface PartyMember {
  id: string;
  name: string;
  color: string;
  host: boolean;
}

export interface PartyChatMessage {
  id: string;
  from: string;
  name: string;
  color: string;
  text: string;
  at: number;
}
