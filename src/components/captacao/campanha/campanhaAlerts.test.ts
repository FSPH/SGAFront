import { describe, expect, it } from "vitest";
import { campanhaAlerts, campanhaClock, campanhaPace, type AlertCampaign } from "./campanhaAlerts";
import { makeCampanha } from "./testFixtures";

const base = (p: Partial<AlertCampaign> & { attended?: number; noShow?: number; totalAgendas?: number } = {}): AlertCampaign => {
  const { attended = 200, noShow = 5, totalAgendas = 2, ...rest } = p;
  const c = makeCampanha();
  return {
    ...c,
    startsOn: "2026-11-01", endsOn: "2026-11-30", goalDonors: 300, bookingClosesAt: null,
    indicators: { ...c.indicators, totalAgendas, attended, noShow, progress: { ...c.indicators.progress, donors: { goal: 300, value: attended, pct: null } } },
    ...rest,
  };
};
const at = (iso: string) => new Date(iso);
// 16/11 12:00 em São Paulo: dia 16 de 30 (esperado linear 160).
const MID = at("2026-11-16T15:00:00Z");

describe("campanhaClock", () => {
  it("calcula dias no fuso da campanha", () => {
    expect(campanhaClock(base(), MID)).toEqual({ totalDays: 30, elapsedDays: 16, remainingDays: 14, daysToEnd: 14 });
    expect(campanhaClock(base(), at("2026-10-20T15:00:00Z")).elapsedDays).toBe(0);
    expect(campanhaClock(base(), at("2026-12-05T15:00:00Z"))).toMatchObject({ elapsedDays: 30, remainingDays: 0, daysToEnd: -5 });
    // 01/12 01:00 UTC ainda é 30/11 em São Paulo
    expect(campanhaClock(base(), at("2026-12-01T01:00:00Z")).daysToEnd).toBe(0);
    expect(campanhaClock(base({ timezone: "Invalido/Zona" }), MID).elapsedDays).toBe(16);
  });
});

describe("campanhaPace", () => {
  it("deriva ritmo, necessário, projeção e comparecimento", () => {
    const p = campanhaPace(base({ attended: 160, noShow: 40 }), MID);
    expect(p.perDay).toBe(10);
    expect(p.neededPerDay).toBeCloseTo(10);
    expect(p.projection).toBe(300);
    expect(p.attendancePct).toBe(80);
  });
  it("meta atingida: necessário 0", () => {
    expect(campanhaPace(base({ attended: 400 }), MID).neededPerDay).toBe(0);
  });
  it("null quando não iniciada, sem dias restantes ou sem comparecimentos", () => {
    expect(campanhaPace(base(), at("2026-10-20T15:00:00Z"))).toEqual({ perDay: null, neededPerDay: null, projection: null, attendancePct: null });
    expect(campanhaPace(base({ attended: 0, noShow: 0 }), at("2026-11-30T15:00:00Z"))).toMatchObject({ neededPerDay: null, attendancePct: null });
  });
});

describe("campanhaAlerts", () => {
  it("sem alertas quando tudo vai bem", () => {
    expect(campanhaAlerts(base({ attended: 200 }), MID)).toEqual([]);
  });
  it("termina em até 3 dias / hoje", () => {
    expect(campanhaAlerts(base({ attended: 300 }), at("2026-11-27T15:00:00Z")).map((a) => a.message)).toEqual(["A campanha termina em 3 dias."]);
    expect(campanhaAlerts(base({ attended: 300 }), at("2026-11-29T15:00:00Z"))[0].message).toBe("A campanha termina em 1 dia.");
    expect(campanhaAlerts(base({ attended: 300 }), at("2026-11-30T15:00:00Z"))[0].message).toBe("A campanha termina hoje.");
    expect(campanhaAlerts(base({ attended: 300 }), at("2026-11-26T15:00:00Z"))).toEqual([]);
  });
  it("inscrições fecham em até 48h, no fuso da campanha", () => {
    const c = base({ bookingClosesAt: "2026-11-17T21:30:00.000Z" });
    const [a] = campanhaAlerts(c, MID);
    expect(a).toMatchObject({ id: "booking-closing", tone: "warn" });
    expect(a.message).toContain("17/11/2026");
    expect(a.message).toContain("18:30");
    expect(campanhaAlerts(base({ bookingClosesAt: "2026-11-20T21:30:00.000Z" }), MID)).toEqual([]);
    expect(campanhaAlerts(base({ bookingClosesAt: "2026-11-15T21:30:00.000Z" }), MID)).toEqual([]);
    expect(campanhaAlerts(base({ bookingClosesAt: "lixo" }), MID)).toEqual([]);
  });
  it("ritmo abaixo do necessário só em ACTIVE e iniciada, com os números na mensagem", () => {
    const slow = campanhaAlerts(base({ attended: 50, noShow: 0 }), MID);
    expect(slow).toHaveLength(1);
    expect(slow[0]).toMatchObject({ id: "donors-pace", tone: "danger", title: "ritmo abaixo do necessário" });
    // 50 em 16 dias = 3,1/dia; faltam 250 em 14 dias = 17,9/dia
    expect(slow[0].message).toBe("Para bater a meta são precisos 17,9 participantes por dia; o ritmo atual é 3,1.");
    expect(campanhaAlerts(base({ attended: 150, noShow: 0 }), MID).map((a) => a.id)).toEqual(["donors-pace"]); // 9,4 < 10,7
    expect(campanhaAlerts(base({ attended: 160, noShow: 0 }), MID)).toEqual([]); // 10 >= 10
    expect(campanhaAlerts(base({ attended: 50, effectiveStatus: "PAUSED" }), MID)).toEqual([]);
    expect(campanhaAlerts(base({ attended: 0, noShow: 0 }), at("2026-11-01T15:00:00Z"))).toEqual([]); // 1o dia: sem avaliação
    expect(campanhaAlerts(base({ attended: 0, noShow: 0 }), at("2026-10-20T15:00:00Z"))).toEqual([]);
    expect(campanhaAlerts(base({ attended: 0, noShow: 0, goalDonors: 0 }), MID)).toEqual([]);
  });
  it("taxa de comparecimento em queda: amostra mínima, limiar e só ACTIVE", () => {
    const low = campanhaAlerts(base({ attended: 200, noShow: 100 }), MID);
    expect(low).toHaveLength(1);
    expect(low[0]).toMatchObject({ id: "attendance-drop", tone: "warn", title: "taxa de comparecimento em queda" });
    expect(low[0].message).toContain("67%");
    expect(campanhaAlerts(base({ attended: 200, noShow: 60 }), MID)).toEqual([]); // 77%
    expect(campanhaAlerts(base({ attended: 1, noShow: 3 }), at("2026-11-01T15:00:00Z"))).toEqual([]); // amostra pequena
    expect(campanhaAlerts(base({ attended: 200, noShow: 100, effectiveStatus: "PAUSED" }), MID)).toEqual([]);
  });
  it("ACTIVE sem agendas", () => {
    expect(campanhaAlerts(base({ totalAgendas: 0 }), MID).map((a) => a.id)).toEqual(["no-agendas"]);
    expect(campanhaAlerts(base({ totalAgendas: 0, effectiveStatus: "PAUSED" }), MID)).toEqual([]);
  });
  it("rascunho, encerrada e cancelada não geram alerta", () => {
    for (const s of ["DRAFT", "ENDED", "CANCELLED"] as const) {
      expect(campanhaAlerts(base({ effectiveStatus: s, totalAgendas: 0, attended: 0, noShow: 0 }), MID)).toEqual([]);
    }
  });
});
