import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({ adminService: { getUnits: vi.fn(), getServices: vi.fn(), getPriorityTypes: vi.fn() } }));
vi.mock("@/services/captacaoService", () => ({ captacaoService: { listDayAppointments: vi.fn(), searchDayAppointments: vi.fn() } }));
const access = vi.hoisted(() => ({ value: { management: false, attendance: true } }));
vi.mock("@/utils/routePermissions", () => ({ captacaoAccess: () => access.value }));

import { adminService } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { services, units } from "@/components/captacao/testFixtures";
import RecepcaoPage from "./Recepcao";

afterEach(() => { cleanup(); vi.resetAllMocks(); access.value = { management: false, attendance: true }; });

const setup = () => {
  vi.mocked(adminService.getUnits).mockResolvedValue([...units, { id: 3, name: "Inativa", is_active: 0 }] as never);
  vi.mocked(adminService.getServices).mockResolvedValue(services as never);
  vi.mocked(adminService.getPriorityTypes).mockResolvedValue([
    { code: "IDOSO", name: "Idoso", emoji: "", description: "", is_active: 1 },
    { code: "scheduled", name: "Agendado", emoji: "", description: "", is_active: 1 },
    { code: "OFF", name: "Off", emoji: "", description: "", is_active: 0 },
  ] as never);
  vi.mocked(captacaoService.listDayAppointments).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
  return render(<RecepcaoPage />);
};

describe("Recepção", () => {
  it("abre na senha avulsa com a escolha de unidade (sem pré-seleção) e sem unidades inativas", async () => {
    setup();
    expect(await screen.findByRole("tab", { name: /Demanda espontânea/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("group", { name: "Unidade" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Nome do doador/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Inativa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Inativa" })).not.toBeInTheDocument();
  });

  it("mostra relógio e data em pt-BR no cabeçalho", async () => {
    setup();
    await screen.findByRole("tab", { name: /Demanda espontânea/ });
    expect(screen.getByText(/^[A-ZÀ-Ú][a-zçé-]+(-feira)?, \d{1,2} de [a-zç]+$/)).toBeInTheDocument();
    expect(screen.getAllByText(/^\d{2}:\d{2}$/).length).toBeGreaterThan(0);
  });

  it("aba Agendados do dia renderiza a lista e foca a busca", async () => {
    setup();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /Agendado/ }), { button: 0 });
    await waitFor(() => expect(screen.getByLabelText("Nome, CPF ou e-mail")).toHaveFocus());
    expect(captacaoService.listDayAppointments).toHaveBeenCalled();
  });

  it("quem só tem a permissão da Recepção vê apenas a senha avulsa, com aviso", async () => {
    access.value = { management: false, attendance: false };
    setup();
    expect(await screen.findByRole("group", { name: "Unidade" })).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByText(/não está disponível para o seu perfil/)).toBeInTheDocument();
  });

  it("erro ao carregar o catálogo é mostrado", async () => {
    vi.mocked(adminService.getUnits).mockRejectedValue(new Error("Falhou"));
    vi.mocked(adminService.getServices).mockResolvedValue([] as never);
    vi.mocked(adminService.getPriorityTypes).mockResolvedValue([] as never);
    render(<RecepcaoPage />);
    expect(await screen.findByText(/Falhou/)).toBeInTheDocument();
  });
});
