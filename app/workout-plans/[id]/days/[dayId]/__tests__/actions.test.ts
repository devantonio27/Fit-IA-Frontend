import { afterEach, describe, expect, it, vi } from "vitest";

// Spec 03 R11 / critério 17: "Iniciar" que recebe 409 não vira erro; a página é revalidada.

const api = vi.hoisted(() => ({
  startWorkoutSession: vi.fn(),
  updateWorkoutSession: vi.fn(),
}));
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));

vi.mock("@/app/_lib/api/fetch-generated", () => api);
vi.mock("next/cache", () => cache);

import { completeWorkoutAction, startWorkoutAction } from "../_actions";

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("startWorkoutAction", () => {
  it("201 -> revalida a página do dia", async () => {
    api.startWorkoutSession.mockResolvedValue({
      status: 201,
      data: { userWorkoutSessionId: "s1" },
    });
    await expect(startWorkoutAction("p1", "d1")).resolves.toBeUndefined();
    expect(api.startWorkoutSession).toHaveBeenCalledWith("p1", "d1");
    expect(cache.revalidatePath).toHaveBeenCalledWith("/workout-plans/p1/days/d1");
  });

  it("17: 409 SESSION_ALREADY_STARTED_ERROR (outra aba) -> não lança e revalida", async () => {
    api.startWorkoutSession.mockResolvedValue({
      status: 409,
      data: { error: "x", code: "SESSION_ALREADY_STARTED_ERROR" },
    });
    await expect(startWorkoutAction("p1", "d1")).resolves.toBeUndefined();
    expect(cache.revalidatePath).toHaveBeenCalledWith("/workout-plans/p1/days/d1");
  });
});

describe("completeWorkoutAction", () => {
  it("envia completedAt = agora (ISO) para a sessão indicada e revalida", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-05T01:00:00Z") });
    api.updateWorkoutSession.mockResolvedValue({ status: 200, data: {} });
    await completeWorkoutAction("p1", "d1", "s1");
    expect(api.updateWorkoutSession).toHaveBeenCalledWith("p1", "d1", "s1", {
      completedAt: "2026-12-05T01:00:00.000Z",
    });
    expect(cache.revalidatePath).toHaveBeenCalledWith("/workout-plans/p1/days/d1");
  });
});
