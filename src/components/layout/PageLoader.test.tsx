import { describe, it, expect, afterEach, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { PageLoader } from "./PageLoader";
import { TopProgressBar } from "./TopProgressBar";
import { requestFinished, requestStarted, resetRequestActivityForTests } from "@/lib/requestActivity";
import { Button } from "@/components/ui/button";
import { ListSkeleton } from "@/components/admin/crud/ListSkeleton";

vi.mock("@/asssets/logos/logo-sga.png", () => ({ default: "logo.png" }));

afterEach(cleanup);

describe("PageLoader", () => {
  it("anuncia Carregando via role=status e aria-busy", () => {
    render(<PageLoader />);
    const el = screen.getByRole("status");
    expect(el).toHaveAttribute("aria-busy", "true");
    expect(el).toHaveTextContent("Carregando");
  });
  it("aceita rótulo próprio e variante inline", () => {
    render(<PageLoader label="Abrindo sessão" variant="inline" />);
    expect(screen.getByRole("status")).toHaveTextContent("Abrindo sessão");
    expect(screen.getByRole("status")).not.toHaveClass("h-screen");
  });
  it("o anel só anima com motion-safe (respeita prefers-reduced-motion)", () => {
    const { container } = render(<PageLoader />);
    expect(container.getElementsByClassName("motion-safe:animate-spin")[0] ?? null).not.toBeNull();
    expect(container.querySelector(".animate-spin:not([class*='motion-safe'])")).toBeNull();
  });
});

describe("Button loading", () => {
  it("desabilita, marca aria-busy e mostra spinner", () => {
    render(<Button loading>Salvar</Button>);
    const b = screen.getByRole("button", { name: "Salvar" });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute("aria-busy", "true");
    expect(b.querySelector("svg")).not.toBeNull();
  });
  it("sem loading mantém o comportamento anterior", () => {
    render(<Button>Salvar</Button>);
    const b = screen.getByRole("button", { name: "Salvar" });
    expect(b).not.toBeDisabled();
    expect(b).not.toHaveAttribute("aria-busy");
    expect(b.querySelector("svg")).toBeNull();
  });
});

describe("ListSkeleton", () => {
  it("expõe estado de carregamento acessível", () => {
    render(<ListSkeleton label="unidades" />);
    expect(screen.getByRole("status", { name: "Carregando unidades" })).toHaveAttribute("aria-busy", "true");
  });
});

describe("TopProgressBar", () => {
  afterEach(() => { resetRequestActivityForTests(); vi.useRealTimers(); });
  it("só aparece após 400 ms de requisição e some ao terminar", () => {
    vi.useFakeTimers();
    render(<TopProgressBar />);
    expect(screen.queryByTestId("top-progress")).toBeNull();
    act(() => { requestStarted(); });
    act(() => { vi.advanceTimersByTime(200); });
    expect(screen.queryByTestId("top-progress")).toBeNull();
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByTestId("top-progress")).toBeInTheDocument();
    act(() => { requestFinished(); });
    expect(screen.queryByTestId("top-progress")).toBeNull();
  });
  it("requisição rápida nunca mostra a barra", () => {
    vi.useFakeTimers();
    render(<TopProgressBar />);
    act(() => { requestStarted(); requestFinished(); vi.advanceTimersByTime(1000); });
    expect(screen.queryByTestId("top-progress")).toBeNull();
  });
});
