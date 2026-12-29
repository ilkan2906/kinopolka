import { describe, expect, it } from "vitest";
import { pickWpartyMatch, titleWordOverlap } from "./wparty-match";

const hits = [
  { id: 258687, name: "Интерстеллар", year: "2014" },
  { id: 1009186, name: "Наука «Интерстеллар»", year: "2014" },
  { id: 1, name: "Совсем другой фильм", year: "2001" },
];

describe("подбор тайтла в wparty", () => {
  it("совпадение названия считается по словам", () => {
    expect(titleWordOverlap("Интерстеллар", "Интерстеллар")).toBe(1);
    expect(titleWordOverlap("Начало", "Совсем другой фильм")).toBe(0);
  });

  it("выбирает точное совпадение, а не похожее", () => {
    expect(pickWpartyMatch(hits, "Интерстеллар", 2014)?.id).toBe(258687);
  });

  it("год рядом с выпуском повышает шанс", () => {
    const two = [
      { id: 1, name: "Дюна", year: "1984" },
      { id: 2, name: "Дюна", year: "2021" },
    ];
    expect(pickWpartyMatch(two, "Дюна", 2021)?.id).toBe(2);
    expect(pickWpartyMatch(two, "Дюна", 1984)?.id).toBe(1);
  });

  it("без совпадения возвращает null", () => {
    expect(pickWpartyMatch(hits, "Что-то совсем другое", 2020)).toBeNull();
    expect(pickWpartyMatch([], "Дюна", 2021)).toBeNull();
  });
});
