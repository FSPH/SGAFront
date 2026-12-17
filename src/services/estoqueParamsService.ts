import { apiClient } from '@/lib/apiClient';

/** Campos editáveis de `tb_interface_params` (nomes iguais às colunas, também no contrato HTTP). */
export const ESTOQUE_PARAM_FIELDS = [
  'estoque_min',
  'estoque_emergencia',
  'estoque_critico_min',
  'estoque_critico_max',
  'estoque_alerta_min',
  'estoque_alerta_max',
  'estoque_ideal',
] as const;

export type EstoqueParamField = (typeof ESTOQUE_PARAM_FIELDS)[number];

export type EstoqueParamUpdate = Partial<Record<EstoqueParamField, number>>;

export interface EstoqueParamDto extends Record<EstoqueParamField, number> {
  id_param: number;
  grupoabo: string;
  fatorrh: string;
}

const BASE = '/api/admin/captacao/hemovida/params';

export const estoqueParamsService = {
  getParams: (): Promise<EstoqueParamDto[]> => apiClient(BASE),
  patchParam: (id: number, body: EstoqueParamUpdate): Promise<EstoqueParamDto> =>
    apiClient(`${BASE}/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
};
