import { describe, expect, it } from "vitest";
import {
  makeRoomCode,
  normalizeRoomCode,
  partyChannelName,
} from "./watch-party";

describe("комнаты совместного просмотра", () => {
  it("код комнаты состоит из 6 допустимых символов", () => {
    const code = makeRoomCode();
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it("два кода не совпадают", () => {
    expect(makeRoomCode()).not.toBe(makeRoomCode());
  });

  it("вытаскивает код из ссылки-приглашения", () => {
    expect(normalizeRoomCode("https://kinopolka.test/?party=QWE234")).toBe(
      "QWE234",
    );
    expect(normalizeRoomCode("http://localhost:3000/?party=abc-234&x=1")).toBe(
      "ABC234",
    );
    expect(normalizeRoomCode("https://kinopolka.test/")).toBe("");
  });

  it("не путает ссылку с кодом", () => {
    expect(normalizeRoomCode(" ab-cd ef ")).toBe("ABCDEF");
    expect(normalizeRoomCode("qwe234")).toBe("QWE234");
    expect(normalizeRoomCode("")).toBe("");
  });

  it("имя канала стабильно", () => {
    expect(partyChannelName("QWE234")).toBe("kinopolka-party:QWE234");
  });
});
