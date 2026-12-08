// Lógica pura do chat com o Coach (F1 guardrails): janela de mensagens,
// leitura dos erros do `/ai` e mensagens amigáveis em PT-BR.

export const CHAT_MAX_MESSAGE_LENGTH = 1000;
export const CHAT_MAX_MESSAGES = 40;

export const CHAT_GENERIC_ERROR =
  "Não consegui falar com o Coach agora. Tente de novo em instantes.";
export const CHAT_INVALID_REQUEST_FALLBACK =
  "Não consegui processar essa mensagem. Tente enviar uma mensagem mais curta.";
export const CHAT_RATE_LIMIT_MINUTE_FALLBACK =
  "Opa, foram muitas mensagens seguidas! Respira um pouquinho e tenta de novo em um minuto.";
export const CHAT_RATE_LIMIT_DAY_FALLBACK =
  "Você chegou ao limite de conversas com o Coach por hoje. Amanhã a gente continua! Seus treinos seguem disponíveis normalmente.";

/**
 * Janela deslizante: últimas `max` mensagens, começando sempre por uma
 * mensagem `user` (descarta `assistant` iniciais). O histórico da tela não muda.
 */
export function windowMessages<T extends { role: string }>(
  messages: T[],
  max: number = CHAT_MAX_MESSAGES,
): T[] {
  const tail = messages.length > max ? messages.slice(-max) : messages;
  const firstUser = tail.findIndex((m) => m.role === "user");
  return firstUser <= 0 ? tail : tail.slice(firstUser);
}

/** Lê o header `Retry-After` (segundos). Devolve null se ausente ou inválido. */
export function parseRetryAfter(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const seconds = Number(trimmed);
  return seconds > 0 ? seconds : null;
}

/** Erro HTTP do `/ai` com status, `code` e `error` do body (quando existirem). */
export class ChatApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly serverMessage: string | null;
  readonly retryAfterSeconds: number | null;

  constructor(init: {
    status: number;
    code?: string | null;
    serverMessage?: string | null;
    retryAfterSeconds?: number | null;
  }) {
    super(init.serverMessage ?? `Chat API error ${init.status}`);
    this.name = "ChatApiError";
    this.status = init.status;
    this.code = init.code ?? null;
    this.serverMessage = init.serverMessage ?? null;
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
  }
}

/** Monta um ChatApiError a partir de uma Response não-OK (body JSON opcional). */
export async function chatApiErrorFromResponse(
  response: Response,
): Promise<ChatApiError> {
  let code: string | null = null;
  let serverMessage: string | null = null;
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object") {
      const { error, code: c } = body as { error?: unknown; code?: unknown };
      if (typeof error === "string" && error.trim()) serverMessage = error;
      if (typeof c === "string") code = c;
    }
  } catch {
    // corpo vazio ou não-JSON (ex.: 503 do Render): segue sem detalhes
  }
  return new ChatApiError({
    status: response.status,
    code,
    serverMessage,
    retryAfterSeconds: parseRetryAfter(response.headers.get("Retry-After")),
  });
}

/** `fetch` do transport: transforma respostas não-OK em ChatApiError. */
export const chatFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (!response.ok) throw await chatApiErrorFromResponse(response);
  return response;
};

/**
 * Mensagem amigável para o aviso do chat. 400/429 usam o texto do servidor
 * (com fallback por `code`/status, para funcionar com a API sem os códigos);
 * qualquer outra coisa (500, 401, rede) vira a mensagem genérica.
 */
export function getChatErrorMessage(error: unknown): string {
  if (!(error instanceof ChatApiError)) return CHAT_GENERIC_ERROR;

  if (error.status === 429) {
    return (
      error.serverMessage ??
      (error.code === "CHAT_RATE_LIMIT_DAY"
        ? CHAT_RATE_LIMIT_DAY_FALLBACK
        : CHAT_RATE_LIMIT_MINUTE_FALLBACK)
    );
  }
  if (error.status === 400) {
    return error.serverMessage ?? CHAT_INVALID_REQUEST_FALLBACK;
  }
  if (error.status === 413) return CHAT_INVALID_REQUEST_FALLBACK;
  return CHAT_GENERIC_ERROR;
}
