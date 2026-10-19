import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

vi.mock("@/services/operatorService", () => ({
  operatorService: { claimRoom: vi.fn(), releaseRoom: vi.fn(), heartbeat: vi.fn() },
}));

import { operatorService } from "@/services/operatorService";
import { ApiError } from "@/lib/apiClient";
import { logoutRedirect } from "@/utils/authHelpers";
import { useRoomOccupancy, LEAVE_MESSAGES } from "./useRoomOccupancy";

const svc = vi.mocked(operatorService);
const okBeat = (over: Record<string, unknown> = {}) => ({
  success: true,
  occupant: true,
  reason: "ok" as const,
  settings: { idle_timeout_s: 0, idle_warning_s: 0, heartbeat_interval_s: 15 },
  ...over,
});

function setup(initialUserId: number | null = 7) {
  const showAlert = vi.fn();
  const onLeaveRoom = vi.fn();
  const hook = renderHook(
    (p: { userId: number | null }) =>
      useRoomOccupancy({ userId: p.userId, operatorName: "Fulano", isConnected: true, showAlert, onLeaveRoom }),
    { initialProps: { userId: initialUserId } },
  );
  return { ...hook, showAlert, onLeaveRoom };
}
const enter = async (h: ReturnType<typeof setup>, id = 5) => {
  await act(async () => { await h.result.current.claimRoom(id); });
};

beforeEach(() => {
  vi.useFakeTimers();
  svc.claimRoom.mockResolvedValue({ success: true, room: {} as never });
  svc.releaseRoom.mockResolvedValue({ success: true, was_occupant: true });
  svc.heartbeat.mockResolvedValue(okBeat());
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("após occupant:false o hook fica quieto (sem claim/heartbeat automáticos)", () => {
  it("derrubado: nenhum novo heartbeat, claim ou release nos minutos seguintes", async () => {
    const h = setup();
    await enter(h);
    svc.heartbeat.mockResolvedValue(okBeat({ occupant: false, reason: "released" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(h.result.current.selectedRoom).toBeNull();

    svc.heartbeat.mockClear();
    svc.claimRoom.mockClear();
    svc.releaseRoom.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pagehide"));

    expect(svc.heartbeat).not.toHaveBeenCalled();
    expect(svc.claimRoom).not.toHaveBeenCalled();
    expect(svc.releaseRoom).not.toHaveBeenCalled(); // já não ocupa: não há o que liberar
  });

  it("derrubado e depois logout/unmount: não tenta liberar a sala antiga", async () => {
    const h = setup();
    await enter(h);
    svc.heartbeat.mockResolvedValue(okBeat({ occupant: false, reason: "expired" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    svc.releaseRoom.mockClear();

    h.unmount();
    expect(svc.releaseRoom).not.toHaveBeenCalled();
  });

  it("heartbeat sem reason conhecido ('full'/ausente) também sai com mensagem genérica", async () => {
    const h = setup();
    await enter(h);
    svc.heartbeat.mockResolvedValue(okBeat({ occupant: false, reason: undefined }));
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ description: LEAVE_MESSAGES.notOccupant }));
    expect(svc.claimRoom).toHaveBeenCalledTimes(1); // somente o claim manual inicial
  });
});

describe("erro de rede/HTTP no heartbeat", () => {
  it("5xx, timeout e 409/403 genéricos NÃO tiram o operador da sala; 404 tira", async () => {
    const h = setup();
    await enter(h);

    for (const err of [new TypeError("Failed to fetch"), new ApiError("x", 500), new ApiError("x", 502), new ApiError("conflict", 409)]) {
      svc.heartbeat.mockRejectedValueOnce(err);
      await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
      expect(h.result.current.selectedRoom).toBe(5);
    }
    expect(h.onLeaveRoom).not.toHaveBeenCalled();
    expect(svc.releaseRoom).not.toHaveBeenCalled();

    svc.heartbeat.mockRejectedValueOnce(new ApiError("nf", 404));
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ description: LEAVE_MESSAGES.notFound }));
  });

  it("resposta atrasada de uma sala antiga é ignorada depois de trocar de sala", async () => {
    const h = setup();
    await enter(h, 5);
    let resolveLate!: (v: ReturnType<typeof okBeat>) => void;
    svc.heartbeat.mockReset();
    svc.heartbeat.mockImplementationOnce(() => new Promise((r) => { resolveLate = r as never; }));
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); }); // beat em voo para a sala 5

    svc.heartbeat.mockResolvedValue(okBeat());
    await act(async () => { await h.result.current.leaveRoom(); });
    await enter(h, 8);
    expect(h.result.current.selectedRoom).toBe(8);

    await act(async () => { resolveLate(okBeat({ occupant: false, reason: "released" })); });
    expect(h.result.current.selectedRoom).toBe(8); // não foi derrubado por resposta da sala 5
    expect(h.showAlert).not.toHaveBeenCalled();
  });
});

describe("release com id capturado", () => {
  it("logout após o userId ser zerado pelo pai ainda libera a sala correta", async () => {
    vi.useRealTimers();
    sessionStorage.setItem("_upf", "x");
    const h = setup(7);
    await enter(h, 12);
    h.rerender({ userId: null }); // storage/sessão já limpos

    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, set href(_v: string) {} } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({}));
    await logoutRedirect();
    Object.defineProperty(window, "location", { configurable: true, value: original });
    vi.unstubAllGlobals();

    expect(svc.releaseRoom).toHaveBeenCalledTimes(1);
    expect(svc.releaseRoom).toHaveBeenCalledWith(12);
    h.unmount();
    expect(svc.releaseRoom).toHaveBeenCalledTimes(1); // unmount não libera em duplicidade
  });

  it("logout sem sala ocupada não chama a API", async () => {
    vi.useRealTimers();
    const h = setup(7);
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, set href(_v: string) {} } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({}));
    await logoutRedirect();
    Object.defineProperty(window, "location", { configurable: true, value: original });
    vi.unstubAllGlobals();
    expect(svc.releaseRoom).not.toHaveBeenCalled();
    h.unmount();
  });

  it("pagehide sem sala não libera nada", () => {
    const h = setup();
    window.dispatchEvent(new Event("pagehide"));
    expect(svc.releaseRoom).not.toHaveBeenCalled();
    h.unmount();
  });
});

describe("claim", () => {
  it("duplo clique: segundo claim em voo é descartado sem nova chamada à API", async () => {
    const h = setup();
    let finish!: () => void;
    svc.claimRoom.mockImplementationOnce(() => new Promise((r) => { finish = () => r({ success: true, room: {} as never }); }));
    let first!: Promise<string>;
    let second!: string;
    await act(async () => {
      first = h.result.current.claimRoom(5);
      second = await h.result.current.claimRoom(5);
    });
    await act(async () => { finish(); await first; });
    expect(second).toBe("error");
    expect(svc.claimRoom).toHaveBeenCalledTimes(1);
  });

  it("falha de rede ao ocupar não seleciona a sala", async () => {
    const h = setup();
    svc.claimRoom.mockRejectedValue(new TypeError("Failed to fetch"));
    await enter(h);
    expect(h.result.current.selectedRoom).toBeNull();
    expect(svc.heartbeat).not.toHaveBeenCalled();
  });
});
