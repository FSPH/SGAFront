import { apiClient } from '@/lib/apiClient';

export interface HemocomponenteDetalhe {
  nome: string;
  quantidade: number;
  minimo: number | null;
  ideal: number | null;
  situacao: string | null;
}

export interface EstoqueItem {
  tipoSanguineo: string;
  grupoabo: string;
  fatorrh: string;
  quantidade: number;
  minimo: number | null;
  ideal: number | null;
  situacao: string | null;
  hemocomponentes: HemocomponenteDetalhe[];
  cobertura: number | null;
  alertaMax: number | null;
  alertaMin: number | null;
  criticoMax: number | null;
  criticoMin: number | null;
  limiarEmergencia: number | null;
  updatedAt: string | null;
}

export interface EstoqueResult {
  itens: EstoqueItem[];
  total: number;
  atualizadoEm: string;
}

export interface EstoqueCriticoItem {
  tipoSanguineo: string;
  situacao: string | null;
  quantidade: number;
}

export interface EstoqueCriticosResult {
  count: number;
  itens: EstoqueCriticoItem[];
}

export const estoqueService = {
  getEstoque: (atualizar = false): Promise<EstoqueResult> => {
    const qs = atualizar ? '?atualizar=1' : '';
    return apiClient(`/api/admin/captacao/hemovida/estoque${qs}`);
  },
  getCriticos: (): Promise<EstoqueCriticosResult> =>
    apiClient('/api/admin/captacao/hemovida/estoque/criticos'),
};
