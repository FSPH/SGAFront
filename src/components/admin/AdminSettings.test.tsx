import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/adminService", () => ({
  adminService: { updateSettings: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import { ApiError } from "@/lib/apiClient";
import { AdminSettings } from "./AdminSettings";

const settings = {
  default_max_operators: 1,
  occupancy_timeout_s: 90,
  idle_timeout_s: 600,
  idle_warning_s: 540,
  heartbeat_interval_s: 15,
  updated_at: null,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AdminSettings", () => {
  it("mostra erro por campo na validação client-side e não chama a API", () => {
    render(<AdminSettings settings={settings} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Operadores por sala/), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    expect(screen.getByText(/Deve estar entre 1 e 50/)).toBeInTheDocument();
    expect(adminService.updateSettings).not.toHaveBeenCalled();
  });

  it("envia PUT parcial apenas com o que mudou e notifica onSaved", async () => {
    const saved = { ...settings, idle_timeout_s: 0, idle_warning_s: 0 };
    vi.mocked(adminService.updateSettings).mockResolvedValue(saved);
    const onSaved = vi.fn();
    render(<AdminSettings settings={settings} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText(/Aviso de inatividade/), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText(/Timeout de inatividade/), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(adminService.updateSettings).toHaveBeenCalledWith({ idle_timeout_s: 0, idle_warning_s: 0 });
  });

  it("exibe os erros por campo devolvidos pelo backend (400)", async () => {
    vi.mocked(adminService.updateSettings).mockRejectedValue(
      new ApiError("Dados inválidos", 400, undefined, { occupancy_timeout_s: "Valor não permitido pelo servidor" }),
    );
    render(<AdminSettings settings={settings} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Timeout de ocupação/), { target: { value: "120" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    expect(await screen.findByText("Valor não permitido pelo servidor")).toBeInTheDocument();
  });

  it("mostra carregando enquanto as configurações não chegam", () => {
    render(<AdminSettings settings={null} onSaved={vi.fn()} />);
    expect(screen.getByText(/Carregando/)).toBeInTheDocument();
  });
});
