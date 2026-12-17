import { apiClient } from '@/lib/apiClient';

const BASE = '/api/admin/captacao/hemovida/convocacoes';

export type ConvocacaoModo = 'TODOS' | 'SELECIONADOS';
export type ConvocacaoEnvioStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED';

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
  contadores: { PENDING: number; SENT: number; FAILED: number };
}

export interface HemovidaConvocacaoEnvio {
  registro: string;
  status: ConvocacaoEnvioStatus;
  sentAt: string | null;
  lastError: string | null;
}

export interface ConvocarPayload {
  tipoSanguineo: string;
  modo: ConvocacaoModo;
  registros?: string[];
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
  contadores: { PENDING: number; SENDING: number; SENT: number; FAILED: number };
}

function adaptConvocacao(raw: RawConvocacao): HemovidaConvocacao {
  const { createdAt, contadores, ...rest } = raw;
  return {
    ...rest,
    criadoEm: createdAt,
    contadores: {
      PENDING: (contadores.PENDING ?? 0) + (contadores.SENDING ?? 0),
      SENT: contadores.SENT ?? 0,
      FAILED: contadores.FAILED ?? 0,
    },
  };
}

export const hemovidaConvocacaoService = {
  convocar: (payload: ConvocarPayload): Promise<{ id: number; totalDestinatarios: number }> =>
    apiClient(BASE, { method: 'POST', body: JSON.stringify(payload) }),

  /** `page` começa em 0 (mesma convenção da lista de doadores). */
  listar: async (page = 0, pageSize = CONVOCACOES_PAGE_SIZE): Promise<ConvocacaoListResult> => {
    const raw = await apiClient<{ data: RawConvocacao[]; total: number }>(
      `${BASE}?page=${page}&pageSize=${pageSize}`,
    );
    return { itens: raw.data.map(adaptConvocacao), total: raw.total };
  },

  detalhe: async (id: number): Promise<ConvocacaoDetalhe> => {
    const raw = await apiClient<RawConvocacao & { envios: HemovidaConvocacaoEnvio[]; contadores: HemovidaConvocacao['contadores'] }>(
      `${BASE}/${id}`,
    );
    const { envios, contadores, ...rest } = raw;
    return { convocacao: adaptConvocacao({ ...rest, contadores }), envios };
  },
};
