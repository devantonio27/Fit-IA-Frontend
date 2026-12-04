import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Spec 03 (critérios 12–16) + spec 04 (R2/crit. 21): a página do dia, com dependências
// de servidor mockadas, renderiza o estado a partir da sessão cuja `date` é hoje no fuso do app.

const api = vi.hoisted(() => ({
  getWorkoutDay: vi.fn(),
  getHomeData: vi.fn(),
  getUserTrainData: vi.fn(),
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
    getSession: async () => ({ data: { user: { id: "u1", name: "Ana" } } }),
  },
}));
vi.mock("next/image", () => ({
  default: (props: { alt: string }) => <span data-alt={props.alt} />,
}));
vi.mock("@/app/_components/bottom-nav", () => ({ BottomNav: () => null }));
vi.mock("../_components/back-button", () => ({ BackButton: () => null }));
vi.mock("../_components/exercise-card", () => ({ ExerciseCard: () => null }));
vi.mock("../_components/start-workout-button", () => ({
  StartWorkoutButton: () => <button>Iniciar Treino</button>,
}));
vi.mock("../_components/complete-workout-button", () => ({
  CompleteWorkoutButton: ({ sessionId }: { sessionId: string }) => (
    <button data-session={sessionId}>Marcar como concluído</button>
  ),
}));

import WorkoutDayPage from "../page";

type Session = {
  id: string;
  workoutDayId: string;
  date: string;
  startedAt?: string;
  completedAt?: string;
};

function mockDay(sessions: Session[], weekDay = "MONDAY") {
  api.getWorkoutDay.mockResolvedValue({
    status: 200,
    data: {
      id: "d1",
      name: "Peito e Tríceps",
      isRest: false,
      weekDay,
      estimatedDurationInSeconds: 3600,
      exercises: [],
      sessions,
    },
  });
}

const sess = (id: string, date: string, completed = false): Session => ({
  id,
  workoutDayId: "d1",
  date,
  startedAt: date,
  completedAt: completed ? date : undefined,
});

async function renderAt(iso: string) {
  vi.setSystemTime(new Date(iso));
  const ui = await WorkoutDayPage({
    params: Promise.resolve({ id: "p1", dayId: "d1" }),
  });
  return render(ui);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  api.getHomeData.mockResolvedValue({
    status: 200,
    data: { activeWorkoutPlanId: "p1", workoutStreak: 0, consistencyByDay: {} },
  });
  api.getUserTrainData.mockResolvedValue({ status: 200, data: { age: 30 } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("WorkoutDayPage (spec 03)", () => {
  it("12: só sessão concluída de semana passada -> 'Iniciar Treino' e título = dia da semana", async () => {
    mockDay([sess("old", "2026-11-23", true)]);
    await renderAt("2026-11-30T15:00:00Z"); // segunda
    expect(screen.getByText("Iniciar Treino")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Segunda");
    expect(screen.queryByText("Concluído!")).not.toBeInTheDocument();
    expect(screen.queryByText("Marcar como concluído")).not.toBeInTheDocument();
  });

  it("13: sessão de hoje em andamento -> 'Marcar como concluído' (com o id da sessão de hoje) e 'Treino de Hoje'", async () => {
    mockDay([sess("today", "2026-11-30"), sess("old", "2026-11-23")]);
    await renderAt("2026-11-30T15:00:00Z");
    expect(screen.getByText("Marcar como concluído")).toHaveAttribute(
      "data-session",
      "today",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Treino de Hoje");
    expect(screen.queryByText("Iniciar Treino")).not.toBeInTheDocument();
  });

  it("14: sessão de hoje concluída -> 'Concluído!' desabilitado, sem Iniciar nem Marcar", async () => {
    mockDay([sess("today", "2026-11-30", true)]);
    await renderAt("2026-11-30T15:00:00Z");
    expect(screen.getByText("Concluído!")).toBeDisabled();
    expect(screen.queryByText("Iniciar Treino")).not.toBeInTheDocument();
    expect(screen.queryByText("Marcar como concluído")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Treino de Hoje");
  });

  it("15: só sessão abandonada de data anterior -> 'Iniciar Treino', não 'Marcar como concluído'", async () => {
    mockDay([sess("old", "2026-11-23")]);
    await renderAt("2026-11-30T15:00:00Z");
    expect(screen.getByText("Iniciar Treino")).toBeInTheDocument();
    expect(screen.queryByText("Marcar como concluído")).not.toBeInTheDocument();
  });

  it("16: 22:00 BRT (01:00Z do dia seguinte) com treino concluído às 21:30 -> continua 'Concluído!'", async () => {
    mockDay([sess("today", "2026-12-04", true)], "FRIDAY");
    await renderAt("2026-12-05T01:00:00Z");
    expect(screen.getByText("Concluído!")).toBeInTheDocument();
    expect(api.getHomeData).toHaveBeenCalledWith("2026-12-04");
  });

  it("borda: 00:10 BRT do dia seguinte -> sessão de ontem não conta (Iniciar Treino) — limitação aceita da spec", async () => {
    mockDay([sess("yesterday", "2026-12-04")], "FRIDAY");
    await renderAt("2026-12-05T03:10:00Z");
    expect(screen.getByText("Iniciar Treino")).toBeInTheDocument();
    expect(api.getHomeData).toHaveBeenCalledWith("2026-12-05");
  });

  it("borda: 21:00 BRT exato (00:00Z) ainda é o dia local", async () => {
    mockDay([sess("today", "2026-12-04")], "FRIDAY");
    await renderAt("2026-12-05T00:00:00Z");
    expect(screen.getByText("Marcar como concluído")).toBeInTheDocument();
  });
});
