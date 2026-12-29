import { describe, expect, it } from "vitest";
import { normalizeWatchUrl, parseWatchSource } from "./watch-source";

const RUTUBE_ID = "307c52af7c3e122855aea0899c247971";

describe("ссылка «Смотреть»", () => {
  it("понимает Rutube: ссылку, embed и голый id", () => {
    for (const raw of [
      `https://rutube.ru/video/${RUTUBE_ID}/`,
      `https://rutube.ru/play/embed/${RUTUBE_ID}`,
      RUTUBE_ID,
    ]) {
      const source = parseWatchSource(raw);
      expect(source?.kind).toBe("rutube");
      expect(source?.embedUrl).toBe(`https://rutube.ru/play/embed/${RUTUBE_ID}`);
      expect(source?.url).toBe(`https://rutube.ru/video/${RUTUBE_ID}/`);
    }
  });

  it("понимает YouTube во всех видах", () => {
    for (const raw of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      "https://www.youtube.com/live/dQw4w9WgXcQ",
      "https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD",
      "youtube.com/watch?v=dQw4w9WgXcQ",
      "//www.youtube.com/embed/dQw4w9WgXcQ",
    ]) {
      const source = parseWatchSource(raw);
      expect(source?.kind).toBe("youtube");
      expect(source?.embedUrl).toBe(
        "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      );
    }
  });

  it("понимает VK Видео с хешем", () => {
    const source = parseWatchSource(
      "https://vk.com/video-12345_67890?hash=abc123",
    );
    expect(source?.kind).toBe("vk");
    expect(source?.embedUrl).toBe(
      "https://vk.com/video_ext.php?oid=12345&id=67890&hash=abc123&hd=2",
    );

    const direct = parseWatchSource(
      "https://vk.com/video_ext.php?oid=-1&id=2&hash=zzz",
    );
    expect(direct?.embedUrl).toBe(
      "https://vk.com/video_ext.php?oid=-1&id=2&hash=zzz&hd=2",
    );
  });

  it("прямая ссылка на файл становится <video>", () => {
    const source = parseWatchSource("https://example.com/movies/film.mp4");
    expect(source?.kind).toBe("video");
    expect(source?.embedUrl).toBe("https://example.com/movies/film.mp4");
  });

  it("незнакомый адрес отдаёт как iframe", () => {
    const source = parseWatchSource("https://kion.ru/video/12345");
    expect(source?.kind).toBe("iframe");
    expect(source?.embedUrl).toBe("https://kion.ru/video/12345");
  });

  it("распознаёт Internet Archive и превращает в iframe-плеер", () => {
    const source = parseWatchSource(
      "https://archive.org/details/night_of_the_living_dead",
    );
    expect(source?.kind).toBe("archive");
    expect(source?.embedUrl).toBe(
      "https://archive.org/embed/night_of_the_living_dead",
    );
    expect(
      parseWatchSource("archive.org/embed/night_of_the_living_dead")?.url,
    ).toBe("https://archive.org/details/night_of_the_living_dead");
    // Ссылки-«не видео» на archive.org тоже становятся iframe, чтобы не гадать.
    expect(parseWatchSource("https://archive.org/" )?.kind).toBe("iframe");
  });

  it("мусор и пустое — null", () => {
    expect(parseWatchSource("")).toBeNull();
    expect(parseWatchSource("   ")).toBeNull();
    expect(parseWatchSource("просто текст")).toBeNull();
    expect(parseWatchSource("javascript:alert(1)")).toBeNull();
    expect(parseWatchSource("ftp://example.com/a.mp4")).toBeNull();
    expect(normalizeWatchUrl("не ссылка")).toBeNull();
  });

  it("нормализует ссылку с пробелами и без схемы", () => {
    expect(normalizeWatchUrl(" rutube.ru/video/307c52af7c3e122855aea0899c247971/ ")).toBe(
      `https://rutube.ru/video/${RUTUBE_ID}/`,
    );
  });
});
