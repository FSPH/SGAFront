export type HemovidaSituacao = 'INTERVALO CUMPRIDO' | 'PROXIMO DO RETORNO' | 'AGUARDANDO INTERVALO';
export type TelefoneStatus = 'ok' | 'corrigido' | 'fixo' | 'invalido' | 'manual';

export interface HemovidaDoador {
  registro: string;
  nome: string;
  /** Sempre vazio: o documento não é mais copiado do Hemovida (minimização LGPD). Mantido por compatibilidade. */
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

/** Status do espelho de doadores no servidor (cópia periódica do Hemovida). Espelha HemovidaSyncStatus do back. */
export interface HemovidaSyncStatus {
  /** Último sync com sucesso (ISO) ou null se nunca sincronizou. */
  atualizadoEm: string | null;
  defasagemSegundos: number | null;
  /** Dados possivelmente desatualizados (o Hemovida não respondeu nas últimas rodadas): mostrar aviso. */
  desatualizado: boolean;
  /** A convocação por WhatsApp está bloqueada (sem sync recente o bastante). */
  convocacaoBloqueada: boolean;
  emAndamento: boolean;
  ultimoStatus: 'SUCESSO' | 'FALHA' | 'ABORTADO' | null;
  ultimoErroCodigo: string | null;
  totalDoadores: number;
  /** Quando o próximo "Atualizar" manual fica disponível (ISO) ou null. */
  syncManualDisponivelEm: string | null;
}

/** Contagem de um tipo compatível na prévia da convocação (modo "todos"). */
export interface HemovidaContagemTipo {
  tipoSanguineo: string;
  /** Intervalo de doação cumprido. */
  aptos: number;
  semWhatsapp: number;
  /** Pediram para não receber mais mensagens (bloqueio de contato): ficam de fora. */
  bloqueados: number;
  /** Convocados recentemente (ficam de fora). */
  emCooldown: number;
  /** Receberiam a mensagem agora. */
  elegiveis: number;
}

/** Resposta de GET /doadores/contagem: prévia da convocação numa única chamada (mesma regra do envio). */
export interface HemovidaContagem {
  tipoSanguineo: string;
  /** Como a mensagem chega ao doador, com um nome fictício (nunca o de um doador real). */
  mensagemExemplo: string;
  tiposCompativeis: string[];
  porTipo: HemovidaContagemTipo[];
  /** `limite` = cortados pelo teto de destinatários. */
  total: HemovidaContagemTipo & { limite: number };
  sync: HemovidaSyncStatus;
}
