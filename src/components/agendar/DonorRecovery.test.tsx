import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: { getAgenda: vi.fn(), getAvailability: vi.fn(), book: vi.fn(), requestCode: vi.fn(), verifyCode: vi.fn(), eraseProfile: vi.fn() },
}));
vi.mock("./turnstileConfig", () => ({ turnstileSiteKey: vi.fn(() => "site") }));
vi.mock("./TurnstileWidget", () => ({
  TurnstileWidget: ({ onToken, resetSignal }: { onToken: (t: string | null) => void; resetSignal: number }) => (
    <div data-testid="turnstile" data-reset={resetSignal}>
      <button type="button" onClick={() => onToken("tok-1")}>Resolver captcha</button>
    </div>
  ),
}));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { ApiError } from "@/lib/apiClient";
import { AgendarFluxo } from "./AgendarFluxo";
import { DonorRecovery, UNIFORM_SENT_MESSAGE } from "./DonorRecovery";
import { makeBooking, makePublicAgenda } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);

const availability = {
  timezone: "America/Sao_Paulo", from: "2026-11-10", to: "2026-12-10",
  days: [{ date: "2026-11-12", slots: [{ start: "2026-11-12T12:30:00.000Z", end: "2026-11-12T13:00:00.000Z", time: "09:30", remaining: 9, capacity: 10 }] }],
};
const flagged = (p = {}) => makePublicAgenda({
  donorProfileEnabled: true, fields: { name: "REQUIRED", email: "REQUIRED", cpf: "OPTIONAL", phone: "OPTIONAL", birthDate: "OPTIONAL" }, ...p,
});

const renderFlow = () => render(<MemoryRouter><AgendarFluxo slug="doacao-centro" /></MemoryRouter>);
async function pickSlot() {
  fireEvent.click(await screen.findByRole("button", { name: /12 de novembro/ }));
  fireEvent.click(await screen.findByRole("button", { name: /^09:30/ }));
  fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
  await screen.findByRole("heading", { name: "Seus dados" });
}
const set = (id: string, value: string) => fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value } });
const CPF = "52998224725";

async function requestStep() {
  fireEvent.click(screen.getByRole("button", { name: /Recuperar meus dados/ }));
  set("recover-cpf", CPF);
  set("recover-email", "joana@exemplo.com");
  fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
  fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
  await screen.findByText(UNIFORM_SENT_MESSAGE);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
  svc.getAgenda.mockResolvedValue(flagged());
  svc.getAvailability.mockResolvedValue(availability);
  svc.requestCode.mockResolvedValue({ ok: true });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe("Recuperação de dados: visibilidade", () => {
  it("aparece com a flag + CPF + e-mail ligados", async () => {
    renderFlow();
    await pickSlot();
    expect(screen.getByText("Já agendou antes? Recupere seus dados")).toBeInTheDocument();
  });
  it.each([
    ["flag desligada", { donorProfileEnabled: false }],
    ["sem CPF", { fields: { name: "REQUIRED", email: "REQUIRED" } }],
    ["e-mail OFF", { fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED" }, confirmation: "NOTIFY_ONLY" as const }],
  ])("não aparece: %s", async (_n, patch) => {
    svc.getAgenda.mockResolvedValue(flagged(patch));
    renderFlow();
    await pickSlot();
    expect(screen.queryByText("Já agendou antes? Recupere seus dados")).not.toBeInTheDocument();
  });
  it("checkbox 'Guardar meus dados' só com a flag e vem desmarcado", async () => {
    renderFlow();
    await pickSlot();
    expect(screen.getByRole("checkbox", { name: /Guardar meus dados/ })).not.toBeChecked();
    cleanup();
    svc.getAgenda.mockResolvedValue(flagged({ donorProfileEnabled: false }));
    renderFlow();
    await pickSlot();
    expect(screen.queryByRole("checkbox", { name: /Guardar meus dados/ })).not.toBeInTheDocument();
  });
});

describe("Recuperação de dados: fluxo", () => {
  it("mensagem uniforme, preenche o formulário (editável) e envia purpose PREFILL com captcha", async () => {
    svc.verifyCode.mockResolvedValue({ name: "Joana Souza", phone: "11912345678", birthDate: "1990-05-20" });
    renderFlow();
    await pickSlot();
    await requestStep();
    expect(svc.requestCode).toHaveBeenCalledWith({ cpf: CPF, email: "joana@exemplo.com", purpose: "PREFILL", captchaToken: "tok-1" });
    set("recover-code", "12ab34567");
    expect(document.getElementById("recover-code")).toHaveValue("123456");
    fireEvent.click(screen.getByRole("button", { name: "Validar código" }));
    await screen.findByText(/Preenchemos o formulário/);
    expect(svc.verifyCode).toHaveBeenCalledWith({ cpf: CPF, email: "joana@exemplo.com", code: "123456" });
    const name = document.getElementById("donor-name") as HTMLInputElement;
    expect(name).toHaveValue("Joana Souza");
    expect(document.getElementById("donor-cpf")).toHaveValue("529.982.247-25");
    expect(document.getElementById("donor-email")).toHaveValue("joana@exemplo.com");
    expect(document.getElementById("donor-phone")).toHaveValue("(11) 91234-5678");
    expect(document.getElementById("donor-birth")).toHaveValue("1990-05-20");
    fireEvent.change(name, { target: { value: "Joana S. Lima" } });
    expect(name).toHaveValue("Joana S. Lima");
    // Estado do bloco foi limpo (nada de CPF/código na tela).
    expect(document.getElementById("recover-code")).toBeNull();
    expect(document.getElementById("recover-cpf")).toBeNull();
  });

  it("falha do código: mensagem genérica e campo limpo", async () => {
    svc.verifyCode.mockRejectedValue(new ApiError("x", 400, "INVALID_CODE"));
    renderFlow();
    await pickSlot();
    await requestStep();
    set("recover-code", "000000");
    fireEvent.click(screen.getByRole("button", { name: "Validar código" }));
    expect(await screen.findByText("Código inválido ou expirado.")).toBeInTheDocument();
    expect(document.getElementById("recover-code")).toHaveValue("");
  });

  it("429 mostra o tempo de espera", async () => {
    svc.requestCode.mockRejectedValue(new ApiError("x", 429, undefined, undefined, 120));
    renderFlow();
    await pickSlot();
    fireEvent.click(screen.getByRole("button", { name: /Recuperar meus dados/ }));
    set("recover-cpf", CPF);
    set("recover-email", "joana@exemplo.com");
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText(/Aguarde 2 minutos/)).toBeInTheDocument();
    expect(screen.getByTestId("turnstile")).toHaveAttribute("data-reset", "1");
  });

  it("valida CPF/e-mail e exige captcha antes de chamar a API", async () => {
    renderFlow();
    await pickSlot();
    fireEvent.click(screen.getByRole("button", { name: /Recuperar meus dados/ }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText("CPF inválido")).toBeInTheDocument();
    expect(screen.getByText("E-mail inválido")).toBeInTheDocument();
    set("recover-cpf", CPF);
    set("recover-email", "a@b.com");
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText(/não é um robô/)).toBeInTheDocument();
    expect(svc.requestCode).not.toHaveBeenCalled();
  });

  it("Enter nos campos da recuperação não envia o agendamento", async () => {
    renderFlow();
    await pickSlot();
    fireEvent.click(screen.getByRole("button", { name: /Recuperar meus dados/ }));
    set("recover-cpf", CPF);
    set("recover-email", "a@b.com");
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    fireEvent.keyDown(document.getElementById("recover-email") as HTMLElement, { key: "Enter" });
    await waitFor(() => expect(svc.requestCode).toHaveBeenCalledTimes(1));
    expect(svc.book).not.toHaveBeenCalled();
    expect(await screen.findByText(UNIFORM_SENT_MESSAGE)).toBeInTheDocument();
    fireEvent.keyDown(document.getElementById("recover-code") as HTMLElement, { key: "Enter" });
    expect(svc.book).not.toHaveBeenCalled();
  });
});

describe("Cadastro: checkbox e payload", () => {
  async function fill() {
    set("donor-name", "Joana Souza");
    set("donor-email", "joana@exemplo.com");
    set("donor-cpf", CPF);
    set("donor-birth", "1990-05-20");
    fireEvent.click(screen.getByRole("checkbox", { name: /aceito o aviso de privacidade/ }));
  }
  it("marcado envia saveProfile:true; desmarcado não envia a chave", async () => {
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    await fill();
    fireEvent.click(screen.getByRole("checkbox", { name: /Guardar meus dados/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar agendamento/ }));
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].saveProfile).toBe(true);
    cleanup();
    svc.book.mockClear();
    renderFlow();
    await pickSlot();
    await fill();
    fireEvent.click(screen.getByRole("button", { name: /Confirmar agendamento/ }));
    await screen.findByText("Agendamento realizado");
    expect("saveProfile" in svc.book.mock.calls[0][1]).toBe(false);
  });
});

describe("Cadastro: elegibilidade e avisos", () => {
  it("agenda sem nascimento avisa que não guardará e não envia saveProfile", async () => {
    svc.getAgenda.mockResolvedValue(flagged({ fields: { name: "REQUIRED", email: "REQUIRED", cpf: "OPTIONAL" } }));
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    expect(screen.getByText(/não pede data de nascimento, por isso seu cadastro não será guardado/)).toBeInTheDocument();
    set("donor-name", "Joana Souza");
    set("donor-email", "joana@exemplo.com");
    set("donor-cpf", CPF);
    fireEvent.click(screen.getByRole("checkbox", { name: /Guardar meus dados/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /aceito o aviso de privacidade/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar agendamento/ }));
    await screen.findByText("Agendamento realizado");
    expect("saveProfile" in svc.book.mock.calls[0][1]).toBe(false);
  });
  it("menor de 18: avisa e não envia saveProfile mesmo marcado", async () => {
    svc.book.mockResolvedValue(makeBooking());
    svc.getAgenda.mockResolvedValue(flagged({ acceptsMinors: true, guardianConsentText: "ok" }));
    renderFlow();
    await pickSlot();
    set("donor-name", "Joana Souza");
    set("donor-email", "joana@exemplo.com");
    set("donor-cpf", CPF);
    fireEvent.click(screen.getByRole("checkbox", { name: /Guardar meus dados/ }));
    set("donor-birth", "2015-01-01");
    expect(await screen.findByText(/só é guardado para maiores de 18 anos/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /aceito o aviso de privacidade/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /responsável legal/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar agendamento/ }));
    await screen.findByText("Agendamento realizado");
    expect("saveProfile" in svc.book.mock.calls[0][1]).toBe(false);
  });
  it("texto: sem prazo, código por e-mail, só após confirmar e dá para apagar", async () => {
    renderFlow();
    await pickSlot();
    const t = document.getElementById("save-profile-hint")?.textContent ?? "";
    expect(t).toMatch(/até você pedir a exclusão \(sem prazo/);
    expect(t).toMatch(/depois que você confirmar o agendamento pelo link/);
    expect(t).toMatch(/código enviado ao seu e-mail/);
    expect(t).toMatch(/apagar o cadastro quando quiser/);
  });
});

describe("Apagar meu cadastro", () => {
  it("pede código ERASE, confirma e chama eraseProfile", async () => {
    svc.eraseProfile.mockResolvedValue({ erased: true });
    render(<DonorRecovery purposes={["ERASE"]} />);
    fireEvent.click(screen.getByRole("button", { name: /Apagar meu cadastro/ }));
    set("recover-cpf", CPF);
    set("recover-email", "joana@exemplo.com");
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    await screen.findByText(UNIFORM_SENT_MESSAGE);
    expect(svc.requestCode).toHaveBeenCalledWith(expect.objectContaining({ purpose: "ERASE" }));
    set("recover-code", "654321");
    fireEvent.click(screen.getByRole("button", { name: "Apagar meu cadastro" }));
    expect(svc.eraseProfile).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Sim, apagar meu cadastro" }));
    await screen.findByText(/Seu cadastro foi apagado/);
    expect(svc.eraseProfile).toHaveBeenCalledWith({ cpf: CPF, email: "joana@exemplo.com", code: "654321" });
  });
});
