import { describe, it, expect, vi, beforeEach } from "vitest";

const apiClient = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiClient", () => ({ apiClient }));
import { liveService } from "./liveService";

const ok = {
  generatedAt: "2026-10-19T13:00:00.000Z",
  kpis: { waiting: 0, waitingPriority: 0, inService: 0, calledNow: 0, avgWaitMin: 0, targetMin: null, maxWait: null, finished: 0, finishedPct: null, absent: 0, absentLastHour: 0 },
  stages: [], rooms: [], alerts: [], rhythm: { emitted: 0, finished: 0, withinTargetPct: null, series: [] },
};

beforeEach(() => apiClient.mockReset());

describe("liveService.get", () => {
  it("chama /api/live (todas) ou com unitId e devolve o contrato validado", async () => {
    apiClient.mockResolvedValue(ok);
    expect(await liveService.get()).toEqual(ok);
    expect(apiClient).toHaveBeenLastCalledWith("/api/live");
    await liveService.get(3);
    expect(apiClient).toHaveBeenLastCalledWith("/api/live?unitId=3");
    await liveService.get(3, 7);
    expect(apiClient).toHaveBeenLastCalledWith("/api/live?unitId=3&serviceId=7");
    await liveService.get(undefined, 7);
    expect(apiClient).toHaveBeenLastCalledWith("/api/live?serviceId=7");
  });

  it("resposta fora do contrato vira erro", async () => {
    apiClient.mockResolvedValue({ nope: true });
    await expect(liveService.get()).rejects.toThrow("Resposta inválida");
  });
});
