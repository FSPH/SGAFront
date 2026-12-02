import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

// Fase 4 do banco: os textos/emojis de prioridade por painel (priority_text_1..4 / priority_emoji_1..4) nunca chegavam
// ao Display (ele usa os Tipos de Prioridade) e as colunas foram removidas: o formulário não tem mais essa aba e o
// payload não as envia.
const apiClient = vi.fn();
vi.mock("@/lib/apiClient", () => ({ apiClient: (...args: unknown[]) => apiClient(...args) }));
vi.mock("@/hooks/useWebSocket", () => ({ useWebSocket: () => ({}) }));
vi.mock("@/hooks/useFetch", () => ({
  useFetch: (url: string) => ({
    data: url.includes("services") ? [{ id: 5, name: "Triagem", prefix: "T", color: "#000" }] : [],
    loading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

import AdminDisplayPanels from "./AdminDisplayPanels";

beforeEach(() => apiClient.mockResolvedValue({}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AdminDisplayPanels sem os textos de prioridade legados", () => {
  it("o formulário tem só Informações e Mídia", () => {
    render(<AdminDisplayPanels />);
    fireEvent.click(screen.getByRole("button", { name: /Novo Painel/ }));
    expect(screen.getByRole("tab", { name: "Informações" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Prioridades" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
  });
});
