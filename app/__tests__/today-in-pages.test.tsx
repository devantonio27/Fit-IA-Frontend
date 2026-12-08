import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Spec 04 — critérios 17, 18 e 21: Server Components usam "hoje" no fuso do app
// (America/Sao_Paulo), não o relógio/fuso do processo. Rode também com TZ=UTC.

const api = vi.hoisted(() => ({
  getHomeData: vi.fn(),
  getUserTrainData: vi.fn(),
  getStats: vi.fn(),
  getWorkoutPlan: vi.fn(),
}));

vi.mock("@/app/_lib/api/fetch-generated", () => api);
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/app/_lib/auth-client", () => ({
  authClient: {
    getSession: async () => ({ data: { user: { id: "u1", name: "Ana Souza" } } }),
  },
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/app/_components/bottom-nav", () => ({ BottomNav: () => null }));
vi.mock("@/app/_components/chat-open-button", () => ({ ChatOpenButton: () => null }));

import HomePage from "../page";
import StatsPage from "../stats/page";
import WorkoutPlanPage from "../workout-plans/[id]/page";

const WEEK_KEYS = [
  "2026-11-30",
  "2026-12-01",
  "2026-12-02",
  "2026-12-03",
  "2026-12-04",
  "2026-12-05",
  "2026-12-06",
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  api.getUserTrainData.mockResolvedValue({ status: 200, data: { age: 30 } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

function homeData(consistency: Record<string, { workoutDayCompleted: boolean; workoutDayStarted: boolean }> = {}) {
  return {
    status: 200,
    data: {
      activeWorkoutPlanId: "p1",
      workoutStreak: 4,
      consistencyByDay: Object.fromEntries(
        WEEK_KEYS.map((k) => [k, consistency[k] ?? { workoutDayCompleted: false, workoutDayStarted: false }]),
      ),
      todayWorkoutDay: {
        workoutPlanId: "p1",
        id: "fri",
        name: "Treino de Sexta",
        isRest: false,
        weekDay: "FRIDAY",
        estimatedDurationInSeconds: 3600,
        exercisesCount: 5,
      },
    },
  };
}

describe("Home (spec 04)", () => {
  it("17/21: 22:30 de sexta em SP (sábado em UTC) -> pede a home de sexta e destaca sexta como hoje", async () => {
    vi.setSystemTime(new Date("2026-12-05T01:30:00Z"));
    api.getHomeData.mockResolvedValue(homeData());
    const { container } = render(await HomePage());

    expect(api.getHomeData).toHaveBeenCalledWith("2026-12-04");
    expect(screen.getByText("Treino de Sexta")).toBeInTheDocument();
    const squares = Array.from(container.querySelectorAll("div.size-5"));
    expect(squares).toHaveLength(7);
    expect(squares[4]).toHaveClass("border-primary"); // sexta = hoje
    expect(squares[5]).not.toHaveClass("border-primary"); // sábado não
  });

  it("18: treino concluído hoje às 22:00 BRT -> quadrado de hoje (sexta) concluído, não o de amanhã", async () => {
    vi.setSystemTime(new Date("2026-12-05T01:10:00Z"));
    api.getHomeData.mockResolvedValue(
      homeData({ "2026-12-04": { workoutDayCompleted: true, workoutDayStarted: true } }),
    );
    const { container } = render(await HomePage());
    const squares = Array.from(container.querySelectorAll("div.size-5"));
    expect(squares[4]).toHaveClass("bg-primary");
    expect(squares[5]).not.toHaveClass("bg-primary");
    expect(screen.getByText("4")).toBeInTheDocument(); // streak
  });

  it("borda: 00:10 BRT de sábado -> pede a home de sábado", async () => {
    vi.setSystemTime(new Date("2026-12-05T03:10:00Z"));
    api.getHomeData.mockResolvedValue(homeData());
    await HomePage();
    expect(api.getHomeData).toHaveBeenCalledWith("2026-12-05");
  });
});

describe("Stats (spec 04, R6/critério 21)", () => {
  it("30/11 22:00 BRT (01/12 UTC) -> from/to calculados a partir de novembro, não dezembro", async () => {
    vi.setSystemTime(new Date("2026-12-01T01:00:00Z"));
    api.getHomeData.mockResolvedValue(homeData());
    api.getStats.mockResolvedValue({
      status: 200,
      data: {
        workoutStreak: 0,
        consistencyByDay: {},
        completedWorkoutsCount: 0,
        conclusionRate: 0,
        totalTimeInSeconds: 0,
      },
    });
    await StatsPage();
    expect(api.getStats).toHaveBeenCalledWith({ from: "2026-09-01", to: "2026-11-30" });
    expect(api.getHomeData).toHaveBeenCalledWith("2026-11-30");
  });

  it("31/12 22:00 BRT (01/01/2027 UTC) -> to = 2026-12-31", async () => {
    vi.setSystemTime(new Date("2027-01-01T01:00:00Z"));
    api.getHomeData.mockResolvedValue(homeData());
    api.getStats.mockResolvedValue({
      status: 200,
      data: {
        workoutStreak: 0,
        consistencyByDay: {},
        completedWorkoutsCount: 0,
        conclusionRate: 0,
        totalTimeInSeconds: 0,
      },
    });
    await StatsPage();
    expect(api.getStats).toHaveBeenCalledWith({ from: "2026-10-01", to: "2026-12-31" });
  });
});

describe("Plano e BottomNav (critério 21)", () => {
  it("página do plano pede a home com a data de SP às 22:30 de sexta", async () => {
    vi.setSystemTime(new Date("2026-12-05T01:30:00Z"));
    api.getHomeData.mockResolvedValue(homeData());
    api.getWorkoutPlan.mockResolvedValue({
      status: 200,
      data: { id: "p1", name: "Plano", workoutDays: [] },
    });
    await WorkoutPlanPage({ params: Promise.resolve({ id: "p1" }) });
    expect(api.getHomeData).toHaveBeenCalledWith("2026-12-04");
  });

  it("BottomNav pede a home com a data de SP às 22:30 de sexta", async () => {
    vi.setSystemTime(new Date("2026-12-05T01:30:00Z"));
    api.getHomeData.mockResolvedValue(homeData());
    const { BottomNav } = await vi.importActual<typeof import("../_components/bottom-nav")>(
      "../_components/bottom-nav",
    );
    await BottomNav({});
    expect(api.getHomeData).toHaveBeenCalledWith("2026-12-04");
  });
});
