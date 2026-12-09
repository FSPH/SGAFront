import { z } from "zod";
import { PublicAgendaListItemSchema } from "./captacao";

/**
 * Convite da campanha FECHADA. Espelho de SGABack/src/modules/captacao/domain/captacaoConvite.ts.
 * Admin: GET/POST /campanhas/:id/convite[/novo|/enviar-email]. Público: GET /e/:empresa/convite/:slug?c=<token> e /convite-curto/:code (devolve { empresa, slug, token }).
 */

/** Token do convite (base64url, 43 caracteres). Só vale ir à rede com esse formato. */
export const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
/** Código curto do link encurtado (8 símbolos; alfabeto sem 0/O/1/I). */
export const INVITE_SHORT_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;

/** Resposta do admin. `url`/`shortUrl` vêm nulos se a origem pública não está configurada no servidor. */
export const CampaignInviteSchema = z.object({
  enabled: z.boolean(),
  url: z.string().nullable(),
  shortUrl: z.string().nullable(),
  shortCode: z.string().nullable(),
  rotatedAt: z.string().nullable(),
  partnerName: z.string().nullable(),
  partnerEmailAvailable: z.boolean(),
});
export type CampaignInvite = z.infer<typeof CampaignInviteSchema>;

export const InviteEmailQueuedSchema = z.object({ queued: z.literal(true) });

export const PublicInviteCampaignSchema = z.object({
  nome: z.string(),
  slug: z.string(),
  tipoAcao: z.string(),
  periodo: z.object({ startsOn: z.string(), endsOn: z.string() }),
  inscricaoAte: z.string().nullable(),
  faixaEtaria: z.object({ min: z.number(), max: z.number().nullable(), acceptsMinors: z.boolean() }).nullable(),
  textoPublico: z.string().nullable(),
  orientacoes: z.string().nullable(),
  parceiro: z.object({ nome: z.string(), logoUrl: z.string().nullable() }).nullable(),
});
export type PublicInviteCampaign = z.infer<typeof PublicInviteCampaignSchema>;

export const PublicInviteResponseSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("OK"), campaign: PublicInviteCampaignSchema, agendas: z.array(PublicAgendaListItemSchema) }),
  z.object({ state: z.literal("REPLACED") }),
  z.object({ state: z.literal("CLOSED") }),
]);
export type PublicInviteResponse = z.infer<typeof PublicInviteResponseSchema>;

export const InviteShortResolveSchema = z.object({ empresa: z.string(), slug: z.string(), token: z.string() });
export type InviteShortResolve = z.infer<typeof InviteShortResolveSchema>;
