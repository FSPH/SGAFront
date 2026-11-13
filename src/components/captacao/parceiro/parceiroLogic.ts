/** Lógica pura dos Parceiros da Captação (sem React): conversões de formulário, validação espelhando o back e textos. */
import { ApiError } from "@/lib/apiClient";
import { maskCNPJ } from "@/lib/masks";
import { isHttpsUrl } from "@/shared/captacaoCampanha";
import {
  PARTNER_LIMITS as L, PartnerDtoSchema, PartnerRefSchema,
  type PartnerDto, type PartnerInput, type PartnerRef, type PartnerUpdate,
} from "@/shared/captacaoParceiro";
import { validateCNPJ } from "@/shared/validationUtils";
import { ADDRESS_KEYS, toAddressValues, type AddressValues } from "../addressLogic";
import { apiFields, errorMessage } from "../captacaoLogic";

// ─── Formulário ─────────────────────────────────────────────────────────────

/** Estado do formulário do parceiro: tudo texto (campos controlados), exceto `active`. */
export interface ParceiroFormValues extends AddressValues {
  name: string;
  logoUrl: string;
  /** Com máscara 00.000.000/0000-00. */
  cnpj: string;
  coordinatorName: string;
  coordinatorEmail: string;
  coordinatorPhone: string;
  active: boolean;
}

const orNull = (v: string): string | null => v.trim() || null;
const digitsOf = (v: string): string => v.replace(/\D/g, "");

export function toParceiroForm(p: PartnerDto | null, defaults: { name?: string } = {}): ParceiroFormValues {
  return {
    name: p?.name ?? defaults.name ?? "",
    logoUrl: p?.logoUrl ?? "",
    cnpj: maskCNPJ(p?.cnpj ?? ""),
    coordinatorName: p?.coordinatorName ?? "",
    coordinatorEmail: p?.coordinatorEmail ?? "",
    coordinatorPhone: p?.coordinatorPhone ?? "",
    ...toAddressValues(p ?? {}),
    active: p?.active ?? true,
  };
}

/** Formulário -> corpo da API. Assume validação prévia. */
export function toParceiroPayload(f: ParceiroFormValues): PartnerInput {
  return {
    name: f.name.trim(),
    logoUrl: orNull(f.logoUrl),
    cnpj: orNull(digitsOf(f.cnpj)),
    coordinatorName: orNull(f.coordinatorName),
    coordinatorEmail: orNull(f.coordinatorEmail.toLowerCase()),
    coordinatorPhone: orNull(f.coordinatorPhone),
    addressLine: orNull(f.addressLine),
    addressNumber: orNull(f.addressNumber),
    addressComplement: orNull(f.addressComplement),
    district: orNull(f.district),
    city: orNull(f.city),
    state: orNull(f.state.toUpperCase()),
    zip: orNull(digitsOf(f.zip)),
    active: f.active,
  };
}

/** Só as chaves que mudaram entre dois payloads (PUT parcial: ausente = não muda; null = limpa). */
export function diffParceiroPayload(before: PartnerInput, after: PartnerInput): PartnerUpdate {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof PartnerInput)[]) {
    if (before[key] !== after[key]) out[key] = after[key];
  }
  return out as PartnerUpdate;
}

// ─── Validação (espelha o zod do back) ──────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+()\-.\s]{8,30}$/;

export function validateParceiroForm(f: ParceiroFormValues): Record<string, string> {
  const e: Record<string, string> = {};
  const name = f.name.trim();
  if (name.length < L.name.min || name.length > L.name.max) e.name = `Entre ${L.name.min} e ${L.name.max} caracteres`;
  const logo = f.logoUrl.trim();
  if (logo && (logo.length > L.url || !isHttpsUrl(logo))) e.logoUrl = "Informe uma URL https válida";
  if (f.cnpj.trim() && !validateCNPJ(f.cnpj)) e.cnpj = "CNPJ inválido";
  const coord = f.coordinatorName.trim();
  if (coord && (coord.length < L.coordinatorName.min || coord.length > L.coordinatorName.max)) {
    e.coordinatorName = `Entre ${L.coordinatorName.min} e ${L.coordinatorName.max} caracteres`;
  }
  const email = f.coordinatorEmail.trim();
  if (email && (email.length > L.email || !EMAIL_RE.test(email))) e.coordinatorEmail = "E-mail inválido";
  const phone = f.coordinatorPhone.trim();
  if (phone && !PHONE_RE.test(phone)) e.coordinatorPhone = "Telefone inválido";
  const text = (key: keyof AddressValues, max: number) => {
    if (f[key].trim().length > max) e[key] = `Até ${max} caracteres`;
  };
  text("addressLine", L.addressLine);
  text("addressNumber", L.addressNumber);
  text("addressComplement", L.addressComplement);
  text("district", L.district);
  text("city", L.city);
  if (f.state.trim() && !/^[A-Za-z]{2}$/.test(f.state.trim())) e.state = "Use a sigla da UF (2 letras)";
  if (f.zip.trim() && digitsOf(f.zip).length !== 8) e.zip = "CEP deve ter 8 dígitos";
  return e;
}

/** Campos do formulário (para focar o primeiro com erro, na ordem visual). */
export const PARCEIRO_FIELD_ORDER = ["name", "logoUrl", "cnpj", "coordinatorName", "coordinatorEmail", "coordinatorPhone", ...ADDRESS_KEYS] as const;

/** Id do controle do campo (único por formulário aberto na tela). */
export const parceiroFieldId = (key: string) => `parceiro-${key}`;

/** Foca o primeiro campo (ordem visual) com erro. */
export function focusFirstParceiroError(errors: Record<string, string>) {
  const first = PARCEIRO_FIELD_ORDER.find((k) => k in errors);
  if (first) setTimeout(() => document.getElementById(parceiroFieldId(first))?.focus(), 0);
}

// ─── Erros do servidor ──────────────────────────────────────────────────────

export interface ParceiroServerError {
  /** Erros por campo que o formulário exibe. */
  known: Record<string, string>;
  /** Texto para o resumo do formulário. */
  summary: string;
  /** 409 por nome já cadastrado (o corpo traz o parceiro existente). */
  nameConflict: boolean;
}

const KNOWN_FIELDS: ReadonlySet<string> = new Set(PARCEIRO_FIELD_ORDER);

export function splitParceiroServerError(err: unknown): ParceiroServerError {
  const fields = Object.entries(apiFields(err));
  const known = Object.fromEntries(fields.filter(([k]) => KNOWN_FIELDS.has(k)));
  const unknown = fields.filter(([k]) => !KNOWN_FIELDS.has(k)).map(([, v]) => v);
  const nameConflict = err instanceof ApiError && err.status === 409 && "name" in known;
  const hasKnown = Object.keys(known).length > 0;
  return { known, nameConflict, summary: unknown.length ? unknown.join(" ") : hasKnown ? "Revise os campos destacados." : errorMessage(err) };
}

/** Parceiro existente que o 409 devolve no corpo (`existing`, `partner`, `item` ou o próprio corpo); só a referência quando vier enxuto. */
export function existingPartnerOf(err: unknown): { full: PartnerDto | null; ref: PartnerRef } | null {
  if (!(err instanceof ApiError) || typeof err.body !== "object" || err.body === null) return null;
  const body = err.body as Record<string, unknown>;
  for (const candidate of [body.existing, body.partner, body.item, body]) {
    const full = PartnerDtoSchema.safeParse(candidate);
    if (full.success) return { full: full.data, ref: { id: full.data.id, name: full.data.name, active: full.data.active } };
    const ref = PartnerRefSchema.safeParse(candidate);
    if (ref.success) return { full: null, ref: ref.data };
  }
  return null;
}

/** Comparação de nomes sem acento, caixa e espaços repetidos (achar o parceiro existente por nome). */
export const sameName = (a: string, b: string): boolean => fold(a) === fold(b);
const fold = (v: string): string => v.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

// ─── Textos ─────────────────────────────────────────────────────────────────

/** "Cidade/UF" do parceiro, ou "". */
export const partnerPlace = (p: Pick<PartnerDto, "city" | "state">): string =>
  [p.city?.trim(), p.state?.trim()].filter(Boolean).join("/");

/** Linha de apoio de uma opção/cartão: CNPJ e cidade. */
export const partnerSubtitle = (p: Pick<PartnerDto, "cnpj" | "city" | "state">): string =>
  [p.cnpj ? maskCNPJ(p.cnpj) : "", partnerPlace(p)].filter(Boolean).join(" · ");

/** Quantas campanhas usam o parceiro, em texto. */
export const campaignCountText = (n: number): string => (n === 0 ? "Nenhuma campanha" : `${n} campanha${n !== 1 ? "s" : ""}`);

export interface RemoveCopy {
  /** O parceiro será inativado (há campanhas) em vez de apagado. */
  inactivate: boolean;
  title: string;
  text: string;
  confirmLabel: string;
}

/** Confirmação de "excluir": com campanhas o back inativa (não orfana dados); sem campanhas apaga de vez. */
export function removeCopy(p: Pick<PartnerDto, "name" | "campaignCount">): RemoveCopy {
  return p.campaignCount > 0
    ? {
        inactivate: true,
        title: `Inativar "${p.name}"?`,
        text: `${campaignCountText(p.campaignCount)} usa${p.campaignCount !== 1 ? "m" : ""} este parceiro, então ele não pode ser excluído: será inativado e deixa de aparecer para novas campanhas. As campanhas existentes são mantidas e dá para reativá-lo depois.`,
        confirmLabel: "Sim, inativar",
      }
    : {
        inactivate: false,
        title: `Excluir "${p.name}"?`,
        text: "Nenhuma campanha usa este parceiro. A exclusão é definitiva.",
        confirmLabel: "Sim, excluir",
      };
}
