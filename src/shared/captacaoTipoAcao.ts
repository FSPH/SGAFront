// Contrato dos Tipos de Ação da Captação no front (admin). Espelho MANUAL de SGABack/src/shared/captacaoTipoAcao.ts: limites,
// entrada e respostas (zod). O front não importa código do back. Manter em sincronia com o back.
import { z } from "zod";

/** Limites (espelham LIMITS.actionType do back). */
export const ACTION_TYPE_LIMITS = { nome: { min: 2, max: 60 }, descricao: 300 } as const;

/** Corpo de POST /tipos-acao. Só `nome` é obrigatório. */
export interface ActionTypeInput {
  nome: string;
  descricao?: string | null;
  ativo?: boolean;
}

/** Corpo de PATCH /tipos-acao/:id (parcial; `descricao` null/"" limpa). */
export type ActionTypeUpdate = Partial<ActionTypeInput>;

export const ActionTypeDtoSchema = z.object({
  id: z.number(),
  nome: z.string(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  /** Campanhas que usam o tipo (qualquer status). */
  campaignCount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ActionTypeDto = z.infer<typeof ActionTypeDtoSchema>;

/** GET /tipos-acao: todos (inclusive inativos), por nome. */
export const ActionTypeListResponseSchema = z.object({ items: z.array(ActionTypeDtoSchema), total: z.number() });
export type ActionTypeListResponse = z.infer<typeof ActionTypeListResponseSchema>;

/** DELETE /tipos-acao/:id. */
export const ActionTypeDeleteResultSchema = z.object({ success: z.literal(true) });
