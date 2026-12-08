import { describe, expect, it } from "vitest";

import {
  CHAT_GENERIC_ERROR,
  CHAT_INVALID_REQUEST_FALLBACK,
  CHAT_RATE_LIMIT_DAY_FALLBACK,
  CHAT_RATE_LIMIT_MINUTE_FALLBACK,
  ChatApiError,
  chatApiErrorFromResponse,
  getChatErrorMessage,
  parseRetryAfter,
  windowMessages,
} from "../chat-guardrails";

const conversation = (n: number, firstRole: "user" | "assistant" = "user") =>
  Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    role: (i % 2 === 0) === (firstRole === "user") ? "user" : "assistant",
  }));

describe("windowMessages", () => {
  it("mantém conversas curtas intactas", () => {
    const msgs = conversation(5);
    expect(windowMessages(msgs)).toEqual(msgs);
  });

  it("limita a 40 mensagens, começando por user e terminando na última", () => {
    const msgs = conversation(51); // índices 0..50, última é user
    const result = windowMessages(msgs);
    expect(result.length).toBeLessThanOrEqual(40);
    expect(result[0].role).toBe("user");
    expect(result[result.length - 1]).toBe(msgs[50]);
  });

  it("descarta assistant inicial quando o corte cai nele", () => {
    const msgs = conversation(50); // user..assistant; últimas 40 começam em índice 10 (user)
    const odd = conversation(51).slice(1); // começa em assistant, 50 itens
    const result = windowMessages(odd);
    expect(result[0].role).toBe("user");
    expect(result.length).toBe(39);
    expect(windowMessages(msgs)[0].role).toBe("user");
  });

  it("não altera o array original", () => {
    const msgs = conversation(60);
    windowMessages(msgs);
    expect(msgs).toHaveLength(60);
  });
});

describe("parseRetryAfter", () => {
  it("lê segundos", () => expect(parseRetryAfter("42")).toBe(42));
  it("ignora ausente, zero e inválido", () => {
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("0")).toBeNull();
    expect(parseRetryAfter("abc")).toBeNull();
    expect(parseRetryAfter("-5")).toBeNull();
  });
});

describe("chatApiErrorFromResponse", () => {
  it("lê status, code, error e Retry-After", async () => {
    const res = new Response(
      JSON.stringify({ error: "Calma!", code: "CHAT_RATE_LIMIT_MINUTE" }),
      { status: 429, headers: { "Retry-After": "30" } },
    );
    const err = await chatApiErrorFromResponse(res);
    expect(err.status).toBe(429);
    expect(err.code).toBe("CHAT_RATE_LIMIT_MINUTE");
    expect(err.serverMessage).toBe("Calma!");
    expect(err.retryAfterSeconds).toBe(30);
  });

  it("tolera body não-JSON", async () => {
    const err = await chatApiErrorFromResponse(
      new Response("Service Unavailable", { status: 503 }),
    );
    expect(err.status).toBe(503);
    expect(err.serverMessage).toBeNull();
    expect(err.code).toBeNull();
  });
});

describe("getChatErrorMessage", () => {
  it("429 usa o texto do servidor", () => {
    const e = new ChatApiError({ status: 429, serverMessage: "Texto da API" });
    expect(getChatErrorMessage(e)).toBe("Texto da API");
  });

  it("429 sem texto cai no fallback por code", () => {
    expect(
      getChatErrorMessage(new ChatApiError({ status: 429, code: "CHAT_RATE_LIMIT_DAY" })),
    ).toBe(CHAT_RATE_LIMIT_DAY_FALLBACK);
    expect(getChatErrorMessage(new ChatApiError({ status: 429 }))).toBe(
      CHAT_RATE_LIMIT_MINUTE_FALLBACK,
    );
  });

  it("400 usa texto do servidor ou fallback; 413 usa fallback", () => {
    expect(
      getChatErrorMessage(new ChatApiError({ status: 400, serverMessage: "Ruim" })),
    ).toBe("Ruim");
    expect(getChatErrorMessage(new ChatApiError({ status: 400 }))).toBe(
      CHAT_INVALID_REQUEST_FALLBACK,
    );
    expect(
      getChatErrorMessage(new ChatApiError({ status: 413, serverMessage: "Payload Too Large" })),
    ).toBe(CHAT_INVALID_REQUEST_FALLBACK);
  });

  it("500, 401, rede e erros desconhecidos viram a mensagem genérica", () => {
    expect(
      getChatErrorMessage(new ChatApiError({ status: 500, serverMessage: "Internal Server Error" })),
    ).toBe(CHAT_GENERIC_ERROR);
    expect(
      getChatErrorMessage(new ChatApiError({ status: 401, serverMessage: "Unauthorized" })),
    ).toBe(CHAT_GENERIC_ERROR);
    expect(getChatErrorMessage(new TypeError("Failed to fetch"))).toBe(CHAT_GENERIC_ERROR);
    expect(getChatErrorMessage(undefined)).toBe(CHAT_GENERIC_ERROR);
  });
});
