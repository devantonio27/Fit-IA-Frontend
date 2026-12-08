import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Spec 11 (Guardrails do Coach), critérios 37–43: componente <Chat /> real, com o
// useChat + DefaultChatTransport de verdade e só o `fetch` global mockado.

vi.mock("streamdown", () => ({
  Streamdown: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("streamdown/styles.css", () => ({}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { Chat } from "../chat";

const GENERIC = "Não consegui falar com o Coach agora. Tente de novo em instantes.";
const MSG_400 = "Não consegui processar essa mensagem. Tente enviar uma mensagem mais curta.";
const MSG_429_MIN =
  "Opa, foram muitas mensagens seguidas! Respira um pouquinho e tenta de novo em um minuto.";
const MSG_429_DAY =
  "Você chegou ao limite de conversas com o Coach por hoje. Amanhã a gente continua! Seus treinos seguem disponíveis normalmente.";

type SentMessage = { role: string; parts: Array<{ type: string; text?: string }> };

/** Resposta de sucesso no formato UI message stream (SSE) do AI SDK. */
function okResponse(reply: string) {
  const events = [
    { type: "start" },
    { type: "start-step" },
    { type: "text-start", id: "t" },
    { type: "text-delta", id: "t", delta: reply },
    { type: "text-end", id: "t" },
    { type: "finish-step" },
    { type: "finish" },
  ];
  const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream",
      "x-vercel-ai-ui-message-stream": "v1",
    },
  });
}

function errorResponse(status: number, body?: object, headers: Record<string, string> = {}) {
  return new Response(body ? JSON.stringify(body) : "", {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

const fetchMock = vi.fn<typeof fetch>();

/** Mensagens enviadas no request de índice `i` (body JSON do transport). */
function sentMessages(i: number): SentMessage[] {
  const init = fetchMock.mock.calls[i][1] as RequestInit;
  return JSON.parse(init.body as string).messages;
}
const textOf = (m: SentMessage) =>
  m.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

function renderChat(props: { embedded?: boolean; initialMessage?: string } = {}) {
  return render(
    <NuqsTestingAdapter searchParams={props.embedded ? "" : "?chat_open=true"}>
      <Chat {...props} />
    </NuqsTestingAdapter>,
  );
}

const input = () => screen.getByPlaceholderText("Digite sua mensagem") as HTMLInputElement;
const submitButton = () => input().closest("form")!.querySelector('button[type="submit"]')!;

async function send(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.clear(input());
  await user.type(input(), text);
  await user.click(submitButton());
}

/** Bolhas de mensagem do usuário na conversa (não inclui o valor do campo). */
const userBubbles = () =>
  Array.from(document.querySelectorAll("p.text-primary-foreground")).map((p) => p.textContent);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  // jsdom não implementa scrollIntoView (usado para rolar até o fim da conversa)
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("<Chat /> — campo limitado a 1.000 caracteres (critério 37)", () => {
  it("o campo tem maxLength 1000 e um texto colado de 5.000 caracteres é cortado em 1.000", async () => {
    const user = userEvent.setup();
    renderChat();
    expect(input()).toHaveAttribute("maxLength", "1000");
    await user.click(input());
    await user.paste("a".repeat(5000));
    expect(input().value).toHaveLength(1000);
  });

  it("mesmo burlando o maxLength (1.001 caracteres no campo), o formulário não envia nada à API", async () => {
    renderChat();
    fireEvent.change(input(), { target: { value: "b".repeat(1001) } });
    fireEvent.submit(input().closest("form")!);
    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("com exatamente 1.000 caracteres, a mensagem é enviada inteira", async () => {
    fetchMock.mockResolvedValueOnce(okResponse("ok"));
    renderChat();
    fireEvent.change(input(), { target: { value: "c".repeat(1000) } });
    fireEvent.submit(input().closest("form")!);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(textOf(sentMessages(0).at(-1)!)).toBe("c".repeat(1000));
  });
});

describe("<Chat /> — janela de 40 mensagens (critério 38)", () => {
  it("com 50 mensagens na tela, o request leva no máximo 40, começa por user, termina na nova e a tela mantém tudo", async () => {
    const user = userEvent.setup();
    let n = 0;
    fetchMock.mockImplementation(async () => okResponse(`resposta ${++n}`));
    renderChat();

    for (let i = 1; i <= 25; i++) {
      await send(user, `pergunta ${i}`);
      await screen.findByText(`resposta ${i}`);
    }
    // 50 mensagens na tela (25 user + 25 assistant)
    expect(userBubbles()).toHaveLength(25);

    await send(user, "pergunta nova");
    await screen.findByText("resposta 26");

    const sent = sentMessages(25);
    expect(sent.length).toBeLessThanOrEqual(40);
    expect(sent[0].role).toBe("user");
    expect(sent.at(-1)!.role).toBe("user");
    expect(textOf(sent.at(-1)!)).toBe("pergunta nova");
    expect(sent.some((m) => textOf(m) === "pergunta 1")).toBe(false);
    // histórico completo continua visível
    expect(screen.getByText("pergunta 1")).toBeInTheDocument();
    expect(screen.getByText("resposta 1")).toBeInTheDocument();
    expect(userBubbles()).toHaveLength(26);
  }, 30_000);
});

describe("<Chat /> — erros do /ai (critérios 39–42)", () => {
  it("39: 429 mostra o `error` do body num aviso (role=alert), remove a mensagem, devolve o texto ao campo e libera o botão", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      errorResponse(429, { error: MSG_429_MIN, code: "CHAT_RATE_LIMIT_MINUTE" }, { "Retry-After": "42" }),
    );
    renderChat();
    await send(user, "quero treinar perna");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(MSG_429_MIN);
    await waitFor(() => expect(input().value).toBe("quero treinar perna"));
    expect(userBubbles()).toEqual([]);
    expect(screen.queryByText("quero treinar perna")).not.toBeInTheDocument();
    expect(submitButton()).not.toBeDisabled();
  });

  it("39: 429 do limite diário mostra a mensagem do dia (não é fala do Coach)", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      errorResponse(429, { error: MSG_429_DAY, code: "CHAT_RATE_LIMIT_DAY" }, { "Retry-After": "3600" }),
    );
    renderChat();
    await send(user, "oi");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(MSG_429_DAY);
    expect(within(alert).queryByText("Coach AI")).not.toBeInTheDocument();
  });

  it("40: 400 mostra a mensagem do 400; o envio seguinte não leva a mensagem que falhou e o aviso some (42)", async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(errorResponse(400, { error: MSG_400, code: "INVALID_CHAT_REQUEST" }))
      .mockResolvedValueOnce(okResponse("tudo certo"));
    renderChat();
    await send(user, "mensagem que falha");

    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_400);
    await waitFor(() => expect(input().value).toBe("mensagem que falha"));
    expect(userBubbles()).toEqual([]);
    expect(submitButton()).not.toBeDisabled();

    await send(user, "mensagem nova");
    await screen.findByText("tudo certo");

    const second = sentMessages(1);
    expect(second.map(textOf)).toEqual(["mensagem nova"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(userBubbles()).toEqual(["mensagem nova"]);
  });

  it("40: reenviar o texto devolvido ao campo manda a mensagem uma única vez", async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(errorResponse(429, { error: MSG_429_MIN, code: "CHAT_RATE_LIMIT_MINUTE" }))
      .mockResolvedValueOnce(okResponse("voltei"));
    renderChat();
    await send(user, "de novo");
    await screen.findByRole("alert");
    await waitFor(() => expect(input().value).toBe("de novo"));
    await user.click(submitButton());
    await screen.findByText("voltei");
    expect(sentMessages(1).map(textOf)).toEqual(["de novo"]);
  });

  it.each([
    ["500", () => Promise.resolve(errorResponse(500, { error: "Internal Server Error" }))],
    ["503 sem corpo (API acordando)", () => Promise.resolve(errorResponse(503))],
    ["falha de rede", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("41: %s mostra a mensagem genérica e devolve o texto ao campo", async (_n, impl) => {
    const user = userEvent.setup();
    fetchMock.mockImplementationOnce(impl);
    renderChat();
    await send(user, "oi coach");
    expect(await screen.findByRole("alert")).toHaveTextContent(GENERIC);
    await waitFor(() => expect(input().value).toBe("oi coach"));
    expect(userBubbles()).toEqual([]);
    expect(submitButton()).not.toBeDisabled();
  });

  it("42: depois de um erro, um envio com sucesso faz o aviso sumir e mantém a conversa anterior", async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(okResponse("primeira resposta"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(okResponse("segunda resposta"));
    renderChat();
    await send(user, "primeira");
    await screen.findByText("primeira resposta");
    await send(user, "segunda");
    await screen.findByRole("alert");
    await waitFor(() => expect(input().value).toBe("segunda"));
    expect(userBubbles()).toEqual(["primeira"]);

    await user.click(submitButton());
    await screen.findByText("segunda resposta");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(userBubbles()).toEqual(["primeira", "segunda"]);
    expect(sentMessages(2).map(textOf)).toEqual(["primeira", "primeira resposta", "segunda"]);
  });

  it("não sobrescreve o que o usuário já digitou enquanto a requisição falhava", async () => {
    let reject!: (e: unknown) => void;
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((_res, rej) => (reject = rej)),
    );
    const user = userEvent.setup();
    renderChat();
    await send(user, "original");
    await user.type(input(), "rascunho");
    await act(async () => reject(new TypeError("Failed to fetch")));
    await screen.findByRole("alert");
    expect(input().value).toBe("rascunho");
  });
});

describe("<Chat embedded /> — onboarding (critério 43)", () => {
  it("429 na mensagem inicial automática: aviso, mensagem removida, texto no campo e botão livre", async () => {
    fetchMock.mockResolvedValueOnce(
      errorResponse(429, { error: MSG_429_MIN, code: "CHAT_RATE_LIMIT_MINUTE" }, { "Retry-After": "10" }),
    );
    renderChat({ embedded: true, initialMessage: "Quero começar a melhorar minha saúde!" });

    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_429_MIN);
    await waitFor(() => expect(input().value).toBe("Quero começar a melhorar minha saúde!"));
    expect(userBubbles()).toEqual([]);
    expect(submitButton()).not.toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("429 numa mensagem digitada no modo embedded se comporta igual ao modal", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      errorResponse(429, { error: MSG_429_DAY, code: "CHAT_RATE_LIMIT_DAY" }),
    );
    renderChat({ embedded: true });
    expect(input()).toHaveAttribute("maxLength", "1000");
    await send(user, "tenho 30 anos");
    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_429_DAY);
    await waitFor(() => expect(input().value).toBe("tenho 30 anos"));
    expect(userBubbles()).toEqual([]);
    expect(submitButton()).not.toBeDisabled();
  });
});
