import { apiClient } from '@/lib/apiClient';
import type { HemovidaDoador, HemovidaSituacao, TelefoneStatus } from '@/shared/hemovida';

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
  atualizar?: boolean;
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
  counts: HemovidaPageCounts;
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
    if (params.atualizar) qs.set('atualizar', '1');
    const q = qs.toString();
    return apiClient(`${BASE}${q ? '?' + q : ''}`);
  },

  updatePhone: (registro: string, numero: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/telefone`, { method: 'PUT', body: JSON.stringify({ numero }) }),

  deletePhone: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/telefone`, { method: 'DELETE' }),

  markContacted: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/contato`, { method: 'POST', body: JSON.stringify({}) }),

  unmarkContacted: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/contato`, { method: 'DELETE' }),
};
