import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/services/captacaoPublicService", () => ({ captacaoPublicService: { aptidaoTempo: vi.fn() } }));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { DonorForm } from "./DonorForm";
import { emptyForm, type FormState } from "./agendarLogic";
import { APTIDAO_DEBOUNCE_MS } from "./useAptidaoTempo";
import { makePublicAgenda } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);

const Harness: React.FC<{ agenda: ReturnType<typeof makePublicAgenda> }> = ({ agenda }) => {
  const [form, setForm] = React.useState<FormState>(emptyForm());
  return (
    <DonorForm agenda={agenda} form={form} errors={{}} slotDate="2026-11-12" onChange={(p) => setForm((f) => ({ ...f, ...p }))} />
  );
};

const agenda = makePublicAgenda({ fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED", birthDate: "REQUIRED" } });
const flush = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(APTIDAO_DEBOUNCE_MS); }); };

const preencher = () => {
  fireEvent.change(screen.getByLabelText(/nome/i), { target: { value: "Joana Silva" } });
  fireEvent.change(screen.getByLabelText(/cpf/i), { target: { value: "52998224725" } });
  fireEvent.change(screen.getByLabelText(/nascimento/i), { target: { value: "1990-05-10" } });
};

describe("DonorForm: aviso de aptidão por tempo", () => {
  beforeEach(() => { vi.useFakeTimers(); svc.aptidaoTempo.mockReset(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("mostra o aviso quando o back diz INAPTO_TEMPO e não bloqueia o formulário", async () => {
    svc.aptidaoTempo.mockResolvedValue({ found: true, status: "INAPTO_TEMPO", proximaDoacao: "2027-01-05", semCpfNoBanco: true, maeMascarada: "M**** D* S****" });
    render(<Harness agenda={agenda} />);
    preencher();
    await flush();
    const aviso = screen.getByTestId("aptidao-tempo");
    expect(aviso.textContent).toContain("05/01/2027");
    expect(aviso.textContent).toContain("Não encontramos CPF cadastrado");
    expect(screen.getByTestId("aptidao-mae-nome").textContent).toBe("M**** D* S****");
    expect(screen.getByLabelText(/nome/i)).not.toBeDisabled();
  });

  it("sem aviso quando o doador não foi encontrado, e nada quando o back falha", async () => {
    svc.aptidaoTempo.mockResolvedValueOnce({ found: false, status: null, proximaDoacao: null, semCpfNoBanco: false, maeMascarada: null });
    render(<Harness agenda={agenda} />);
    preencher();
    await flush();
    expect(screen.queryByTestId("aptidao-tempo")).toBeNull();

    svc.aptidaoTempo.mockRejectedValueOnce(new Error("rede"));
    fireEvent.change(screen.getByLabelText(/nome/i), { target: { value: "Joana Souza" } });
    await flush();
    expect(screen.queryByTestId("aptidao-tempo")).toBeNull();
  });

  it("não consulta com CPF inválido", async () => {
    render(<Harness agenda={agenda} />);
    preencher();
    fireEvent.change(screen.getByLabelText(/cpf/i), { target: { value: "11111111111" } });
    await flush();
    expect(svc.aptidaoTempo).not.toHaveBeenCalled();
  });
});
