import { describe, expect, it } from "vitest";
import {
  autoPick,
  isConfident,
  rankHits,
  titleOverlap,
  titlePrecision,
  type RankedHit,
  type WatchHit,
} from "./watch-search";

function hit(patch: Partial<WatchHit>): WatchHit {
  return {
    source: "rutube",
    id: "x".repeat(32),
    title: "Матрица (1999)",
    year: 1999,
    durationSec: 8200,
    author: "кто-то",
    thumbnail: "",
    url: "https://rutube.ru/video/" + "x".repeat(32) + "/",
    ...patch,
  };
}

describe("автоподбор видео", () => {
  it("считает долю совпавших слов", () => {
    expect(titleOverlap("Матрица", "Матрица (1999)")).toBe(1);
    expect(titleOverlap("Матрица 1999", "Матрица (1999)")).toBe(1);
    expect(titleOverlap("Матрица", "Другой фильм")).toBe(0);
  });

  it("прощает словоформы", () => {
    expect(titleOverlap("титаны", "Атака титанов")).toBeGreaterThan(0);
  });

  it("год не считается словом названия", () => {
    // Раньше «2021» из запроса совпадал с годом в чужом названии и давал
    // ложный автоподбор.
    expect(titleOverlap("Стендап: Inside 2021", "плейлист зимы 2021 года")).toBe(0);
    expect(
      titleOverlap("Стендап: Inside 2021", "Стендап: Inside (2021)"),
    ).toBe(1);
  });

  it("годизвание и длительность поднимают полный ролик", () => {
    const ranked = rankHits("Матрица", 1999, [
      hit({ title: "Матрица — трейлер", durationSec: 120 }),
      hit({ title: "Матрица (фильм, 1999)", durationSec: 8200 }),
      hit({ title: "Совсем другое кино", year: 2005, durationSec: 9000 }),
    ]);
    expect(ranked[0].title).toContain("фильм, 1999");
    expect(ranked[0].fullLength).toBe(true);
  });

  it("уверенное совпадение выбирается автоматически", () => {
    const ranked = rankHits("Матрица", 1999, [
      hit({ title: "Матрица (фильм, 1999)" }),
      hit({ title: "Матрица: трейлер", durationSec: 90 }),
    ]);
    expect(autoPick(ranked)?.title).toBe("Матрица (фильм, 1999)");
  });

  it("совпадение только по году не выбирается само", () => {
    const ranked = rankHits("Стендап: Inside", 2021, [
      hit({ title: "плейлист: зимы 2021 года", year: 2021, durationSec: 5000 }),
    ]);
    expect(ranked[0].overlap).toBe(0);
    expect(autoPick(ranked)).toBeNull();
  });

  it("сомнительное совпадение не подставляется само", () => {
    const ranked = rankHits("Матрица", 1999, [
      hit({ title: "Совсем другое кино", year: 2005, durationSec: 300 }),
    ]);
    expect(autoPick(ranked)).toBeNull();
  });

  it("пустой список — без выбора", () => {
    expect(autoPick([])).toBeNull();
  });

  it("высокая уверенность отдельно от обычной", () => {
    const exact = rankHits("Начало", 2010, [
      hit({ title: "Начало (фильм, 2010)", year: 2010 }),
    ]);
    expect(autoPick(exact)?.overlap).toBeGreaterThanOrEqual(0.85);
    const partial: RankedHit[] = [
      {
        ...hit({ title: "Стендап: Inside (2021)", year: 2021 }),
        overlap: 0.4,
        precision: 0.4,
        startsWithTitle: true,
        fullLength: true,
        junk: false,
        durationMismatch: false,
        score: 1,
      },
    ];
    expect(autoPick(partial)).toBeNull();
  });

  it("шумный заголовок с лишними словами — не полный фильм", () => {
    // «Матрица Гаряева для Очистки ДНК»: слово «матрица» есть, но тайтл — нет.
    expect(
      titlePrecision("Матрица", "Матрица Гаряева для Очистки ДНК"),
    ).toBeLessThan(0.5);
    const ranked = rankHits("Матрица", 1999, [
      hit({
        title: "Матрица Гаряева для Очистки ДНК",
        source: "rutube",
        durationSec: 5542,
      }),
      hit({
        title: "Матрица (фильм, 1999)",
        source: "rutube",
        durationSec: 8200,
      }),
    ]);
    expect(ranked[0].title).toBe("Матрица (фильм, 1999)");
    // А «Матрица Гаряева» и «Антенная матрица» не должны стать автоподбором.
    expect(autoPick(ranked)?.title).toBe("Матрица (фильм, 1999)");
  });

  it("ролик года «Начало 2010» без названия тайтла — не автоподбор", () => {
    const ranked = rankHits("Начало", 2010, [
      hit({
        title: "Москвич 2010 - Красногвардеец 2010 (Начало 05.12.2026)",
        source: "rutube",
        durationSec: 5549,
      }),
    ]);
    expect(ranked[0].startsWithTitle).toBe(false);
    expect(autoPick(ranked)).toBeNull();
  });

  it("трейлеры и обзоры не считаются полным фильмом", () => {
    const ranked = rankHits("Трансформеры", 2007, [
      hit({
        title: "Трансформеры - Эволюция (2007 - 2018) ! Все Появления в Кино",
        durationSec: 620,
        source: "rutube",
      }),
      hit({
        title: "Трансформеры | Transformers (2007)",
        durationSec: 8607,
        source: "rutube",
      }),
    ]);
    expect(ranked[0].title).toContain("Transformers (2007)");
    expect(ranked[0].junk).toBe(false);
    expect(ranked[0].fullLength).toBe(true);
    expect(ranked[1].junk).toBe(true);
    expect(isConfident(ranked[0])).toBe(true);
    expect(isConfident(ranked[1])).toBe(false);
  });

  it("обзор длиной 20 минут не выбирается автоматически", () => {
    const ranked = rankHits("Трансформеры", 2007, [
      hit({ title: "Трансформеры — обзор фильма (2007)", durationSec: 1200 }),
    ]);
    expect(ranked[0].junk).toBe(true);
    expect(autoPick(ranked)).toBeNull();
  });

  it("ролик без длительности не подставляется сам", () => {
    const ranked = rankHits("Шерлок", 2010, [
      hit({ title: "Шерлок — 79859567325", durationSec: null }),
    ]);
    expect(ranked[0].fullLength).toBe(false);
    expect(autoPick(ranked)).toBeNull();
  });
});
