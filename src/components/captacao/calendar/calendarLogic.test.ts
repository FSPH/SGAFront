import { describe, it, expect } from "vitest";
import type { AdminDayAppointmentItem } from "@/shared/captacao";
import {
  addDays, addMonths, chipLabel, groupByDay, hourBounds, layoutEvents, longDateWithWeekday, matchesName, minutesOfDay, periodTitle, shiftAnchor, startOfWeek, visibleRange,
} from "./calendarLogic";

const it_ = (p: Partial<AdminDayAppointmentItem> = {}): AdminDayAppointmentItem => ({
  id: 1, agendaId: 7, slotStart: "2026-11-03T12:30:00.000Z", slotDate: "2026-11-03", status: "AGENDADO", donorName: "Maria Souza",
  donorCpf: "***.456.789-**", createdAt: "2026-11-01T10:00:00Z", confirmExpiresAt: null, confirmedAt: null, cancelledAt: null,
  anonymized: false, agendaName: "Doação", agendaTimezone: "America/Sao_Paulo", unitId: 1, serviceId: 10, ...p,
});

describe("períodos", () => {
  it("datas: soma de dias, semana começa no domingo, meses com clamp", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(startOfWeek("2026-11-03")).toBe("2026-11-01");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });

  it("período visível: dia 1, semana 7 (dom–sáb), mês 42 começando no domingo da semana do dia 1", () => {
    expect(visibleRange("day", "2026-11-03")).toMatchObject({ from: "2026-11-03", to: "2026-11-03" });
    expect(visibleRange("week", "2026-11-03")).toMatchObject({ from: "2026-11-01", to: "2026-11-07" });
    const m = visibleRange("month", "2026-11-18");
    expect(m.days).toHaveLength(42);
    expect(m.from).toBe("2026-11-01");
    expect(m.to).toBe("2026-12-12");
    expect(visibleRange("month", "2026-10-10").from).toBe("2026-09-27");
  });

  it("navegação: dia ±1, semana ±7, mês vai para o dia 1 do mês vizinho", () => {
    expect(shiftAnchor("day", "2026-11-03", -1)).toBe("2026-11-02");
    expect(shiftAnchor("week", "2026-11-03", 1)).toBe("2026-11-10");
    expect(shiftAnchor("month", "2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftAnchor("month", "2026-01-31", -1)).toBe("2025-12-01");
  });

  it("títulos", () => {
    expect(periodTitle("month", "2026-11-03")).toBe("novembro de 2026");
    expect(periodTitle("week", "2026-11-03")).toBe("1 – 7 nov 2026");
    expect(periodTitle("week", "2026-11-09")).toBe("8 – 14 nov 2026");
    expect(periodTitle("week", "2026-10-30")).toBe("25 – 31 out 2026");
    expect(periodTitle("week", "2026-11-02")).toBe("1 – 7 nov 2026");
    expect(periodTitle("week", "2026-12-31")).toBe("27 dez 2026 – 2 jan 2027");
    expect(periodTitle("week", "2026-12-01")).toBe("29 nov – 5 dez 2026");
    expect(periodTitle("day", "2026-11-03")).toBe("terça, 3 de novembro");
    expect(longDateWithWeekday("2026-11-07")).toBe("sábado, 7 de novembro de 2026");
  });
});

describe("fuso da agenda", () => {
  it("minutos do dia e agrupamento por dia usam o fuso da própria agenda", () => {
    expect(minutesOfDay("2026-11-03T12:30:00Z", "America/Sao_Paulo")).toBe(9 * 60 + 30);
    expect(minutesOfDay("2026-11-03T12:30:00Z", "America/Manaus")).toBe(8 * 60 + 30);
    // 01:30Z ainda é o dia anterior em São Paulo (22:30)
    const g = groupByDay([it_({ slotStart: "2026-11-04T01:30:00Z" })]);
    expect([...g.keys()]).toEqual(["2026-11-03"]);
    expect(minutesOfDay("2026-11-04T01:30:00Z", "America/Sao_Paulo")).toBe(22 * 60 + 30);
  });
});

describe("posicionamento", () => {
  it("mesmo horário fica lado a lado; sem sobreposição ocupa a largura toda", () => {
    const a = it_({ id: 1, slotStart: "2026-11-03T12:00:00Z" }); // 09:00
    const b = it_({ id: 2, slotStart: "2026-11-03T12:00:00Z" });
    const c = it_({ id: 3, slotStart: "2026-11-03T13:00:00Z" }); // 10:00, depois do fim (09:30)
    const out = layoutEvents([c, b, a]);
    expect(out.map((e) => [e.item.id, e.col, e.cols])).toEqual([[1, 0, 2], [2, 1, 2], [3, 0, 1]]);
    expect(out[0].startMin).toBe(540);
  });

  it("horários dentro da duração de 30 min se sobrepõem; a coluna livre é reaproveitada", () => {
    const out = layoutEvents([
      it_({ id: 1, slotStart: "2026-11-03T12:00:00Z" }), // 09:00-09:30
      it_({ id: 2, slotStart: "2026-11-03T12:15:00Z" }), // 09:15-09:45 (col 1)
      it_({ id: 3, slotStart: "2026-11-03T12:30:00Z" }), // 09:30 -> col 0 livre
    ]);
    expect(out.map((e) => [e.item.id, e.col, e.cols])).toEqual([[1, 0, 2], [2, 1, 2], [3, 0, 2]]);
  });

  it("faixa de horas: 06–22 por padrão e amplia para caber agendamentos fora dela", () => {
    expect(hourBounds([])).toEqual({ startHour: 6, endHour: 22 });
    expect(hourBounds([9 * 60])).toEqual({ startHour: 6, endHour: 22 });
    expect(hourBounds([5 * 60 + 30, 22 * 60 + 30])).toEqual({ startHour: 5, endHour: 23 });
    expect(hourBounds([23 * 60 + 45])).toEqual({ startHour: 6, endHour: 24 });
  });
});

describe("filtro e rótulos", () => {
  it("busca por nome ignora acento e caixa e não casa anonimizado", () => {
    expect(matchesName(it_({ donorName: "João Álvares" }), "joao alv")).toBe(true);
    expect(matchesName(it_({ donorName: "João" }), "maria")).toBe(false);
    expect(matchesName(it_({ anonymized: true, donorName: "João" }), "joao")).toBe(false);
    expect(matchesName(it_(), "  ")).toBe(true);
  });

  it("chips com singular/plural", () => {
    expect(chipLabel("AGENDADO", 5)).toBe("5 agendados");
    expect(chipLabel("COMPARECEU", 1)).toBe("1 compareceu");
    expect(chipLabel("COMPARECEU", 2)).toBe("2 compareceram");
    expect(chipLabel("FALTOU", 3)).toBe("3 faltaram");
  });
});
