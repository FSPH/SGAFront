import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

vi.mock("@/services/operatorService", () => ({
  operatorService: {
    claimRoom: vi.fn(),
    releaseRoom: vi.fn(),
    heartbeat: vi.fn(),
  },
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

function setup(userId: number | null = 7, initialSuspendIdle = false) {
  const showAlert = vi.fn();
  const onLeaveRoom = vi.fn();
  const hook = renderHook(
    (props: { isConnected: boolean; suspendIdle?: boolean }) =>
      useRoomOccupancy({ userId, operatorName: "Fulano", isConnected: props.isConnected, showAlert, onLeaveRoom, suspendIdle: props.suspendIdle }),
    { initialProps: { isConnected: true, suspendIdle: initialSuspendIdle } as { isConnected: boolean; suspendIdle?: boolean } },
  );
  return { ...hook, showAlert, onLeaveRoom };
}

async function enterRoom(h: ReturnType<typeof setup>, roomId = 5) {
  await act(async () => {
    await h.result.current.claimRoom(roomId);
  });
}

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

describe("claimRoom", () => {
  it("ocupa a sala e envia o nome (sem user_id)", async () => {
    const h = setup();
    await enterRoom(h);
    expect(svc.claimRoom).toHaveBeenCalledWith(5, "Fulano");
    expect(h.result.current.selectedRoom).toBe(5);
  });

  it("sessão inválida: não chama a API", async () => {
    const h = setup(null);
    let r;
    await act(async () => { r = await h.result.current.claimRoom(5); });
    expect(r).toBe("invalid_session");
    expect(svc.claimRoom).not.toHaveBeenCalled();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ title: "Sessão inválida" }));
  });

  it.each([
    ["ROOM_FULL", "full", "Sala Ocupada"],
    ["ROOM_INACTIVE", "inactive", "Sala desativada"],
  ])("409 %s mostra a mensagem correta e não seleciona a sala", async (code, result, title) => {
    svc.claimRoom.mockRejectedValue(new ApiError("x", 409, code));
    const h = setup();
    let r;
    await act(async () => { r = await h.result.current.claimRoom(5); });
    expect(r).toBe(result);
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ title }));
  });

  it("409 ALREADY_IN_OTHER_ROOM mostra a mensagem do servidor (com a sala) e não seleciona a sala", async () => {
    const msg = 'Você tem um atendimento em andamento na sala "Sala 7". Finalize-o antes de ocupar esta sala.';
    svc.claimRoom.mockRejectedValue(new ApiError(msg, 409, "ALREADY_IN_OTHER_ROOM"));
    const h = setup();
    let r;
    await act(async () => { r = await h.result.current.claimRoom(5); });
    expect(r).toBe("other_room");
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ title: "Atendimento em andamento", description: msg }));
  });

  it("erro de rede é distinto de sala cheia", async () => {
    svc.claimRoom.mockRejectedValue(new TypeError("Failed to fetch"));
    const h = setup();
    let r;
    await act(async () => { r = await h.result.current.claimRoom(5); });
    expect(r).toBe("error");
    expect(h.showAlert).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Erro ao ocupar sala", description: expect.stringContaining("conectar") }),
    );
    expect(h.result.current.selectedRoom).toBeNull();
  });

  it("404 informa sala inexistente", async () => {
    svc.claimRoom.mockRejectedValue(new ApiError("x", 404, "ROOM_NOT_FOUND"));
    const h = setup();
    let r;
    await act(async () => { r = await h.result.current.claimRoom(5); });
    expect(r).toBe("not_found");
  });
});

describe("heartbeat", () => {
  it.each([
    ["released", LEAVE_MESSAGES.released],
    ["expired", LEAVE_MESSAGES.expired],
    ["inactive", LEAVE_MESSAGES.inactive],
  ])("occupant:false (%s) sai da sala com mensagem e SEM chamar claim", async (reason, message) => {
    const h = setup();
    await enterRoom(h);
    svc.claimRoom.mockClear();
    svc.heartbeat.mockResolvedValue(okBeat({ occupant: false, reason }));

    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });

    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.onLeaveRoom).toHaveBeenCalled();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ description: message, type: "warning" }));
    expect(svc.claimRoom).not.toHaveBeenCalled();
  });

  it("envia o primeiro beat ao entrar e repete a cada heartbeat_interval_s", async () => {
    const h = setup();
    await enterRoom(h);
    expect(svc.heartbeat).toHaveBeenCalledTimes(1);
    expect(svc.heartbeat).toHaveBeenCalledWith(5, false);
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(svc.heartbeat).toHaveBeenCalledTimes(2);
  });

  it("respeita heartbeat_interval_s devolvido pelo servidor", async () => {
    svc.heartbeat.mockResolvedValue(okBeat({ settings: { idle_timeout_s: 0, idle_warning_s: 0, heartbeat_interval_s: 5 } }));
    const h = setup();
    await enterRoom(h);
    expect(svc.heartbeat).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(svc.heartbeat).toHaveBeenCalledTimes(2);
  });

  it("falha de rede/5xx: permanece na sala, tenta de novo e avisa após 3 falhas", async () => {
    const h = setup();
    await enterRoom(h);
    svc.heartbeat.mockRejectedValue(new TypeError("Failed to fetch"));

    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(h.result.current.selectedRoom).toBe(5);
    expect(h.result.current.connectionWarning).toBe(false);

    svc.heartbeat.mockRejectedValue(new ApiError("boom", 500));
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(h.result.current.selectedRoom).toBe(5);
    expect(h.result.current.connectionWarning).toBe(true);
    expect(h.showAlert).not.toHaveBeenCalled();

    svc.heartbeat.mockResolvedValue(okBeat());
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(h.result.current.connectionWarning).toBe(false);
  });

  it("beat imediato ao voltar para a aba (visibilitychange) e ao reconectar o WebSocket", async () => {
    const h = setup();
    await enterRoom(h);
    svc.heartbeat.mockClear();

    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(svc.heartbeat).toHaveBeenCalledTimes(1);

    h.rerender({ isConnected: false });
    h.rerender({ isConnected: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(svc.heartbeat).toHaveBeenCalledTimes(2);
  });

  it("pageshow restaurado do bfcache dispara beat", async () => {
    const h = setup();
    await enterRoom(h);
    svc.heartbeat.mockClear();
    await act(async () => {
      const ev = new Event("pageshow") as PageTransitionEvent;
      Object.defineProperty(ev, "persisted", { value: true });
      window.dispatchEvent(ev);
    });
    expect(svc.heartbeat).toHaveBeenCalledTimes(1);
  });
});

describe("ociosidade", () => {
  const idleSettings = okBeat({ settings: { idle_timeout_s: 60, idle_warning_s: 30, heartbeat_interval_s: 15 } });

  it("avisa em idle_warning_s, envia idle:true no beat e libera em idle_timeout_s", async () => {
    svc.heartbeat.mockResolvedValue(idleSettings);
    const h = setup();
    await enterRoom(h);

    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(h.result.current.idleWarning).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(svc.heartbeat).toHaveBeenLastCalledWith(5, true);

    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(h.result.current.selectedRoom).toBeNull();
    expect(svc.releaseRoom).toHaveBeenCalledWith(5);
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ description: LEAVE_MESSAGES.idle }));
  });

  it("atividade cancela o aviso", async () => {
    svc.heartbeat.mockResolvedValue(idleSettings);
    const h = setup();
    await enterRoom(h);
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(h.result.current.idleWarning).toBe(true);
    act(() => { window.dispatchEvent(new Event("keydown")); });
    expect(h.result.current.idleWarning).toBe(false);
  });

  it("suspendIdle: com senha em atendimento não avisa nem libera; ao terminar, a contagem recomeça", async () => {
    svc.heartbeat.mockResolvedValue(idleSettings);
    const h = setup(7, true);
    await enterRoom(h);

    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 60_000); });
    expect(h.result.current.idleWarning).toBe(false);
    expect(h.result.current.selectedRoom).toBe(5);
    expect(svc.releaseRoom).not.toHaveBeenCalled();
    expect(svc.heartbeat).toHaveBeenCalledWith(5, false); // heartbeat segue normal

    h.rerender({ isConnected: true, suspendIdle: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(h.result.current.idleWarning).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(h.result.current.selectedRoom).toBeNull();
  });

  it("idle_timeout_s = 0 desabilita a liberação por inatividade", async () => {
    const h = setup();
    await enterRoom(h);
    await act(async () => { await vi.advanceTimersByTimeAsync(3600000); });
    expect(h.result.current.selectedRoom).toBe(5);
    expect(h.result.current.idleWarning).toBe(false);
  });
});

describe("release", () => {
  it("pagehide libera a sala com o id capturado", async () => {
    const h = setup();
    await enterRoom(h, 9);
    window.dispatchEvent(new Event("pagehide"));
    expect(svc.releaseRoom).toHaveBeenCalledWith(9);
  });

  it("unmount libera a sala", async () => {
    const h = setup();
    await enterRoom(h, 9);
    h.unmount();
    expect(svc.releaseRoom).toHaveBeenCalledWith(9);
  });

  it("logout libera a sala ANTES de a sessão ser limpa", async () => {
    vi.useRealTimers();
    const order: string[] = [];
    svc.releaseRoom.mockImplementation(async () => {
      order.push("release");
      return { success: true, was_occupant: true };
    });
    sessionStorage.setItem("_upf", "x");
    const h = setup();
    await enterRoom(h, 9);

    const hrefSetter = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, set href(v: string) { order.push("redirect"); hrefSetter(v); } } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({}));

    await logoutRedirect();

    expect(order).toEqual(["release", "redirect"]);
    expect(sessionStorage.getItem("_upf")).toBeNull();
    Object.defineProperty(window, "location", { configurable: true, value: original });
    vi.unstubAllGlobals();
    h.unmount();
  });

  it("leaveRoom (Trocar Local) libera e volta à seleção sem alerta", async () => {
    const h = setup();
    await enterRoom(h, 9);
    await act(async () => { await h.result.current.leaveRoom(); });
    expect(svc.releaseRoom).toHaveBeenCalledWith(9);
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).not.toHaveBeenCalled();
  });

  it("leaveRoom com senha em atendimento (409 ROOM_HAS_ACTIVE_TICKET): avisa e NÃO sai da sala", async () => {
    const msg = "Você tem uma senha chamada ou em atendimento nesta sala.";
    svc.releaseRoom.mockRejectedValue(new ApiError(msg, 409, "ROOM_HAS_ACTIVE_TICKET"));
    const h = setup();
    await enterRoom(h, 9);
    let left: boolean | undefined;
    await act(async () => { left = await h.result.current.leaveRoom(); });
    expect(left).toBe(false);
    expect(h.result.current.selectedRoom).toBe(9);
    expect(h.onLeaveRoom).not.toHaveBeenCalled();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ title: "Atendimento em andamento", description: msg }));
  });

  it("leaveRoom devolve true ao sair (e true sem sala selecionada)", async () => {
    const h = setup();
    let left: boolean | undefined;
    await act(async () => { left = await h.result.current.leaveRoom(); });
    expect(left).toBe(true);
    await enterRoom(h, 9);
    await act(async () => { left = await h.result.current.leaveRoom(); });
    expect(left).toBe(true);
    expect(h.result.current.selectedRoom).toBeNull();
  });

  it("falha ao liberar apenas é logada", async () => {
    svc.releaseRoom.mockRejectedValue(new Error("offline"));
    const h = setup();
    await enterRoom(h, 9);
    await act(async () => { await h.result.current.leaveRoom(); });
    expect(h.result.current.selectedRoom).toBeNull();
  });
});

describe("eventos de WebSocket", () => {
  it("room_released forçado para mim: sai da sala com mensagem, sem release/claim", async () => {
    const h = setup(7);
    await enterRoom(h);
    svc.releaseRoom.mockClear();
    svc.claimRoom.mockClear();
    act(() => {
      h.result.current.handleWsMessage({ type: "room_released", room_id: 5, forced: true, operator_id: 7, occupants: [] });
    });
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ description: LEAVE_MESSAGES.forced }));
    expect(svc.claimRoom).not.toHaveBeenCalled();
  });

  it("room_released com reason room_deactivated informa sala desativada", async () => {
    const h = setup(7);
    await enterRoom(h);
    act(() => {
      h.result.current.handleWsMessage({ type: "room_released", room_id: 5, forced: true, reason: "room_deactivated", operator_id: 7, occupants: [] });
    });
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ title: "Sala desativada", description: "Esta sala foi desativada." }));
  });

  it("ignora release forçado de outro operador, de outra sala e sem flag", async () => {
    const h = setup(7);
    await enterRoom(h);
    act(() => {
      h.result.current.handleWsMessage({ type: "room_released", room_id: 5, forced: true, operator_id: 8 });
      h.result.current.handleWsMessage({ type: "room_released", room_id: 6, forced: true, operator_id: 7 });
      h.result.current.handleWsMessage({ type: "room_released", room_id: 5, operator_id: 7 });
    });
    expect(h.result.current.selectedRoom).toBe(5);
  });

  it("ignora release atrasado se a lista completa ainda me inclui", async () => {
    const h = setup(7);
    await enterRoom(h);
    act(() => {
      h.result.current.handleWsMessage({ type: "room_released", room_id: 5, forced: true, operator_id: 7, occupants: [{ operator_id: 7 }] });
    });
    expect(h.result.current.selectedRoom).toBe(5);
  });

  it("room_state com sala inativa tira o operador da sala", async () => {
    const h = setup(7);
    await enterRoom(h);
    act(() => {
      h.result.current.handleWsMessage({ type: "room_state", room_id: 5, is_active: false });
    });
    expect(h.result.current.selectedRoom).toBeNull();
    expect(h.showAlert).toHaveBeenCalledWith(expect.objectContaining({ description: LEAVE_MESSAGES.inactive }));
  });

  it("settings_updated atualiza os parâmetros de ociosidade", async () => {
    const h = setup(7);
    act(() => {
      h.result.current.handleWsMessage({ type: "settings_updated", settings: { idle_timeout_s: 120, idle_warning_s: 60 } });
    });
    expect(h.result.current.settings.idle_timeout_s).toBe(120);
    expect(h.result.current.settings.heartbeat_interval_s).toBe(15);
  });
});
