export type HemovidaSituacao = 'INTERVALO CUMPRIDO' | 'PROXIMO DO RETORNO' | 'AGUARDANDO INTERVALO';
export type TelefoneStatus = 'ok' | 'corrigido' | 'fixo' | 'invalido' | 'manual';

export interface HemovidaDoador {
  registro: string;
  nome: string;
  documento: string;
  idade: number | null;
  tipoSanguineo: string;
  doacoes: number;
  doacoes365: number;
  ultimaDoacao: string | null;
  proximaDoacao: string | null;
  diasParaRetorno: number | null;
  situacao: HemovidaSituacao;
  telefoneOriginal: string;
  telefoneNumero: string;
  telefoneFormatado: string;
  telefoneStatus: TelefoneStatus;
  telefoneMotivo: string;
  whatsapp: string;
  contatado: boolean;
  contatadoEm: string | null;
}
