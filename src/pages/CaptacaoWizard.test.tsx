import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({ adminService: { getUnits: vi.fn(), getServices: vi.fn() } }));
vi.mock("@/components/captacao/wizard/AgendaWizard", () => ({
  AgendaWizard: ({ initialAgenda, onDone, onCancel }: { initialAgenda: unknown; onDone: (a: unknown) => void; onCancel: () => void }) => (
    <div>
      <p data-testid="initial">{String(initialAgenda)}</p>
      <button type="button" onClick={() => onDone({ id: 1, name: "Nova", status: "DRAFT" })}>concluir</button>
      <button type="button" onClick={onCancel}>cancelar</button>
    </div>
  ),
}));

import { adminService } from "@/services/adminService";
import { units, services } from "@/components/captacao/testFixtures";
import CaptacaoWizardPage from "./CaptacaoWizard";

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

const setup = () => {
  vi.mocked(adminService.getUnits).mockResolvedValue(units as never);
  vi.mocked(adminService.getServices).mockResolvedValue(services as never);
  return render(
    <MemoryRouter initialEntries={["/captacao/agendas/nova"]}>
      <Routes>
        <Route path="/captacao/agendas/nova" element={<CaptacaoWizardPage />} />
        <Route path="/captacao/agendas" element={<p>lista de agendas</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

describe("CaptacaoWizardPage (só criar)", () => {
  it("abre o wizard sem agenda inicial, com o título Nova agenda", async () => {
    setup();
    expect(await screen.findByTestId("initial")).toHaveTextContent("null");
    expect(screen.getByRole("heading", { level: 1, name: "Nova agenda" })).toBeInTheDocument();
  });

  it("cancelar volta à lista", async () => {
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "cancelar" }));
    expect(await screen.findByText("lista de agendas")).toBeInTheDocument();
  });

  it("concluir avisa e volta à lista depois de um instante; sair antes cancela o redirecionamento", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
    const { unmount } = setup();
    fireEvent.click(await screen.findByRole("button", { name: "concluir" }));
    expect(await screen.findByText("Agenda salva")).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(await screen.findByText("lista de agendas")).toBeInTheDocument();
    cleanup();
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "concluir" }));
    const clear = vi.spyOn(globalThis, "clearTimeout");
    unmount();
    cleanup();
    expect(clear).toHaveBeenCalled();
  });
});
