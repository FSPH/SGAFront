import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { TurnstileWidget } from "./TurnstileWidget";

type W = Window & { turnstile?: unknown };
afterEach(() => {
  cleanup();
  delete (window as W).turnstile;
  document.head.querySelectorAll("script").forEach((s) => s.remove());
});

describe("TurnstileWidget", () => {
  it("sem site key mostra o aviso e NÃO carrega script externo", () => {
    render(<TurnstileWidget onToken={vi.fn()} siteKey="" />);
    expect(screen.getByRole("note")).toHaveTextContent(/VITE_TURNSTILE_SITEKEY/);
    expect(document.head.querySelector("script[src*='challenges.cloudflare.com']")).toBeNull();
  });

  it("com site key carrega o script oficial sob demanda e renderiza o widget; token chega ao callback", async () => {
    const turnstile = { render: vi.fn(() => "w1"), reset: vi.fn(), remove: vi.fn() };
    const onToken = vi.fn();
    const { rerender, unmount } = render(<TurnstileWidget onToken={onToken} siteKey="key-123" resetSignal={0} />);
    const script = document.head.querySelector("script[src*='challenges.cloudflare.com/turnstile/v0/api.js']") as HTMLScriptElement;
    expect(script).not.toBeNull();
    (window as W).turnstile = turnstile;
    script.onload?.(new Event("load"));
    await waitFor(() => expect(turnstile.render).toHaveBeenCalled());
    const opts = (turnstile.render.mock.calls[0] as unknown as [HTMLElement, Record<string, unknown>])[1];
    expect(opts.sitekey).toBe("key-123");
    (opts.callback as (t: string) => void)("tok");
    expect(onToken).toHaveBeenLastCalledWith("tok");
    (opts["expired-callback"] as () => void)();
    expect(onToken).toHaveBeenLastCalledWith(null);

    rerender(<TurnstileWidget onToken={onToken} siteKey="key-123" resetSignal={1} />);
    expect(turnstile.reset).toHaveBeenCalledWith("w1");
    unmount();
    expect(turnstile.remove).toHaveBeenCalledWith("w1");
  });

  it("falha ao carregar o script mostra erro com tentar novamente", async () => {
    render(<TurnstileWidget onToken={vi.fn()} siteKey="key-err" />);
    const script = document.head.querySelector("script[src*='challenges.cloudflare.com']") as HTMLScriptElement;
    script.onerror?.(new Event("error"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Não foi possível carregar a verificação/);
    expect(screen.getByRole("button", { name: /Tentar novamente/ })).toBeInTheDocument();
  });
});
