export type DaySessionState = "not-started" | "in-progress" | "completed";

interface SessionLike {
  id: string;
  date: string;
  completedAt?: string | null;
}

/**
 * Estado do dia do plano (spec 03 R9/R10): olha apenas a sessão cuja data
 * é hoje (fuso do app). Sessões de outras datas não influenciam.
 */
export function getDayState<T extends SessionLike>(
  sessions: T[],
  todayDate: string,
): { state: DaySessionState; session: T | undefined } {
  const session = sessions.find((s) => s.date === todayDate);
  if (!session) return { state: "not-started", session: undefined };
  return { state: session.completedAt ? "completed" : "in-progress", session };
}
