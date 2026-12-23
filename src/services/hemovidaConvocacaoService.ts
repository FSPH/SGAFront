import { apiClient } from '@/lib/apiClient';

const BASE = '/api/admin/captacao/hemovida/convocacoes';

export type ConvocacaoModo = 'TODOS' | 'SELECIONADOS';
export type ConvocacaoEnvioStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'CANCELED';

/** Tipo do envio no outbox: a convocação em si ou uma resposta automática da conversa com o doador. */
export type ConvocacaoEnvioTipo =
  | 'CONVOCACAO'
  | 'RESPOSTA_SIM'
  | 'RESPOSTA_SIM_SEM_AGENDA'
  | 'RESPOSTA_NAO'
  | 'PERMANENCIA_MANTIDA'
  | 'REFORMULE'
  | 'REFORMULE_PERMANENCIA'
  | 'CONFIRMA_BLOQUEIO';

/** Estado da conversa aberta por um envio de CONVOCACAO (mesmos valores de ESTADOS_CONVERSA no back). */
export const CONVERSA_ESTADOS = ['AGUARDANDO_RESPOSTA', 'CONFIRMADA', 'RECUSADA', 'BLOQUEADA', 'EXPIRADA', 'SUBSTITUIDA'] as const;
export type ConversaEstado = (typeof CONVERSA_ESTADOS)[number];

export type ContadoresResposta = Record<ConversaEstado, number>;

export interface HemovidaConvocacao {
  id: number;
  tipoSanguineo: string;
  situacaoEstoque: string;
  quantidadeEstoque: number;
  modo: ConvocacaoModo;
  totalDestinatarios: number;
  criadoEm: string;
  /** Nome de quem disparou; opcional até o back expor (a tela mostra "—"). */
  criadoPorNome?: string | null;
  /** Agenda do link da resposta SIM (null nas convocações antigas). */
  agenda: { id: number; name: string } | null;
  /** Só os envios de CONVOCACAO (PENDING já soma os SENDING). */
  contadores: { PENDING: number; SENT: number; FAILED: number; CANCELED: number };
  /** Estados das conversas (uma por convocação que chegou ao doador). */
  respostas: ContadoresResposta;
}

/** Envio no histórico: nunca telefone, texto da mensagem, texto do doador ou motivo do bloqueio (LGPD). */
export interface HemovidaConvocacaoEnvio {
  id: number;
  registro: string;
  tipo: ConvocacaoEnvioTipo;
  /** Só nos envios de CONVOCACAO, depois do SENT. */
  conversaEstado: ConversaEstado | null;
  status: ConvocacaoEnvioStatus;
  sentAt: string | null;
  lastError: string | null;
}

export interface ConvocarPayload {
  tipoSanguineo: string;
  modo: ConvocacaoModo;
  registros?: string[];
  /** Agenda cujo link vai na resposta SIM (obrigatória; 422 AGENDA_INDISPONIVEL se não for convocável). */
  agendaId: number;
  /**
   * Convite individual (tela de Doadores): só com modo SELECIONADOS e exatamente 1 registro. Aceita doador ainda no intervalo
   * (convite antecipado) e não depende do estoque; quem só gere agendamentos alcança apenas este modo.
   */
  individual?: true;
}

/** Agenda que pode receber convocações agora (select do diálogo). */
export interface AgendaConvocavel {
  id: number;
  slug: string;
  name: string;
  unidade: string | null;
  campanha: { nome: string } | null;
}

export interface ConvocacaoListResult {
  itens: HemovidaConvocacao[];
  total: number;
}

export interface ConvocacaoDetalhe {
  convocacao: HemovidaConvocacao;
  envios: HemovidaConvocacaoEnvio[];
}

export const CONVOCACOES_PAGE_SIZE = 20;

/** Shape real que o backend devolve (camelCase do Prisma, sem alias). */
interface RawConvocacao {
  id: number;
  tipoSanguineo: string;
  situacaoEstoque: string;
  quantidadeEstoque: number;
  modo: ConvocacaoModo;
  totalDestinatarios: number;
  createdAt: string;
  criadoPorNome?: string | null;
  agenda?: { id: number; name: string } | null;
  contadores: Partial<Record<ConvocacaoEnvioStatus, number>>;
  respostas?: Partial<ContadoresResposta>;
}

function adaptRespostas(raw: Partial<ContadoresResposta> = {}): ContadoresResposta {
  return Object.fromEntries(CONVERSA_ESTADOS.map((e) => [e, raw[e] ?? 0])) as ContadoresResposta;
}

function adaptConvocacao(raw: RawConvocacao): HemovidaConvocacao {
  const { createdAt, contadores, respostas, agenda, ...rest } = raw;
  return {
    ...rest,
    criadoEm: createdAt,
    agenda: agenda ?? null,
    contadores: {
      PENDING: (contadores.PENDING ?? 0) + (contadores.SENDING ?? 0),
      SENT: contadores.SENT ?? 0,
      FAILED: contadores.FAILED ?? 0,
      CANCELED: contadores.CANCELED ?? 0,
    },
    respostas: adaptRespostas(respostas),
  };
}

/** Whitelist do envio: o que a tela pode mostrar (campos extras do back nunca chegam ao estado). */
function adaptEnvio(raw: HemovidaConvocacaoEnvio): HemovidaConvocacaoEnvio {
  return {
    id: raw.id,
    registro: raw.registro,
    tipo: raw.tipo,
    conversaEstado: raw.conversaEstado ?? null,
    status: raw.status,
    sentAt: raw.sentAt,
    lastError: raw.lastError,
  };
}

export const hemovidaConvocacaoService = {
  convocar: (payload: ConvocarPayload): Promise<{ id: number; totalDestinatarios: number }> =>
    apiClient(BASE, { method: 'POST', body: JSON.stringify(payload) }),

  /** Agendas da empresa que podem receber convocações agora (ativas e, se de campanha, abertas). */
  listarAgendasConvocaveis: async (): Promise<AgendaConvocavel[]> =>
    (await apiClient<{ data: AgendaConvocavel[] }>(`${BASE}/agendas`)).data,

  /** `page` começa em 0 (mesma convenção da lista de doadores). */
  listar: async (page = 0, pageSize = CONVOCACOES_PAGE_SIZE): Promise<ConvocacaoListResult> => {
    const raw = await apiClient<{ data: RawConvocacao[]; total: number }>(
      `${BASE}?page=${page}&pageSize=${pageSize}`,
    );
    return { itens: raw.data.map(adaptConvocacao), total: raw.total };
  },

  detalhe: async (id: number): Promise<ConvocacaoDetalhe> => {
    const raw = await apiClient<RawConvocacao & { envios: HemovidaConvocacaoEnvio[] }>(`${BASE}/${id}`);
    const { envios, ...rest } = raw;
    return { convocacao: adaptConvocacao(rest), envios: envios.map(adaptEnvio) };
  },
};
