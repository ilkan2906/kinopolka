import { describe, expect, it } from "vitest";
import type { Movie } from "./types";
import {
  advanceEpisode,
  allEpisodesPatch,
  matchesSmartQuery,
  searchTranslit,
  seriesProgress,
  titlesEqual,
  totalEpisodes,
  watchedEpisodes,
} from "./utils";

describe("умный поиск", () => {
  it("переводит русские буквы в латиницу", () => {
    expect(searchTranslit("Дисней")).toBe("disney");
    expect(searchTranslit("Зелёная миля")).toBe("zelenaya milya");
  });

  it("находит тайтл в другой раскладке", () => {
    expect(matchesSmartQuery("Disney", "дисней")).toBe(true);
    expect(matchesSmartQuery("Зелёная миля", "зеленая миля")).toBe(true);
    expect(matchesSmartQuery("Зелёная миля", "зелёная")).toBe(true);
  });

  it("прощает опечатки", () => {
    expect(matchesSmartQuery("Интерстеллар", "интерстелар")).toBe(true);
  });

  it("не находит постороннее", () => {
    expect(matchesSmartQuery("Зелёная миля", "матрица")).toBe(false);
  });

  it("считает число словами и цифрой одним названием", () => {
    expect(titlesEqual("Король Лев 2", "Король Лев два")).toBe(true);
    expect(titlesEqual("Шрек 3", "Шрек третий")).toBe(true);
    expect(titlesEqual("Шрек", "Шрек 2")).toBe(false);
  });
});

describe("прогресс сериала", () => {
  const series = {
    status: "watching" as const,
    seasonsTotal: 2,
    seasonCurrent: 2,
    episodesTotal: 10,
    episodeCurrent: 4,
    seasonEpisodes: [
      { season: 1, episodes: 10 },
      { season: 2, episodes: 10 },
    ],
    trackEpisodes: true,
  };

  it("суммирует серии всех сезонов", () => {
    expect(totalEpisodes(series)).toBe(20);
  });

  it("считает просмотренное с учётом прошлых сезонов", () => {
    expect(watchedEpisodes(series)).toBe(14);
    expect(seriesProgress(series)).toBeCloseTo(70);
  });

  it("не двигает прогресс, пока хронометраж выключен", () => {
    expect(totalEpisodes({ ...series, trackEpisodes: false })).toBe(0);
    expect(seriesProgress({ ...series, trackEpisodes: false })).toBe(0);
  });

  it("следующая серия — внутри сезона", () => {
    expect(advanceEpisode(series)).toEqual({ episodeCurrent: 5 });
  });

  it("конец сезона переводит на следующий", () => {
    expect(
      advanceEpisode({ ...series, seasonCurrent: 1, episodeCurrent: 10 }),
    ).toEqual({
      seasonCurrent: 2,
      episodeCurrent: 1,
    });
  });

  it("после последней серии двигаться некуда", () => {
    expect(
      advanceEpisode({ ...series, seasonCurrent: 2, episodeCurrent: 10 }),
    ).toBeNull();
  });

  it("«Отметить всё» ставит последнюю серию последнего сезона", () => {
    expect(allEpisodesPatch(series)).toEqual({
      seasonCurrent: 2,
      episodeCurrent: 10,
    });
  });
});

describe("полностью просмотренный сериал", () => {
  it("даёт 100% независимо от счётчика серий", () => {
    const movie = {
      status: "watched",
      seasonsTotal: 1,
      seasonCurrent: 1,
      episodesTotal: 10,
      episodeCurrent: 0,
      seasonEpisodes: [],
      trackEpisodes: true,
    } as unknown as Pick<Movie, "status" | "seasonsTotal" | "seasonCurrent" | "episodesTotal" | "episodeCurrent" | "seasonEpisodes" | "trackEpisodes">;

    expect(seriesProgress(movie)).toBe(100);
  });
});
