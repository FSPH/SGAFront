import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useIdleTimer } from "./useIdleTimer";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe("useIdleTimer", () => {
  it("avisa em warnAfterMs e expira em timeoutMs", () => {
    const onWarn = vi.fn();
    const onTimeout = vi.fn();
    const { result } = renderHook(() => useIdleTimer({ warnAfterMs: 1000, timeoutMs: 3000, onWarn, onTimeout }));

    advance(999);
    expect(result.current.isWarning).toBe(false);
    advance(1);
    expect(result.current.isWarning).toBe(true);
    expect(onWarn).toHaveBeenCalledTimes(1);

    advance(2000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(result.current.isWarning).toBe(false);
  });

  it("atividade cancela o aviso e reinicia a contagem", () => {
    const onTimeout = vi.fn();
    const { result } = renderHook(() => useIdleTimer({ warnAfterMs: 1000, timeoutMs: 3000, onTimeout }));

    advance(1500);
    expect(result.current.isWarning).toBe(true);
    act(() => { window.dispatchEvent(new Event("keydown")); });
    expect(result.current.isWarning).toBe(false);

    advance(2900);
    expect(onTimeout).not.toHaveBeenCalled();
    advance(100);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it.each(["mousedown", "touchstart", "focus"])("evento %s conta como atividade", (name) => {
    const { result } = renderHook(() => useIdleTimer({ warnAfterMs: 1000, timeoutMs: 3000 }));
    advance(1000);
    expect(result.current.isWarning).toBe(true);
    act(() => { window.dispatchEvent(new Event(name)); });
    expect(result.current.isWarning).toBe(false);
  });

  it("voltar à aba (visibilitychange visible) conta como atividade", () => {
    const { result } = renderHook(() => useIdleTimer({ warnAfterMs: 1000, timeoutMs: 3000 }));
    advance(1000);
    expect(result.current.isWarning).toBe(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(result.current.isWarning).toBe(false);
  });

  it("mousemove em rajada é limitado (throttle) mas ainda reinicia depois", () => {
    const onTimeout = vi.fn();
    renderHook(() => useIdleTimer({ warnAfterMs: 0, timeoutMs: 3000, onTimeout }));
    advance(2500);
    act(() => { window.dispatchEvent(new Event("mousemove")); });
    advance(2900);
    expect(onTimeout).not.toHaveBeenCalled();
    advance(200);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("não reinicia após o timeout até reset() explícito", () => {
    const onTimeout = vi.fn();
    const { result } = renderHook(() => useIdleTimer({ warnAfterMs: 0, timeoutMs: 1000, onTimeout }));
    advance(1000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    act(() => { window.dispatchEvent(new Event("keydown")); });
    advance(5000);
    expect(onTimeout).toHaveBeenCalledTimes(1);

    act(() => { result.current.reset(); });
    advance(1000);
    expect(onTimeout).toHaveBeenCalledTimes(2);
  });

  it("enabled=false ou timeoutMs=0 desabilita tudo", () => {
    const onWarn = vi.fn();
    const onTimeout = vi.fn();
    renderHook(() => useIdleTimer({ warnAfterMs: 1000, timeoutMs: 3000, onWarn, onTimeout, enabled: false }));
    renderHook(() => useIdleTimer({ warnAfterMs: 1000, timeoutMs: 0, onWarn, onTimeout }));
    advance(10000);
    expect(onWarn).not.toHaveBeenCalled();
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("limpa timers e listeners ao desmontar", () => {
    const onTimeout = vi.fn();
    const { unmount } = renderHook(() => useIdleTimer({ warnAfterMs: 1000, timeoutMs: 3000, onTimeout }));
    unmount();
    advance(10000);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("usa o callback mais recente sem reiniciar a contagem", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ cb }) => useIdleTimer({ warnAfterMs: 0, timeoutMs: 1000, onTimeout: cb }), {
      initialProps: { cb: first },
    });
    advance(500);
    rerender({ cb: second });
    advance(500);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
