import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.fn();
vi.mock("@/lib/apiClient", () => ({ apiClient: (...a: unknown[]) => api(...a) }));
vi.mock("@/lib/empresa", () => ({ resolveEmpresaSlug: () => "padrao" }));

import { loadDisplayPanels } from "@/services/displayPanelsService";

describe("loadDisplayPanels", () => {
  beforeEach(() => api.mockReset());

  it("com sessão usa a lista completa do admin", async () => {
    api.mockResolvedValueOnce([{ id: 1, name: "A", media_type: "image", services: [] }]);
    expect((await loadDisplayPanels())[0].name).toBe("A");
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("sem sessão (admin recusa) cai na lista pública com ?empresa=", async () => {
    api.mockRejectedValueOnce(new Error("401")).mockResolvedValueOnce([{ id: 2, name: "TV", media_type: "video" }]);
    const panels = await loadDisplayPanels();
    expect(panels).toHaveLength(1);
    expect(api).toHaveBeenLastCalledWith("/api/display/panels?empresa=padrao", { skipAuthRedirect: true });
  });

  it("resposta inesperada vira lista vazia", async () => {
    api.mockRejectedValueOnce(new Error("401")).mockResolvedValueOnce({ error: "x" });
    expect(await loadDisplayPanels()).toEqual([]);
  });
});
