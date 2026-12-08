import { describe, expect, it } from "vitest";

import { today, todayString } from "../dates";

describe("dates (fuso do app)", () => {
  it("22:30 de sexta em São Paulo (01:30Z de sábado) ainda é sexta", () => {
    const now = new Date("2026-12-05T01:30:00Z");
    expect(todayString(now, "America/Sao_Paulo")).toBe("2026-12-04");
  });

  it("00:10 de sábado em São Paulo (03:10Z) já é sábado", () => {
    const now = new Date("2026-12-05T03:10:00Z");
    expect(todayString(now, "America/Sao_Paulo")).toBe("2026-12-05");
  });

  it("padrão é America/Sao_Paulo e não depende do TZ do processo", () => {
    const now = new Date("2026-12-05T01:30:00Z");
    expect(todayString(now)).toBe("2026-12-04");
  });

  it("respeita APP_TIMEZONE", () => {
    process.env.APP_TIMEZONE = "UTC";
    try {
      expect(todayString(new Date("2026-12-05T01:30:00Z"))).toBe("2026-12-05");
    } finally {
      delete process.env.APP_TIMEZONE;
    }
  });

  it("today() devolve dayjs de calendário (domingo = day 0)", () => {
    const d = today(new Date("2026-12-06T15:00:00Z"), "America/Sao_Paulo");
    expect(d.format("YYYY-MM-DD")).toBe("2026-12-06");
    expect(d.day()).toBe(0);
  });

  it("virada de ano", () => {
    expect(todayString(new Date("2027-01-01T01:00:00Z"))).toBe("2026-12-31");
  });
});
