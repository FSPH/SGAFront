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

/** Textos de WhatsApp personalizados pela empresa (null = usa o padrão do código, ver `MensagemModelo`). */
export interface MensagemTemplate {
  convocacaoTexto: string | null;
  /** Resposta ao SIM quando há link de agendamento. */
  respostaSimTexto: string | null;
  /** Resposta ao SIM quando a agenda da convocação não está mais disponível (leva a página geral de agendamento da empresa). */
  respostaSimSemAgendaTexto: string | null;
  /** Preâmbulo da resposta ao "NÃO" da convocação; o sistema sempre completa com a pergunta fixa de permanência. */
  respostaNaoTexto: string | null;
  /** Preâmbulo da confirmação de que o doador continua recebendo convocações (+ sufixo fixo). */
  permanenciaMantidaTexto: string | null;
  /** Preâmbulo da confirmação do bloqueio do contato (+ sufixo fixo); também enviado no PARAR. */
  confirmaBloqueioTexto: string | null;
}

export type CampoMensagem = keyof MensagemTemplate;

export type MensagemTemplatePatch = Partial<MensagemTemplate>;

/** Metadados de um campo editável (estáticos, vindos do código do back). */
export interface CampoModelo {
  /** Variáveis aceitas no texto, sem as chaves (ex.: "nome"). */
  vars: string[];
  /** Tamanho máximo deste campo (menor nos preâmbulos com `sufixoFixo`); ausente = `MensagemModelo.max`. */
  max?: number;
  /** Texto padrão; nos campos com `sufixoFixo`, só o preâmbulo padrão. */
  padrao: string;
  /** Final da mensagem sempre acrescentado pelo sistema (não editável); null nos campos sem sufixo. */
  sufixoFixo: string | null;
  /** Observação opcional sobre quando o texto é usado. */
  nota: string | null;
}

/** GET /mensagens/modelo: limites, padrões e textos fixos (não editáveis) da conversa com o doador. */
export interface MensagemModelo {
  max: number;
  campos: Record<CampoMensagem, CampoModelo>;
  fixos: Partial<Record<'REFORMULE' | 'REFORMULE_PERMANENCIA', string>>;
}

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
  getMensagemModelo: (): Promise<MensagemModelo> =>
    apiClient('/api/admin/captacao/hemovida/mensagens/modelo'),
};
