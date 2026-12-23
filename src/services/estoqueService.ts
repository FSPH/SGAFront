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

/** Faixas de estoque por tipo (tb_interface_params). `fatorrh` vem cru do banco ("P"/"N" ou "+"/"-"). */
export interface EstoqueParam {
  id_param: number;
  grupoabo: string;
  fatorrh: string;
  estoque_min: number;
  estoque_emergencia: number;
  estoque_critico_min: number;
  estoque_critico_max: number;
  estoque_alerta_min: number;
  estoque_alerta_max: number;
  estoque_ideal: number;
}

export type ParamPatch = Partial<Omit<EstoqueParam, 'id_param' | 'grupoabo' | 'fatorrh'>>;

/** Textos de WhatsApp personalizados pela empresa (null = usa o padrão do código). */
export interface MensagemTemplate {
  convocacaoTexto: string | null;
  respostaSimTexto: string | null;
  /** Preâmbulo da resposta ao "NÃO" da convocação; o sistema sempre completa com a pergunta fixa de permanência. */
  respostaNaoTexto: string | null;
}

export type MensagemTemplatePatch = Partial<MensagemTemplate>;

export const estoqueService = {
  getEstoque: (atualizar = false): Promise<EstoqueResult> => {
    const qs = atualizar ? '?atualizar=1' : '';
    return apiClient(`/api/admin/captacao/hemovida/estoque${qs}`);
  },
  getCriticos: (): Promise<EstoqueCriticosResult> =>
    apiClient('/api/admin/captacao/hemovida/estoque/criticos'),
  getParams: (): Promise<EstoqueParam[]> =>
    apiClient('/api/admin/captacao/hemovida/params'),
  patchParam: (id: number, patch: ParamPatch): Promise<EstoqueParam> =>
    apiClient(`/api/admin/captacao/hemovida/params/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  getMensagemTemplate: (): Promise<MensagemTemplate> =>
    apiClient('/api/admin/captacao/hemovida/mensagens'),
  patchMensagemTemplate: (patch: MensagemTemplatePatch): Promise<MensagemTemplate> =>
    apiClient('/api/admin/captacao/hemovida/mensagens', { method: 'PATCH', body: JSON.stringify(patch) }),
};
