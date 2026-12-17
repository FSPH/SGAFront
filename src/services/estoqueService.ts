import { apiClient } from '@/lib/apiClient';

export interface EstoqueItem {
  tipoSanguineo: string;
  grupoabo: string;
  fatorrh: string;
  quantidade: number;
}

export interface EstoqueResult {
  itens: EstoqueItem[];
  total: number;
  atualizadoEm: string;
}

export const estoqueService = {
  getEstoque: (atualizar = false): Promise<EstoqueResult> => {
    const qs = atualizar ? '?atualizar=1' : '';
    return apiClient(`/api/admin/captacao/hemovida/estoque${qs}`);
  },
};
