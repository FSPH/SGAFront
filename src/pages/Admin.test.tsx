import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => null }));
vi.mock("@/hooks/useWebSocket", () => ({ useWebSocket: () => ({ isConnected: true }) }));
vi.mock("@/services/adminService", () => ({
  adminService: {
    getSettings: vi.fn().mockResolvedValue(null), getUnits: vi.fn().mockResolvedValue([]), getServices: vi.fn().mockResolvedValue([]),
    getRooms: vi.fn().mockResolvedValue([]), getPriorityTypes: vi.fn().mockResolvedValue([]), getWorkflows: vi.fn().mockResolvedValue([]),
    getStats: vi.fn().mockResolvedValue(null),
  },
}));
vi.mock("@/components/analytics/AnalyticsPanel", () => ({ AnalyticsPanel: () => null }));
vi.mock("@/components/admin/AdminStats", () => ({ AdminStats: () => null }));
vi.mock("@/components/admin/AdminUnits", () => ({ AdminUnits: () => null }));
vi.mock("@/components/admin/AdminServices", () => ({ AdminServices: () => null }));
vi.mock("@/components/admin/AdminRooms", () => ({ AdminRooms: () => null }));
vi.mock("@/components/admin/AdminSettings", () => ({ AdminSettings: () => null }));
vi.mock("@/components/admin/AdminPriorities", () => ({ AdminPriorities: () => null }));
vi.mock("@/components/admin/AdminTickets", () => ({ AdminTickets: () => null }));
vi.mock("@/components/admin/AdminDisplayPanels", () => ({ default: () => null }));
vi.mock("@/components/admin/AdminWorkflows", () => ({ default: () => null }));
vi.mock("@/pages/AdminTotems", () => ({ default: () => null }));

import Admin from "./Admin";

afterEach(() => {
  cleanup();
  window.location.hash = "";
});

describe("Admin", () => {
  it("não tem mais a aba Captação (agora é módulo próprio em /captacao)", async () => {
    render(<Admin />);
    expect(await screen.findByRole("tab", { name: /Estatísticas/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Configurações/ })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Captação/ })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Estatísticas/ })).toHaveAttribute("aria-selected", "true");
  });

  it("abre direto na aba Configurações com #/admin?tab=settings (atalho do wizard da Captação)", async () => {
    window.location.hash = "#/admin?tab=settings";
    render(<Admin />);
    expect(await screen.findByRole("tab", { name: /Configurações/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Estatísticas/ })).toHaveAttribute("aria-selected", "false");
  });

  it("aba desconhecida na URL cai nas Estatísticas", async () => {
    window.location.hash = "#/admin?tab=inexistente";
    render(<Admin />);
    expect(await screen.findByRole("tab", { name: /Estatísticas/ })).toHaveAttribute("aria-selected", "true");
  });
});
