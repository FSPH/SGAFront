import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";

vi.mock("@/services/captacaoPublicService", () => ({ captacaoPublicService: { aptidaoTempo: vi.fn() } }));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { APTIDAO_DEBOUNCE_MS, buildAptidaoInput, useAptidaoTempo } from "./useAptidaoTempo";

const svc = vi.mocked(captacaoPublicService);
const CPF = "52998224725";
const base = { name: "Joana Silva", birthDate: "1990-05-10", cpf: "529.982.247-25", cpfField: true };
const found = { found: true, status: "INAPTO_TEMPO" as const, proximaDoacao: "2027-01-05", semCpfNoBanco: false, maeMascarada: null };

const flush = async (ms = APTIDAO_DEBOUNCE_MS) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

describe("buildAptidaoInput", () => {
  it("exige nome com 2 palavras, data válida e CPF válido (quando o campo existe)", () => {
    expect(buildAptidaoInput(base)).toEqual({ nome: "Joana Silva", birthDate: "1990-05-10", cpf: CPF });
    expect(buildAptidaoInput({ ...base, name: "Joana" })).toBeNull();
    expect(buildAptidaoInput({ ...base, birthDate: "1990-13-40" })).toBeNull();
    expect(buildAptidaoInput({ ...base, birthDate: "" })).toBeNull();
    expect(buildAptidaoInput({ ...base, cpf: "111.111.111-11" })).toBeNull();
  });
  it("sem campo CPF na agenda, consulta sem cpf", () => {
    expect(buildAptidaoInput({ ...base, cpf: "", cpfField: false })).toEqual({ nome: "Joana Silva", birthDate: "1990-05-10" });
  });
});

describe("useAptidaoTempo", () => {
  beforeEach(() => { vi.useFakeTimers(); svc.aptidaoTempo.mockReset(); });
  afterEach(() => { vi.useRealTimers(); });

  it("consulta só após o debounce e devolve o resultado", async () => {
    svc.aptidaoTempo.mockResolvedValue(found);
    const { result } = renderHook(() => useAptidaoTempo(base));
    await flush(APTIDAO_DEBOUNCE_MS - 1);
    expect(svc.aptidaoTempo).not.toHaveBeenCalled();
    await flush(1);
    expect(svc.aptidaoTempo).toHaveBeenCalledTimes(1);
    expect(svc.aptidaoTempo.mock.calls[0][0]).toEqual({ nome: "Joana Silva", birthDate: "1990-05-10", cpf: CPF });
    expect(result.current).toEqual(found);
  });

  it("não consulta com dados incompletos", async () => {
    renderHook(() => useAptidaoTempo({ ...base, name: "Joana" }));
    await flush(2000);
    expect(svc.aptidaoTempo).not.toHaveBeenCalled();
  });

  it("editar durante o debounce cancela a anterior (só a última consulta sai)", async () => {
    svc.aptidaoTempo.mockResolvedValue(found);
    const { rerender } = renderHook((p) => useAptidaoTempo(p), { initialProps: base });
    await flush(300);
    rerender({ ...base, name: "Joana Souza" });
    await flush(APTIDAO_DEBOUNCE_MS);
    expect(svc.aptidaoTempo).toHaveBeenCalledTimes(1);
    expect(svc.aptidaoTempo.mock.calls[0][0].nome).toBe("Joana Souza");
  });

  it("editar com a consulta em voo aborta o sinal e descarta a resposta antiga", async () => {
    let resolveFirst: (v: typeof found) => void = () => {};
    svc.aptidaoTempo.mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }));
    const { result, rerender } = renderHook((p) => useAptidaoTempo(p), { initialProps: base });
    await flush();
    const signal = svc.aptidaoTempo.mock.calls[0][1] as AbortSignal;
    rerender({ ...base, name: "Joana Souza" });
    expect(signal.aborted).toBe(true);
    await act(async () => { resolveFirst(found); });
    expect(result.current).toBeNull();
  });

  it("não repete a mesma consulta", async () => {
    svc.aptidaoTempo.mockResolvedValue(found);
    const { rerender } = renderHook((p) => useAptidaoTempo(p), { initialProps: base });
    await flush();
    rerender({ ...base, cpf: CPF }); // mesma consulta, outra máscara
    await flush(2000);
    expect(svc.aptidaoTempo).toHaveBeenCalledTimes(1);
  });

  it("erro do back = silêncio (null, sem lançar)", async () => {
    svc.aptidaoTempo.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useAptidaoTempo(base));
    await flush();
    expect(result.current).toBeNull();
  });
});

describe("AptidaoTempoSchema", () => {
  it("exige maeMascarada (string ou null) e recusa campos extras", async () => {
    const { AptidaoTempoSchema } = await import("@/shared/captacao");
    const ok = { found: true, status: "APTO", proximaDoacao: null, semCpfNoBanco: false, maeMascarada: "M* S*" };
    expect(AptidaoTempoSchema.safeParse(ok).success).toBe(true);
    expect(AptidaoTempoSchema.safeParse({ ...ok, maeMascarada: null }).success).toBe(true);
    const { maeMascarada: _omit, ...semMae } = ok;
    expect(AptidaoTempoSchema.safeParse(semMae).success).toBe(false);
    expect(AptidaoTempoSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
  });
});
