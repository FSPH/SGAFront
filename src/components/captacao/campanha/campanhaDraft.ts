/**
 * Rascunho local do assistente de nova campanha (puro, sem React). Fica só no navegador (localStorage), expira em 72h e é
 * apagado no logout. Do parceiro guardamos só {id,name,active}; já os campos de endereço do local que estão no formulário
 * (rua, número, bairro, cidade...) SÃO persistidos, assim como o restante do formulário. Observações internas e orçamento
 * NÃO são persistidos.
 */
import { BLOOD_TYPES, CAMPAIGN_LIMITS as L } from "@/shared/captacaoCampanha";
import { CONFIGURABLE_DONOR_FIELDS } from "@/shared/captacao";
import { CAMPANHA_DRAFT_KEY_PREFIX } from "@/utils/campanhaDraftPurge";
import { toForm, type CampanhaForm, type PartnerSelection } from "./campanhaLogic";

export const DRAFT_VERSION = 1;
/** Validade do rascunho: 72 horas. */
export const DRAFT_TTL_MS = 72 * 60 * 60 * 1000;
const KEY_PREFIX = `${CAMPANHA_DRAFT_KEY_PREFIX}v1`;

/** Id de usuário válido: número finito ou string numérica (mesmo critério do cache de sessão). Senão, null. */
export function normalizeDraftUserId(userId: unknown): string | null {
  if (typeof userId === "number") return Number.isFinite(userId) ? String(userId) : null;
  if (typeof userId === "string" && /^\d+$/.test(userId.trim())) return userId.trim();
  return null;
}

/** Chave por usuário; sem id válido devolve null (não há chave global: sem usuário, não se persiste). */
export const draftKey = (userId?: string | number | null): string | null => {
  const id = normalizeDraftUserId(userId);
  return id === null ? null : `${KEY_PREFIX}:${id}`;
};

/** Porta de persistência (injetável nos testes). */
export interface DraftStorage {
  get(): string | null;
  set(value: string): void;
  remove(): void;
}

/** Armazenamento que não faz nada (sem usuário identificado). */
export const noopDraftStorage: DraftStorage = { get: () => null, set: () => undefined, remove: () => undefined };

/** localStorage que tolera indisponível (modo privado/bloqueado) ou cheio: falha em silêncio. */
export const localStorageDraft = (key: string): DraftStorage => ({
  get() {
    try { return window.localStorage.getItem(key); } catch { return null; }
  },
  set(value) {
    try { window.localStorage.setItem(key, value); } catch { /* indisponível ou cheio: segue sem rascunho */ }
  },
  remove() {
    try { window.localStorage.removeItem(key); } catch { /* idem */ }
  },
});

/** Remove o que não deve ser persistido (endereço do parceiro). */
const stripPartner = (p: PartnerSelection | null): CampanhaForm["partner"] => (p ? { id: p.id, name: p.name, active: p.active } : null);

/** Serializa sem dados sensíveis (observações internas e orçamento ficam de fora) e com o dono (`uid`). */
export function serializeDraft(form: CampanhaForm, now: number = Date.now(), userId?: string | number | null): string {
  const persisted = { ...form, partner: stripPartner(form.partner), internalNotes: "", budgetPlanned: "", budgetActual: "" };
  return JSON.stringify({ v: DRAFT_VERSION, savedAt: now, uid: normalizeDraftUserId(userId), form: persisted });
}

/** Limite de caracteres por campo de texto lido do rascunho (trunca o excedente). */
const MAX_LEN: Record<string, number> = {
  name: L.name.max, slug: L.slug.max, campaignCode: L.code.max, description: L.description, publicText: L.publicText,
  locationNotes: L.locationNotes, preDonationGuidance: L.preDonationGuidance, internalNotes: L.internalNotes,
  addressLine: L.addressLine, addressNumber: L.addressNumber, addressComplement: L.addressComplement,
  district: L.district, city: L.city, utmSource: L.utm, utmMedium: L.utm, utmCampaign: L.utm,
  materialUrls: (L.url + 1) * L.materialUrlsMax,
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Valida o formulário campo a campo contra o formulário vazio (tipos) e devolve só as chaves conhecidas; null se inválido. */
function shapeForm(raw: unknown): CampanhaForm | null {
  if (!isRecord(raw)) return null;
  const base = toForm(null) as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(base)) {
    const sample = base[key];
    const v = raw[key];
    if (key === "partner") {
      if (v === null) out.partner = null;
      else if (isRecord(v) && typeof v.id === "number" && typeof v.name === "string" && typeof v.active === "boolean") out.partner = { id: v.id, name: v.name, active: v.active };
      else return null;
    } else if (key === "goalByBloodType") {
      if (!isRecord(v)) return null;
      const goals: Record<string, string> = {};
      for (const t of BLOOD_TYPES) {
        const g = v[t];
        if (typeof g !== "string") return null;
        goals[t] = g;
      }
      out[key] = goals;
    } else if (key === "requiredFields") {
      // Rascunho anterior ao campo: sem a chave, vale o padrão. Presente, precisa ser um record completo de escolhas válidas.
      if (v === undefined) { out[key] = sample; continue; }
      if (!isRecord(v)) return null;
      const choices: Record<string, string> = {};
      for (const f of CONFIGURABLE_DONOR_FIELDS) {
        const c = v[f];
        if (c !== "REQUIRED" && c !== "OPTIONAL" && c !== "OFF") return null;
        choices[f] = c;
      }
      out[key] = choices;
    } else if (key === "priorityBloodTypes") {
      if (!Array.isArray(v) || !v.every((t) => (BLOOD_TYPES as readonly unknown[]).includes(t))) return null;
      out[key] = [...v];
    } else if (typeof v !== typeof sample) {
      return null;
    } else {
      out[key] = typeof v === "string" && MAX_LEN[key] !== undefined ? v.slice(0, MAX_LEN[key]) : v;
    }
  }
  return out as unknown as CampanhaForm;
}

/** Lê o rascunho; qualquer problema (JSON ruim, versão, expirado, formato) devolve null. Nunca lança. */
export function parseDraft(raw: string | null | undefined, now: number = Date.now(), userId?: string | number | null): CampanhaForm | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.v !== DRAFT_VERSION || typeof data.savedAt !== "number") return null;
    if (userId !== undefined && (normalizeDraftUserId(userId) === null || data.uid !== normalizeDraftUserId(userId))) return null;
    const age = now - data.savedAt;
    if (!Number.isFinite(age) || age < 0 || age > DRAFT_TTL_MS) return null;
    return shapeForm(data.form);
  } catch {
    return null;
  }
}
