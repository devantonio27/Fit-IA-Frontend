import { describe, expect, it } from "vitest";

import { getDayState } from "../_lib";

const HOJE = "2026-12-04";
const s = (id: string, date: string, completedAt?: string) => ({
  id,
  date,
  completedAt,
});

describe("getDayState (spec 03, critérios 12-15)", () => {
  it("12: só sessão concluída de semana passada -> não iniciado", () => {
    const r = getDayState([s("a", "2026-11-27", "2026-11-27")], HOJE);
    expect(r.state).toBe("not-started");
    expect(r.session).toBeUndefined();
  });

  it("13: sessão de hoje em andamento", () => {
    const r = getDayState([s("a", HOJE)], HOJE);
    expect(r.state).toBe("in-progress");
    expect(r.session?.id).toBe("a");
  });

  it("14: sessão de hoje concluída", () => {
    expect(getDayState([s("a", HOJE, HOJE)], HOJE).state).toBe("completed");
  });

  it("15: sessão abandonada de data anterior -> não iniciado", () => {
    expect(getDayState([s("a", "2026-11-27")], HOJE).state).toBe("not-started");
  });

  it("ignora sessões antigas quando há uma de hoje", () => {
    const r = getDayState(
      [s("old", "2026-11-27", "2026-11-27"), s("now", HOJE)],
      HOJE,
    );
    expect(r.state).toBe("in-progress");
    expect(r.session?.id).toBe("now");
  });

  it("sem sessões", () => {
    expect(getDayState([], HOJE).state).toBe("not-started");
  });
});
