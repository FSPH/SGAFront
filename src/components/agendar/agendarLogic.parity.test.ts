// @vitest-environment node
import { describe, it, expect, beforeAll } from "vitest";
import { existsSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { buildBookingInput, emptyForm, type FormState } from "./agendarLogic";
import { makePublicAgenda } from "./testFixtures";
import type { PublicAgenda } from "@/shared/captacao";

/**
 * Paridade front -> back do corpo do POST de agendamento (saveProfile e demais chaves): o que o front monta com
 * `buildBookingInput` TEM de passar no schema `strict` real do back (SGABack/src/shared/captacao.ts). Sem o SGABack
 * ao lado (repos separados no CI) a suíte é pulada. Complementa SGABack/src/shared/captacaoDonor.parity.test.ts.
 */
const BACK_FILE = join(process.cwd(), "..", "SGABack", "src", "shared", "captacao.ts");
const hasBack = existsSync(BACK_FILE);

type BackShared = {
  buildPublicAppointmentSchema: (rf: Record<string, string>, o: { requiresHealthConsent?: boolean; donorEmailMode?: string }) => {
    safeParse: (v: unknown) => { success: boolean; data?: Record<string, unknown>; error?: { issues: { path: (string | number)[]; message: string }[] } };
  };
};

const SLOT = "2026-11-12T12:30:00.000Z";
const full = (p: Partial<FormState> = {}): FormState => ({
  ...emptyForm(), name: "  Joana Souza ", email: " joana@exemplo.com ", phone: "(11) 91234-5678", cpf: "529.982.247-25",
  birthDate: "1990-05-20", consent: true, healthConsent: true, ...p,
});
const agendaWith = (p: Partial<PublicAgenda> = {}) =>
  makePublicAgenda({
    donorProfileEnabled: true, requiresHealthConsent: true,
    fields: { name: "REQUIRED", email: "REQUIRED", cpf: "REQUIRED", phone: "OPTIONAL", birthDate: "OPTIONAL" }, ...p,
  });

describe.skipIf(!hasBack)("buildBookingInput do front x schema strict do back", () => {
  let back: BackShared;
  beforeAll(async () => {
    back = (await import(/* @vite-ignore */ pathToFileURL(BACK_FILE).href)) as BackShared;
  });

  /** requiredFields e modo de e-mail do back a partir do que a agenda pública informa ao front. */
  const parse = (agenda: PublicAgenda, input: unknown) => {
    const requiredFields: Record<string, string> = {};
    for (const f of ["phone", "cpf", "birthDate"]) {
      const m = agenda.fields[f];
      if (m === "REQUIRED" || m === "OPTIONAL") requiredFields[f] = m;
    }
    const schema = back.buildPublicAppointmentSchema(requiredFields, {
      requiresHealthConsent: agenda.requiresHealthConsent, donorEmailMode: agenda.fields.email ?? "REQUIRED",
    });
    return schema.safeParse(input);
  };
  const why = (r: ReturnType<typeof parse>) => JSON.stringify(r.error?.issues.map((i) => `${i.path.join(".")}: ${i.message}`));

  it("caixa marcada: o back aceita e devolve saveProfile:true; CPF/telefone chegam normalizados", () => {
    const agenda = agendaWith();
    const input = buildBookingInput(agenda, full({ saveProfile: true }), SLOT, "2026-11-12", null);
    const r = parse(agenda, input);
    expect(r.success, why(r)).toBe(true);
    expect(r.data?.saveProfile).toBe(true);
    expect(r.data?.donor).toMatchObject({ name: "Joana Souza", email: "joana@exemplo.com", cpf: "52998224725", phone: "11912345678", birthDate: "1990-05-20" });
  });

  it("caixa desmarcada ou recurso desligado: a chave nem vai no corpo e o back aceita", () => {
    for (const [agenda, form] of [
      [agendaWith(), full({ saveProfile: false })],
      [agendaWith({ donorProfileEnabled: false }), full({ saveProfile: true })],
    ] as const) {
      const input = buildBookingInput(agenda, form, SLOT, "2026-11-12", null);
      expect("saveProfile" in input).toBe(false);
      const r = parse(agenda, input);
      expect(r.success, why(r)).toBe(true);
      expect(r.data && "saveProfile" in r.data && r.data.saveProfile !== undefined).toBe(false);
    }
  });

  it("agenda que pede CPF e telefone mas o doador deixou o opcional em branco: nenhuma chave vazia (strict)", () => {
    const agenda = agendaWith();
    const input = buildBookingInput(agenda, full({ saveProfile: true, phone: "", birthDate: "" }), SLOT, "2026-11-12", null);
    expect(Object.keys(input.donor).sort()).toEqual(["cpf", "email", "name"]);
    const r = parse(agenda, input);
    expect(r.success, why(r)).toBe(true);
  });

  it("CPF com 11 dígitos exatos no fio (mesmo tamanho do cadastro do back) e válido para o back", () => {
    const agenda = agendaWith();
    const input = buildBookingInput(agenda, full({ saveProfile: true }), SLOT, "2026-11-12", null);
    expect(input.donor.cpf).toMatch(/^\d{11}$/);
  });

  it("menor com responsável: o corpo é aceito pelo back (a decisão de NÃO gravar o cadastro é do servidor)", () => {
    const agenda = agendaWith({ acceptsMinors: true, guardianConsentText: "Autorizo" });
    const input = buildBookingInput(agenda, full({ saveProfile: true, birthDate: "2015-01-01", guardianConsent: true }), SLOT, "2026-11-12", null);
    expect(input.guardianConsent).toBe(true);
    const r = parse(agenda, input);
    expect(r.success, why(r)).toBe(true);
  });

  it("agenda sem e-mail (OFF): não envia e-mail; o back aceita (e não haverá cadastro, pois falta o par)", () => {
    const agenda = agendaWith({ confirmation: "NOTIFY_ONLY", fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED" } });
    const input = buildBookingInput(agenda, full({ saveProfile: true, phone: "", birthDate: "" }), SLOT, "2026-11-12", null);
    expect("email" in input.donor).toBe(false);
    const r = parse(agenda, input);
    expect(r.success, why(r)).toBe(true);
  });
});
