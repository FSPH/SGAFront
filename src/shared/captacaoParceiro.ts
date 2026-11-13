// Contrato dos Parceiros da Captação no front (admin). Espelho MANUAL de SGABack/src/shared/captacaoParceiro.ts: limites,
// entrada e respostas (zod). O front não importa código do back; a paridade é conferida por captacaoParceiro.parity.test.ts.
// Manter em sincronia com o back.
import { z } from "zod";

/** Limites (espelham LIMITS.partner do back). */
export const PARTNER_LIMITS = {
  name: { min: 2, max: 120 },
  coordinatorName: { min: 2, max: 120 },
  email: 254,
  phone: 30,
  url: 500,
  addressLine: 200,
  addressNumber: 20,
  addressComplement: 100,
  district: 100,
  city: 100,
  pageMax: 100,
} as const;

/** Busca por nome só vai ao servidor com este mínimo de caracteres. */
export const PARTNER_SEARCH_MIN = 2;

/** Corpo de POST /parceiros (e, parcial, de PUT). Opcionais vão `null` quando vazios (PUT: `null` limpa). */
export interface PartnerInput {
  name: string;
  logoUrl: string | null;
  /** 14 dígitos, sem máscara. */
  cnpj: string | null;
  coordinatorName: string | null;
  coordinatorEmail: string | null;
  coordinatorPhone: string | null;
  addressLine: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  active: boolean;
}

export type PartnerUpdate = Partial<PartnerInput>;

const optStr = z.string().nullish();

/** Referência do parceiro na campanha (saída): enxuta, sem dado de contato. */
export const PartnerRefSchema = z.object({ id: z.number(), name: z.string(), active: z.boolean() });
export type PartnerRef = z.infer<typeof PartnerRefSchema>;

export const PartnerDtoSchema = z.object({
  id: z.number(),
  name: z.string(),
  logoUrl: optStr,
  cnpj: optStr,
  coordinatorName: optStr,
  coordinatorEmail: optStr,
  coordinatorPhone: optStr,
  addressLine: optStr,
  addressNumber: optStr,
  addressComplement: optStr,
  district: optStr,
  city: optStr,
  state: optStr,
  zip: optStr,
  active: z.boolean(),
  campaignCount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PartnerDto = z.infer<typeof PartnerDtoSchema>;

export const PartnerListResponseSchema = z.object({
  items: z.array(PartnerDtoSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
});
export type PartnerListResponse = z.infer<typeof PartnerListResponseSchema>;

/** DELETE /parceiros/:id: apaga (sem campanhas) ou inativa (com campanhas). Corpo tolerante: o front decide pelo `campaignCount`. */
export const PartnerDeleteResultSchema = z.object({}).passthrough();

/** Filtros de GET /parceiros. */
export interface PartnerListFilters {
  q?: string;
  active?: boolean;
  page?: number;
  limit?: number;
}
