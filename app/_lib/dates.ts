import dayjs from "dayjs";

/**
 * Fuso do app (spec 04). Único ponto de verdade no front: nada de `dayjs()` /
 * `new Date()` puros em Server Components, pois o servidor (Render) roda em UTC.
 * Configurável por env `APP_TIMEZONE` (somente servidor); padrão America/Sao_Paulo.
 */
export const DEFAULT_APP_TIMEZONE = "America/Sao_Paulo";

export function getAppTimezone(): string {
  return process.env.APP_TIMEZONE || DEFAULT_APP_TIMEZONE;
}

/** Data local (YYYY-MM-DD) do instante `now` no fuso do app. */
export function todayString(
  now: Date = new Date(),
  timeZone: string = getAppTimezone(),
): string {
  // locale en-CA formata como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * "Hoje" no fuso do app como dayjs à meia-noite (calendário puro). A aritmética
 * de datas (add/subtract/startOf) independe do TZ do processo.
 */
export function today(now?: Date, timeZone?: string): dayjs.Dayjs {
  return dayjs(todayString(now, timeZone));
}
