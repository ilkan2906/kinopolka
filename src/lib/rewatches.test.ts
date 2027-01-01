import { describe, expect, it } from "vitest";
import {
  addRewatch,
  normalizeRewatches,
  rawRewatches,
  removeRewatch,
  updateRewatch,
} from "./rewatches";

describe("rewatches", () => {
  it("сырой список чистит мусор, но оставляет пустые строки для ввода", () => {
    expect(rawRewatches(null)).toEqual([]);
    expect(rawRewatches("abc")).toEqual([]);
    expect(
      rawRewatches([
        { startDate: "2026-03-01", endDate: "2026-03-02" },
        { startDate: "", endDate: "" },
        null,
        42,
      ]),
    ).toEqual([
      { startDate: "2026-03-01", endDate: "2026-03-02" },
      { startDate: "", endDate: "" },
    ]);
  });

  it("нормализованный список отбрасывает пустые записи", () => {
    expect(
      normalizeRewatches([
        { startDate: "2026-03-01", endDate: "2026-03-02" },
        { startDate: "", endDate: "" },
        { startDate: "2026-05-01" },
      ]),
    ).toEqual([
      { startDate: "2026-03-01", endDate: "2026-03-02" },
      { startDate: "2026-05-01", endDate: "" },
    ]);
  });

  it("добавляет новый пересмотр в конец", () => {
    const first = { startDate: "2026-03-01", endDate: "2026-03-02" };
    const next = addRewatch([first]);
    expect(next).toEqual([first, { startDate: "", endDate: "" }]);
  });

  it("меняет даты конкретного пересмотра, включая только что добавленный", () => {
    let list = addRewatch([{ startDate: "2026-03-01", endDate: "2026-03-02" }]);
    list = updateRewatch(list, 1, { startDate: "2026-05-01" });
    list = updateRewatch(list, 1, { endDate: "2026-05-03" });
    expect(list).toEqual([
      { startDate: "2026-03-01", endDate: "2026-03-02" },
      { startDate: "2026-05-01", endDate: "2026-05-03" },
    ]);
  });

  it("удаляет пересмотр по индексу", () => {
    const list = [
      { startDate: "2026-03-01", endDate: "2026-03-02" },
      { startDate: "2026-05-01", endDate: "2026-05-03" },
    ];
    expect(removeRewatch(list, 0)).toEqual([
      { startDate: "2026-05-01", endDate: "2026-05-03" },
    ]);
    expect(removeRewatch(list, 5)).toHaveLength(2);
  });
});
