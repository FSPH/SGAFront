import { describe, it, expect } from "vitest";
import { pendingConfirmationAlert } from "./pendingAlert";
import type { AdminDayAppointmentPage } from "@/shared/captacao";

const item = (slotStart: string) => ({ slotStart, agendaTimezone: "America/Sao_Paulo" }) as AdminDayAppointmentPage["items"][number];
const page = (total: number, items: AdminDayAppointmentPage["items"]): AdminDayAppointmentPage => ({ items, total, page: 1, limit: 20 });

describe("pendingConfirmationAlert", () => {
  it("sem pendentes não gera alerta", () => {
    expect(pendingConfirmationAlert(page(0, []))).toBeNull();
  });

  it("lista os horários distintos em ordem e usa o total no título", () => {
    const a = pendingConfirmationAlert(page(4, [item("2026-10-19T11:30:00Z"), item("2026-10-19T12:00:00Z"), item("2026-10-19T11:30:00Z"), item("2026-10-19T12:00:00Z")]));
    expect(a).toMatchObject({ kind: "info", target: "agendados", title: "4 agendados aguardando confirmação" });
    expect(a?.text).toBe("Horários das 08:30 e 09:00");
  });

  it("singular e muitos horários (mostra 3 e 'outros')", () => {
    expect(pendingConfirmationAlert(page(1, [item("2026-10-19T11:30:00Z")]))?.title).toBe("1 agendado aguardando confirmação");
    const many = pendingConfirmationAlert(page(5, ["10", "11", "12", "13", "14"].map((h) => item(`2026-10-19T${h}:00:00Z`))));
    expect(many?.text).toBe("Horários das 07:00, 08:00 e 09:00 e outros");
  });

  it("total sem itens na página ainda alerta, sem horários", () => {
    expect(pendingConfirmationAlert(page(2, []))?.text).toBe("Confirme com os doadores");
  });
});
