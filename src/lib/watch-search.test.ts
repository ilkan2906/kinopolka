import { describe, expect, it } from "vitest";
import {
  autoPick,
  rankHits,
  titleOverlap,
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
        fullLength: true,
        score: 1,
      },
    ];
    expect(autoPick(partial)).toBeNull();
  });
});
