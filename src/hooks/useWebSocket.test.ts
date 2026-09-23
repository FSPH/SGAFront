import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useWebSocket } from "./useWebSocket.ts";

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: FakeWebSocket[] = [];

  readyState = FakeWebSocket.CONNECTING;
  url: string;
  onopen: ((ev?: any) => void) | null = null;
  onmessage: ((ev: any) => void) | null = null;
  onerror: ((ev?: any) => void) | null = null;
  onclose: ((ev: any) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  close() {
    this.readyState = FakeWebSocket.CLOSING;
  }

  send(_data: string) {}

  // Helpers de teste
  triggerOpen() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  triggerClose(code = 1000, reason = "") {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.({ code, reason, wasClean: code === 1000 });
  }
}

beforeEach(() => {
  FakeWebSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeWebSocket as any);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useWebSocket", () => {
  it("conecta uma vez na montagem, incluindo ?user_id= quando userId é fornecido", () => {
    renderHook(({ userId }) => useWebSocket(undefined, { userId }), {
      initialProps: { userId: 1 as number | null },
    });

    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.instances[0].url).toContain("?user_id=1");
  });

  it("não inclui user_id na URL quando userId é null/undefined", () => {
    renderHook(({ userId }) => useWebSocket(undefined, { userId }), {
      initialProps: { userId: null as number | null },
    });

    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.instances[0].url).not.toContain("user_id");
  });

  it("reconecta (novo WebSocket) quando userId muda", () => {
    const { rerender } = renderHook(({ userId }) => useWebSocket(undefined, { userId }), {
      initialProps: { userId: 1 as number | null },
    });

    expect(FakeWebSocket.instances).toHaveLength(1);
    const first = FakeWebSocket.instances[0];
    act(() => {
      first.triggerOpen();
    });

    rerender({ userId: 2 });

    expect(FakeWebSocket.instances).toHaveLength(2);
    const second = FakeWebSocket.instances[1];
    expect(second.url).toContain("?user_id=2");
    // O socket antigo deve ter sido fechado pelo cleanup do efeito anterior.
    expect(first.readyState).toBe(FakeWebSocket.CLOSING);
  });

  it("ignora o onclose de um socket antigo (não zera o socket atual)", () => {
    const { result, rerender } = renderHook(({ userId }) => useWebSocket(undefined, { userId }), {
      initialProps: { userId: 1 as number | null },
    });

    const first = FakeWebSocket.instances[0];
    act(() => {
      first.triggerOpen();
    });
    expect(result.current.isConnected).toBe(true);

    // Troca de usuário: dispara reconexão (novo socket "current")
    rerender({ userId: 2 });
    const second = FakeWebSocket.instances[1];
    act(() => {
      second.triggerOpen();
    });
    expect(result.current.isConnected).toBe(true);

    // O socket antigo (first) recebe um close atrasado da rede — deve ser ignorado
    act(() => {
      first.triggerClose(1006, "stale");
    });

    // isConnected continua true: o close do socket antigo não deve zerar o estado atual
    expect(result.current.isConnected).toBe(true);
  });

  it("trata onclose do socket atual normalmente: marca desconectado e agenda reconexão em 3s", () => {
    renderHook(() => useWebSocket(undefined, { userId: 1 }));

    const first = FakeWebSocket.instances[0];
    act(() => {
      first.triggerOpen();
      first.triggerClose(1006, "network error");
    });

    expect(FakeWebSocket.instances).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(FakeWebSocket.instances).toHaveLength(2);
  });

  it("desconecta e não agenda reconexão quando o hook é desmontado", () => {
    const { unmount } = renderHook(() => useWebSocket(undefined, { userId: 1 }));
    const first = FakeWebSocket.instances[0];
    act(() => {
      first.triggerOpen();
    });

    unmount();
    expect(first.readyState).toBe(FakeWebSocket.CLOSING);

    act(() => {
      first.triggerClose(1006, "after unmount");
      vi.advanceTimersByTime(5000);
    });

    // Nenhuma nova conexão deve ser criada após desmontar
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("fecha o socket e não marca conectado se onopen dispara após desmontar", () => {
    const { unmount } = renderHook(() => useWebSocket(undefined, { userId: 1 }));
    const first = FakeWebSocket.instances[0];

    unmount();
    const closeSpy = vi.spyOn(first, "close");
    act(() => {
      first.onopen?.();
    });

    expect(closeSpy).toHaveBeenCalled();
  });

  it("repassa mensagens JSON válidas para o callback onMessage", () => {
    const onMessage = vi.fn();
    renderHook(() => useWebSocket(onMessage, { userId: 1 }));
    const first = FakeWebSocket.instances[0];

    act(() => {
      first.onmessage?.({ data: JSON.stringify({ type: "ping" }) });
    });

    expect(onMessage).toHaveBeenCalledWith({ type: "ping" });
  });

  it("ignora mensagens com JSON inválido sem lançar erro", () => {
    const onMessage = vi.fn();
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    renderHook(() => useWebSocket(onMessage, { userId: 1 }));
    const first = FakeWebSocket.instances[0];

    expect(() => {
      act(() => {
        first.onmessage?.({ data: "{invalid json" });
      });
    }).not.toThrow();

    expect(onMessage).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it("send() envia JSON quando o socket está aberto e não faz nada quando fechado", () => {
    const { result } = renderHook(() => useWebSocket(undefined, { userId: 1 }));
    const first = FakeWebSocket.instances[0];
    const sendSpy = vi.spyOn(first, "send");

    // Ainda CONNECTING: send não deve chamar ws.send
    act(() => {
      result.current.send({ type: "hello" });
    });
    expect(sendSpy).not.toHaveBeenCalled();

    act(() => {
      first.triggerOpen();
    });
    act(() => {
      result.current.send({ type: "hello" });
    });
    expect(sendSpy).toHaveBeenCalledWith(JSON.stringify({ type: "hello" }));
  });

  it("cancela o timer de reconexão pendente ao desmontar (sem nova conexão)", () => {
    const clearTimeoutSpy = vi.spyOn(global, "clearTimeout");
    const { unmount } = renderHook(() => useWebSocket(undefined, { userId: 1 }));
    const first = FakeWebSocket.instances[0];

    act(() => {
      first.triggerOpen();
      first.triggerClose(1006, "network error");
    });
    // Reconexão agendada para daqui a 3s, ainda não disparou.
    expect(FakeWebSocket.instances).toHaveLength(1);

    // Desmontar antes do timer disparar deve cancelar o timeout pendente.
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    // Nenhuma reconexão deve ocorrer: o timer foi cancelado no cleanup.
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});
