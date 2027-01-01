import { describe, expect, it } from "vitest";
import {
  formatPlayerTime,
  parseRutubeMessage,
  rutubeMessage,
  steppedTime,
} from "./rutube-control";

describe("rutube-control", () => {
  it("собирает сообщение в формате плеера Rutube", () => {
    expect(JSON.parse(rutubeMessage("player:play"))).toEqual({
      type: "player:play",
      data: { playerId: "video_frame" },
    });
    expect(JSON.parse(rutubeMessage("player:setCurrentTime", { time: 12 }))).toEqual(
      {
        type: "player:setCurrentTime",
        data: { playerId: "video_frame", time: 12 },
      },
    );
  });

  it("разбирает только сообщения player:* и строки", () => {
    expect(parseRutubeMessage(null)).toBeNull();
    expect(parseRutubeMessage(42)).toBeNull();
    expect(parseRutubeMessage("не json")).toBeNull();
    expect(parseRutubeMessage(JSON.stringify({ type: "other", data: {} }))).toBeNull();
    expect(
      parseRutubeMessage(JSON.stringify({ type: "player:play", data: { a: 1 } })),
    ).toEqual({ type: "player:play", data: { a: 1 } });
    expect(parseRutubeMessage(JSON.stringify({ type: "player:pause" }))).toEqual({
      type: "player:pause",
      data: {},
    });
  });

  it("шагает время на ±5 секунд с зажимом в границы", () => {
    expect(steppedTime(30, 5, 100)).toBe(35);
    expect(steppedTime(30, -5, 100)).toBe(25);
    expect(steppedTime(2, -5, 100)).toBe(0);
    expect(steppedTime(99, 5, 100)).toBe(100);
    expect(steppedTime(NaN, 5, 100)).toBe(5);
    expect(steppedTime(30, 5, NaN)).toBe(35);
  });

  it("форматирует время", () => {
    expect(formatPlayerTime(65)).toBe("1:05");
    expect(formatPlayerTime(3725)).toBe("1:02:05");
    expect(formatPlayerTime(0)).toBe("0:00");
    expect(formatPlayerTime(-10)).toBe("0:00");
  });
});
