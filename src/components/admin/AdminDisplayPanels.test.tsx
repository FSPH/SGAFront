import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/hooks/useWebSocket", () => ({ useWebSocket: () => ({ isConnected: true }) }));
vi.mock("@/hooks/useAdminData", () => ({
  useAdminData: () => ({
    units: [{ id: 1, name: "HEMOSE" }, { id: 2, name: "Lagarto" }],
    services: [
      { id: 10, name: "Doação de sangue", prefix: "DS", color: "#2563EB", unit_id: 1, is_active: 1 },
      { id: 11, name: "Cadastro", prefix: "CD", color: "#0EA5E9", unit_id: 1, is_active: 1 },
    ],
    rooms: [
      { id: 100, unit_id: 1, name: "Coleta 1", room_type: "sala", services: [{ id: 10, name: "Doação de sangue" }] },
      { id: 101, unit_id: 1, name: "Recepção 1", room_type: "guiche", services: [{ id: 11, name: "Cadastro" }] },
    ],
  }),
}));
vi.mock("@/services/adminService", () => ({
  adminService: {
    getDisplayPanels: vi.fn(), createDisplayPanel: vi.fn(), updateDisplayPanel: vi.fn(), toggleDisplayPanel: vi.fn(), deleteDisplayPanel: vi.fn(),
    getPanelVideos: vi.fn(), uploadPanelVideo: vi.fn(), deletePanelVideo: vi.fn(),
  },
}));

import { adminService } from "@/services/adminService";
import AdminDisplayPanels from "./AdminDisplayPanels";

const panels = [
  { id: 1, name: "Painel recepção", is_active: 1, unit_id: 1, media_type: "youtube", media_url: "https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1", video_playlist: [], youtube_loop: true, play_media_audio: false, service_ids: [], room_ids: [101], services: [], rooms: [{ id: 101, name: "Recepção 1" }] },
  { id: 2, name: "Painel coleta", is_active: 0, unit_id: 1, media_type: "video", media_url: "", video_playlist: ["/videos/P/a.mp4"], service_ids: [10], room_ids: [], services: [{ id: 10, name: "Doação de sangue" }], rooms: [] },
];
const videos = [1, 2, 3, 4, 5].map((n) => ({ url: `/videos/P/v${n}.mp4`, name: `Painel_1 - v${n}.mp4` }));

beforeEach(() => {
  vi.mocked(adminService.getDisplayPanels).mockResolvedValue(panels as never);
  vi.mocked(adminService.getPanelVideos).mockResolvedValue(videos);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const view = async () => { render(<AdminDisplayPanels />); await screen.findByText("Painel recepção"); };

describe("AdminDisplayPanels", () => {
  it("tabela com serviços, salas, mídia e situação", async () => {
    await view();
    expect(screen.getByRole("heading", { level: 1, name: "Painéis de TV" })).toBeInTheDocument();
    expect(screen.getByText("Todos os serviços")).toBeInTheDocument();
    expect(screen.getByText("Recepção 1")).toBeInTheDocument();
    expect(screen.getByText("YouTube")).toBeInTheDocument();
    expect(screen.getByText("Vídeos enviados · 1 vídeo")).toBeInTheDocument();
    expect(screen.getByText("Inativo")).toBeInTheDocument();
  });

  it("novo painel com 'todos' grava listas vazias, unidade e o link de incorporação", async () => {
    vi.mocked(adminService.createDisplayPanel).mockResolvedValue({ id: 9 });
    await view();
    fireEvent.click(screen.getAllByRole("button", { name: /Novo painel/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Novo painel" });
    fireEvent.change(within(panel).getByLabelText("Nome do painel *"), { target: { value: "Painel triagem" } });
    // painel novo começa sem vídeo (QA F25): o link precisa ser informado
    fireEvent.change(within(panel).getByLabelText(/Link do vídeo/), { target: { value: "https://www.youtube.com/watch?v=jfKfPfyJRdk" } });
    expect(within(panel).getByText(/vai chamar senhas de todos os serviços da unidade/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar painel" }));
    await waitFor(() => expect(adminService.createDisplayPanel).toHaveBeenCalled());
    expect(vi.mocked(adminService.createDisplayPanel).mock.calls[0][0]).toMatchObject({
      name: "Painel triagem", unit_id: 1, service_ids: [], room_ids: [], media_type: "youtube", youtube_loop: true,
      media_url: expect.stringContaining("/embed/jfKfPfyJRdk"),
    });
  });

  it("escolher serviços filtra as salas; sem marcar nada avisa e leva à aba Chamadas", async () => {
    await view();
    fireEvent.click(screen.getAllByRole("button", { name: /Novo painel/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Novo painel" });
    fireEvent.change(within(panel).getByLabelText("Nome do painel *"), { target: { value: "Painel P" } });
    fireEvent.click(within(panel).getByRole("radio", { name: "Escolher serviços" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar painel" }));
    expect(await within(panel).findByText(/Marque pelo menos um serviço/)).toBeInTheDocument();
    expect(adminService.createDisplayPanel).not.toHaveBeenCalled();

    fireEvent.click(within(panel).getByRole("checkbox", { name: /Doação de sangue/ }));
    fireEvent.click(within(panel).getByRole("radio", { name: "Escolher salas" }));
    expect(within(panel).getByRole("checkbox", { name: /Coleta 1/ })).toBeInTheDocument();
    expect(within(panel).queryByRole("checkbox", { name: /Recepção 1/ })).not.toBeInTheDocument(); // atende só Cadastro
    fireEvent.click(within(panel).getByRole("checkbox", { name: /Coleta 1/ }));
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar painel" }));
    await waitFor(() => expect(adminService.createDisplayPanel).toHaveBeenCalledWith(expect.objectContaining({ service_ids: [10], room_ids: [100] })));
  });

  it("Mídia: painel novo não envia vídeo; link inválido do YouTube é recusado", async () => {
    await view();
    fireEvent.click(screen.getAllByRole("button", { name: /Novo painel/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Novo painel" });
    fireEvent.change(within(panel).getByLabelText("Nome do painel *"), { target: { value: "Painel P" } });
    fireEvent.click(within(panel).getByRole("tab", { name: /Mídia/ }));
    fireEvent.click(within(panel).getByRole("radio", { name: /Alternado/ }));
    expect(within(panel).getByRole("button", { name: /Enviar vídeo/ })).toBeDisabled();
    expect(within(panel).getByText("Salve o painel primeiro para poder enviar vídeos.")).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText("Link do vídeo"), { target: { value: "https://exemplo.com/x" } });
    expect(within(panel).getByText(/Link não reconhecido/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar painel" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent(/Link não reconhecido/);
    expect(adminService.createDisplayPanel).not.toHaveBeenCalled();
  });

  it("painel salvo: envia vídeo, monta a programação (máx. 4, reordena) e grava", async () => {
    vi.mocked(adminService.uploadPanelVideo).mockResolvedValue(undefined);
    vi.mocked(adminService.updateDisplayPanel).mockResolvedValue({});
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Editar painel Painel coleta" }));
    const panel = screen.getByRole("complementary", { name: "Editar painel" });
    fireEvent.click(within(panel).getByRole("tab", { name: /Mídia/ }));
    const input = within(panel).getByLabelText("Arquivo de vídeo") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "novo.mp4", { type: "video/mp4" })] } });
    await waitFor(() => expect(adminService.uploadPanelVideo).toHaveBeenCalledWith(2, expect.any(File)));

    const pick = (n: number) => fireEvent.click(within(panel).getByRole("button", { name: `v${n}.mp4`, pressed: false }));
    expect(within(panel).getByText("1 de 4 na programação")).toBeInTheDocument(); // já tinha a.mp4
    pick(1); pick(2);
    expect(within(panel).getByText("3 de 4 na programação")).toBeInTheDocument();
    pick(3);
    pick(4); // quinto: passa do limite
    expect(await within(panel).findByText(/já tem 4 vídeos/)).toBeInTheDocument();
    expect(within(panel).getByText("4 de 4 na programação")).toBeInTheDocument();

    fireEvent.click(within(panel).getAllByRole("button", { name: "Subir" })[1]); // v1 sobe para antes de a.mp4
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar painel" }));
    await waitFor(() => expect(adminService.updateDisplayPanel).toHaveBeenCalled());
    const [id, body] = vi.mocked(adminService.updateDisplayPanel).mock.calls[0];
    expect(id).toBe(2);
    expect(body.video_playlist).toEqual(["/videos/P/a.mp4", "/videos/P/v1.mp4", "/videos/P/v2.mp4", "/videos/P/v3.mp4"].map((u, k, a) => (k === 0 ? a[1] : k === 1 ? a[0] : u)));
    expect(body).toMatchObject({ media_type: "video", media_url: "", service_ids: [10], room_ids: [] });
  });

  it("apagar vídeo da biblioteca pede confirmação e o tira da programação", async () => {
    vi.mocked(adminService.deletePanelVideo).mockResolvedValue({});
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Editar painel Painel coleta" }));
    const panel = screen.getByRole("complementary", { name: "Editar painel" });
    fireEvent.click(within(panel).getByRole("tab", { name: /Mídia/ }));
    fireEvent.click(within(panel).getByRole("button", { name: "Apagar v2.mp4" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("sai da programação de todos os painéis");
    fireEvent.click(within(dlg).getByRole("button", { name: "Apagar vídeo" }));
    await waitFor(() => expect(adminService.deletePanelVideo).toHaveBeenCalledWith("/videos/P/v2.mp4"));
  });

  it("copiar link, desativar e excluir", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    vi.mocked(adminService.toggleDisplayPanel).mockResolvedValue({});
    vi.mocked(adminService.deleteDisplayPanel).mockResolvedValue({});
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Copiar link do painel Painel recepção" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/#\/display\/1$/)));
    fireEvent.click(screen.getByRole("button", { name: "Desativar painel Painel recepção" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desativar" }));
    await waitFor(() => expect(adminService.toggleDisplayPanel).toHaveBeenCalledWith(1));
    expect(await screen.findByRole("status")).toHaveTextContent(/link dele ficou fora do ar/);
    fireEvent.click(screen.getByRole("button", { name: "Excluir painel Painel recepção" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Excluir painel" }));
    await waitFor(() => expect(adminService.deleteDisplayPanel).toHaveBeenCalledWith(1));
  });
});
