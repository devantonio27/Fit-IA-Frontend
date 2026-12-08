import { render, screen } from "@testing-library/react";
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";

import { ConsistencyTracker } from "../consistency-tracker";

describe("ConsistencyTracker (fumaça)", () => {
  // Quarta-feira, 2026-12-02 -> semana exibida: seg 30/11 .. dom 06/12
  const today = dayjs("2026-12-02");

  it("renderiza 7 dias com as iniciais de segunda a domingo", () => {
    render(<ConsistencyTracker consistencyByDay={{}} today={today} />);

    const labels = screen.getAllByText(/^[STQD]$/).map((el) => el.textContent);
    expect(labels).toEqual(["S", "T", "Q", "Q", "S", "S", "D"]);
  });

  it("pinta o dia concluído, o dia iniciado e destaca o dia de hoje", () => {
    const { container } = render(
      <ConsistencyTracker
        today={today}
        consistencyByDay={{
          "2026-11-30": { workoutDayCompleted: true, workoutDayStarted: true },
          "2026-12-01": { workoutDayCompleted: false, workoutDayStarted: true },
        }}
      />,
    );

    const squares = Array.from(container.querySelectorAll("div.size-5"));
    expect(squares).toHaveLength(7);
    expect(squares[0]).toHaveClass("bg-primary"); // seg: concluído
    expect(squares[1]).toHaveClass("bg-primary/20"); // ter: iniciado
    expect(squares[2]).toHaveClass("border-primary"); // qua: hoje
    expect(squares[3]).toHaveClass("border-border"); // qui: vazio
  });
  it("19: hoje domingo -> semana seg..dom, último quadrado é hoje e concluído", () => {
    // domingo 2026-12-06
    const { container } = render(
      <ConsistencyTracker
        today={dayjs("2026-12-06")}
        consistencyByDay={{
          "2026-12-06": { workoutDayCompleted: true, workoutDayStarted: true },
        }}
      />,
    );
    const squares = Array.from(container.querySelectorAll("div.size-5"));
    expect(squares).toHaveLength(7);
    expect(squares[6]).toHaveClass("bg-primary");
    expect(squares[0]).not.toHaveClass("bg-primary");
  });
});
