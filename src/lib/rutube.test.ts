import { afterEach, describe, expect, it } from "vitest";
import {
  formatDuration,
  isFullLength,
  parseRutubeId,
  rutubeEmbedUrl,
} from "./rutube";

const ID = "307c52af7c3e122855aea0899c247971";

afterEach(() => {});

describe("Rutube: разбор ссылок", () => {
  it("принимает сам id", () => {
    expect(parseRutubeId(ID)).toBe(ID);
    expect(parseRutubeId(ID.toUpperCase())).toBe(ID);
  });

  it("понимает ссылку на видео и на встраивание", () => {
    expect(parseRutubeId(`https://rutube.ru/video/${ID}/`)).toBe(ID);
    expect(parseRutubeId(`https://rutube.ru/play/embed/${ID}`)).toBe(ID);
    expect(parseRutubeId(`rutube.ru/video/${ID}/?p=abc`)).toBe(ID);
  });

  it("не ломается на пустом и чужом", () => {
    expect(parseRutubeId("")).toBeNull();
    expect(parseRutubeId("https://youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(parseRutubeId("не id")).toBeNull();
  });

  it("строит адрес плеера только из валидного id", () => {
    expect(rutubeEmbedUrl(ID)).toBe(`https://rutube.ru/play/embed/${ID}`);
    expect(rutubeEmbedUrl(`https://rutube.ru/video/${ID}/`)).toBe(
      `https://rutube.ru/play/embed/${ID}`,
    );
    expect(rutubeEmbedUrl("что-то")).toBeNull();
  });
});

describe("Rutube: длительность роликов", () => {
  it("форматирует часы и минуты", () => {
    expect(formatDuration(8178)).toBe("2:16:18");
    expect(formatDuration(230)).toBe("3:50");
    expect(formatDuration(null)).toBe("");
  });

  it("отличает полный ролик от трейлера", () => {
    expect(isFullLength(8178)).toBe(true);
    expect(isFullLength(600)).toBe(true);
    expect(isFullLength(599)).toBe(false);
    expect(isFullLength(null)).toBe(false);
  });
});
