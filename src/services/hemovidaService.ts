import { apiClient } from '@/lib/apiClient';
import type { HemovidaContagem, HemovidaDoador, HemovidaSituacao, HemovidaSyncStatus, TelefoneStatus } from '@/shared/hemovida';

const BASE = '/api/admin/captacao/hemovida/doadores';

export interface HemovidaPageParams {
  page?: number;
  pageSize?: number;
  situacao?: HemovidaSituacao | '';
  telStatus?: TelefoneStatus | '';
  telGroup?: 'prontos' | 'ajuste' | '';
  tipo?: string | string[];
  search?: string;
  hideContacted?: boolean;
  onlyContacted?: boolean;
  ddd?: string;
  rhNeg?: boolean;
  /** false => o servidor não calcula os contadores do topo (só a página filtrada: mais leve). Padrão: calcula. */
  contagens?: boolean;
}

export interface HemovidaPageCounts {
  CUMPRIDO: number;
  PROXIMO: number;
  AGUARDANDO: number;
  total: number;
  prontos: number;
  ajuste: number;
  invalidos: number;
  contatados: number;
  prontosNoCumprido: number;
  mediaDiasAguardando: number;
}

export interface HemovidaPageResult {
  data: HemovidaDoador[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  /** null quando pedido com `contagens: false`. */
  counts: HemovidaPageCounts | null;
  /** Status do espelho de doadores (opcional: servidores antigos não mandam). */
  sync?: HemovidaSyncStatus;
}

/** 202 do sync manual (a atualização roda no servidor; o resultado aparece no status). */
export interface HemovidaSyncIniciado {
  execucaoId: string;
  emAndamento: boolean;
}

export const hemovidaService = {
  getDonors: (params: HemovidaPageParams = {}): Promise<HemovidaPageResult> => {
    const qs = new URLSearchParams();
    if (params.page != null) qs.set('page', String(params.page));
    if (params.pageSize != null) qs.set('pageSize', String(params.pageSize));
    if (params.situacao) qs.set('situacao', params.situacao);
    if (params.telStatus) qs.set('telStatus', params.telStatus);
    if (params.telGroup) qs.set('telGroup', params.telGroup);
    if (params.tipo && (!Array.isArray(params.tipo) || params.tipo.length > 0)) {
      qs.set('tipo', Array.isArray(params.tipo) ? params.tipo.join(',') : params.tipo);
    }
    if (params.search) qs.set('search', params.search);
    if (params.hideContacted) qs.set('hideContacted', '1');
    if (params.onlyContacted) qs.set('onlyContacted', '1');
    if (params.ddd) qs.set('ddd', params.ddd);
    if (params.rhNeg) qs.set('rhNeg', '1');
    if (params.contagens === false) qs.set('contagens', '0');
    const q = qs.toString();
    return apiClient(`${BASE}${q ? '?' + q : ''}`);
  },

  /** Prévia da convocação para o tipo em falta: contagem por tipo compatível + total, numa chamada. */
  getContagem: (tipoSanguineo: string): Promise<HemovidaContagem> =>
    apiClient(`${BASE}/contagem?${new URLSearchParams({ tipoSanguineo }).toString()}`),

  getSyncStatus: (): Promise<HemovidaSyncStatus> => apiClient(`${BASE}/sync`),

  /** Pede uma atualização da base agora: 202 (em andamento); ApiError 409 (já rodando) ou 429 (aguarde, com retryAfterSeconds). */
  syncNow: (): Promise<HemovidaSyncIniciado> => apiClient(`${BASE}/sync`, { method: 'POST', body: JSON.stringify({}) }),

  updatePhone: (registro: string, numero: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/telefone`, { method: 'PUT', body: JSON.stringify({ numero }) }),

  deletePhone: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/telefone`, { method: 'DELETE' }),

  markContacted: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/contato`, { method: 'POST', body: JSON.stringify({}) }),

  unmarkContacted: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/contato`, { method: 'DELETE' }),

  /**
   * Convite pela Evolution (substitui o antigo link `wa.me` manual): o backend envia pelo telefone do espelho (nunca um que
   * viesse daqui) e já marca "contatado" no sucesso. Erros possíveis: 503 WHATSAPP_DISABLED, 422 SEM_WHATSAPP,
   * 409 CONTATO_BLOQUEADO (doador pediu para parar), 429 (freio por usuário, com retryAfterSeconds no corpo).
   */
  enviarConvite: (registro: string, mensagem: string): Promise<{ ok: true }> =>
    apiClient(`${BASE}/${registro}/convite`, { method: 'POST', body: JSON.stringify({ mensagem }) }),
};
