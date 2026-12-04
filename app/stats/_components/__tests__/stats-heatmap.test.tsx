import { render } from "@testing-library/react";
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";

import { today as getToday } from "@/app/_lib/dates";
import { StatsHeatmap } from "../stats-heatmap";

// Spec 04 — critério 20: cada sessão aparece na célula da sua data local (domingo incluído).
// As células são renderizadas em ordem de calendário a partir da segunda que contém o
// 1º dia do range (início do mês de 2 meses atrás), 7 por semana (seg..dom).

function cellIndex(today: dayjs.Dayjs, date: string) {
  const start = today.subtract(2, "month").startOf("month");
  const firstMonday =
    start.day() === 0 ? start.subtract(6, "day") : start.subtract(start.day() - 1, "day");
  return dayjs(date).diff(firstMonday, "day");
}

const C = { workoutDayCompleted: true, workoutDayStarted: true };
const S = { workoutDayCompleted: false, workoutDayStarted: true };

describe("StatsHeatmap (spec 04, critério 20)", () => {
  it("pinta exatamente as células das datas devolvidas, incluindo domingos", () => {
    const today = dayjs("2026-12-04");
    const data = {
      "2026-11-29": C, // domingo
      "2026-12-06": C, // domingo (futuro na semana corrente)
      "2026-11-30": S, // segunda, só iniciado
      "2026-10-01": C, // 1º dia do range
    };
    const { container } = render(<StatsHeatmap consistencyByDay={data} today={today} />);
    const cells = Array.from(container.querySelectorAll("div.size-5"));

    expect(cells.length % 7).toBe(0);
    const painted = cells
      .map((el, i) => (el.classList.contains("bg-primary") ? i : -1))
      .filter((i) => i >= 0);
    expect(painted.sort((a, b) => a - b)).toEqual(
      ["2026-10-01", "2026-11-29", "2026-12-06"].map((d) => cellIndex(today, d)).sort((a, b) => a - b),
    );
    expect(cells[cellIndex(today, "2026-11-30")]).toHaveClass("bg-primary/20");
    // domingo está na 7ª linha (índice 6 da semana)
    expect(cellIndex(today, "2026-11-29") % 7).toBe(6);
  });

  it("mesma renderização quando `today` vem do helper às 22:30 BRT (UTC já é sábado)", () => {
    const t = getToday(new Date("2026-12-05T01:30:00Z"));
    expect(t.format("YYYY-MM-DD")).toBe("2026-12-04");
    const data = { "2026-12-04": C };
    const { container } = render(<StatsHeatmap consistencyByDay={data} today={t} />);
    const cells = Array.from(container.querySelectorAll("div.size-5"));
    expect(cells[cellIndex(t, "2026-12-04")]).toHaveClass("bg-primary");
  });

  it("virada de ano: hoje 31/12 cobre out..dez e a última semana vai até 03/01", () => {
    const today = dayjs("2026-12-31");
    const { container } = render(
      <StatsHeatmap consistencyByDay={{ "2027-01-03": C, "2026-12-31": C }} today={today} />,
    );
    const cells = Array.from(container.querySelectorAll("div.size-5"));
    expect(cells[cells.length - 1]).toHaveClass("bg-primary"); // dom 03/01
    expect(cells[cellIndex(today, "2026-12-31")]).toHaveClass("bg-primary");
  });
});
