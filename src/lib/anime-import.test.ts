import { describe, expect, it } from "vitest";
import {
  anixartStatus,
  parseAnimeText,
  parseAnixartJson,
  parseProfileId,
} from "./anime-import";

describe("импорт аниме", () => {
  it("понимает числовые статусы Anixart", () => {
    expect(anixartStatus(1)).toBe("watching");
    expect(anixartStatus(2)).toBe("watched");
    expect(anixartStatus(3)).toBe("postponed");
    expect(anixartStatus(4)).toBe("dropped");
    expect(anixartStatus(5)).toBe("want");
    expect(anixartStatus("ерунда")).toBe("want");
  });

  it("понимает текстовые статусы", () => {
    expect(anixartStatus("Просмотрено")).toBe("watched");
    expect(anixartStatus("смотрю")).toBe("watching");
    expect(anixartStatus("отложено")).toBe("postponed");
    expect(anixartStatus("брошено")).toBe("dropped");
    expect(anixartStatus("в планах")).toBe("want");
  });

  it("достаёт id из ссылки на профиль", () => {
    expect(parseProfileId("https://anixart.tv/profile/12345")).toBe("12345");
    expect(parseProfileId("12345")).toBe("12345");
    expect(parseProfileId("anixart.tv/profile/777/")).toBe("777");
    expect(parseProfileId("нет цифр")).toBeNull();
  });

  it("разбирает JSON Anixart с вложенным release", () => {
    const entries = parseAnixartJson({
      list: [
        {
          status: 2,
          score: 9,
          release: {
            russian_name: "Атака титанов",
            original_name: "Shingeki no Kyojin",
            year: 2013,
            episodes_total: 25,
          },
        },
        {
          status: 1,
          release: { name: "Ковбой Бибоп", year: 1998 },
        },
      ],
    });

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      title: "Атака титанов",
      originalTitle: "Shingeki no Kyojin",
      year: 2013,
      episodes: 25,
      status: "watched",
      rating: 9,
    });
    expect(entries[1].status).toBe("watching");
  });

  it("разбирает массив без обёртки", () => {
    const entries = parseAnixartJson([
      { title: "Наруто", status: "completed" },
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe("watched");
  });

  it("разбирает текст «Название; статус; оценка»", () => {
    const entries = parseAnimeText(`
      Атака титанов; просмотрено; 9
      Ковбой Бибоп — смотрю
      Ванпанчмен (2015) ; в планах
    `);
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({ title: "Атака титанов", status: "watched", rating: 9 });
    expect(entries[1].status).toBe("watching");
    expect(entries[2]).toMatchObject({ title: "Ванпанчмен", year: 2015, status: "want" });
  });

  it("не дублирует одинаковые названия", () => {
    const entries = parseAnimeText("Наруто\nнаруто\nНаруто");
    expect(entries).toHaveLength(1);
  });

  it("пропускает пустые строки и мусор", () => {
    expect(parseAnimeText("\n\n  \n- \n")).toHaveLength(0);
  });
});
