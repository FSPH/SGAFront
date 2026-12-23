import type { CampoMensagem, CampoModelo, MensagemTemplate } from '@/services/estoqueService'

/** Todos os campos editáveis, na ordem da conversa com o doador. */
export const CAMPOS_MENSAGEM: readonly CampoMensagem[] = [
  'convocacaoTexto',
  'respostaSimTexto',
  'respostaSimSemAgendaTexto',
  'respostaNaoTexto',
  'permanenciaMantidaTexto',
  'confirmaBloqueioTexto',
]

export const TEMPLATE_VAZIO: MensagemTemplate = {
  convocacaoTexto: null,
  respostaSimTexto: null,
  respostaSimSemAgendaTexto: null,
  respostaNaoTexto: null,
  permanenciaMantidaTexto: null,
  confirmaBloqueioTexto: null,
}

/*
 * Avisos best-effort enquanto o usuário digita: NÃO bloqueiam o salvar. Quem decide é o 422 do PATCH
 * (TEMPLATE_INVALIDO); aqui só antecipamos os casos óbvios para o usuário não descobrir só no erro.
 */
const PARECE_LINK = /(https?:\/\/|www\.|mailto:|tel:)/i

/**
 * Respostas que o sistema interpreta como comando do doador (comparação sem acento, palavra inteira). Espelho do PALAVRAS_COMANDO do
 * back (respostaDoador.ts); o back ainda pega a palavra soletrada ("S.I.M"), aqui não.
 */
const PALAVRAS_DE_COMANDO = new Set(['SIM', 'S', 'NAO', 'N', 'NEGATIVO', 'NUNCA', 'PARAR', 'PARE', 'SAIR', 'CANCELAR', 'STOP'])

/** Campos cujo texto o servidor recusa se tiver palavra de comando (o doador poderia responder ao preâmbulo por engano). */
const CAMPOS_SEM_PALAVRA_DE_COMANDO: ReadonlySet<CampoMensagem> = new Set<CampoMensagem>(['permanenciaMantidaTexto', 'confirmaBloqueioTexto'])

/** Preâmbulos com final fixo: o servidor limita as quebras de linha (para o final não cair no "Ler mais" do WhatsApp). */
const CAMPOS_PREAMBULO: ReadonlySet<CampoMensagem> = new Set<CampoMensagem>(['respostaNaoTexto', 'permanenciaMantidaTexto', 'confirmaBloqueioTexto'])
const MAX_QUEBRAS = 3
const MAX_QUEBRAS_SEGUIDAS = 2

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')

/** Palavras de comando presentes no texto (sem repetição, na forma digitada em maiúsculas). */
export function palavrasDeComando(texto: string): string[] {
  const achadas = new Set<string>()
  // normaliza ANTES de separar: senão a marca de acento de um "não" decomposto (NFD) vira separador ("na" + "o")
  const normalizado = texto.replace(/\p{Cf}/gu, '').normalize('NFKC')
  for (const token of normalizado.split(/[^\p{L}\p{N}\p{M}]+/u)) {
    if (token && PALAVRAS_DE_COMANDO.has(semAcento(token).toUpperCase())) achadas.add(token.normalize('NFC').toUpperCase())
  }
  return [...achadas]
}

function quebrasDemais(texto: string): boolean {
  const t = texto.replace(/\r\n/g, '\n')
  const total = t.match(/[\n\r\u2028\u2029]/g)?.length ?? 0
  const seguidas = new RegExp(`(?:[\\n\\r\\u2028\\u2029][^\\S\\n\\r\\u2028\\u2029]*){${MAX_QUEBRAS_SEGUIDAS + 1}}`).test(t)
  return total > MAX_QUEBRAS || seguidas
}

export function avisosTexto(campo: CampoMensagem, texto: string): string[] {
  const avisos: string[] = []
  if (PARECE_LINK.test(texto)) avisos.push('Parece haver um endereço (http, www, mailto ou tel). Links não são aceitos neste texto.')
  if (CAMPOS_PREAMBULO.has(campo) && quebrasDemais(texto)) {
    avisos.push(
      `Use no máximo ${MAX_QUEBRAS} quebras de linha (e até ${MAX_QUEBRAS_SEGUIDAS} seguidas): com mais que isso, o final fixo fica escondido no "Ler mais" do WhatsApp.`,
    )
  }
  if (CAMPOS_SEM_PALAVRA_DE_COMANDO.has(campo)) {
    const achadas = palavrasDeComando(texto)
    if (achadas.length > 0) {
      avisos.push(
        `Evite ${achadas.map((p) => `"${p}"`).join(', ')}: palavras de resposta (SIM, S, NÃO, N, NEGATIVO, NUNCA, PARAR, PARE, SAIR, CANCELAR, STOP) não são aceitas neste texto, porque o doador poderia responder a elas por engano.`,
      )
    }
  }
  // Espelha a regra do back (422 TEMPLATE_INVALIDO em respostaSimTexto): o texto do SIM precisa do {link} de agendamento.
  if (campo === 'respostaSimTexto' && texto.trim() !== '' && !texto.includes('{link}')) {
    avisos.push('Este texto precisa conter {link}: é por ele que o doador recebe o endereço para agendar.')
  }
  return avisos
}

/** Valores fictícios que substituem as variáveis conhecidas na prévia (nunca dados reais). */
export const EXEMPLOS_VARIAVEIS: Readonly<Record<string, string>> = {
  link: 'https://exemplo.gov.br/agendar/abc123',
  nome: 'Maria',
}

/** Troca só as variáveis conhecidas por exemplos; variável desconhecida fica literal. */
const comExemplos = (texto: string) =>
  texto.replace(/\{(\w+)\}/g, (inteiro, nome: string) => (Object.prototype.hasOwnProperty.call(EXEMPLOS_VARIAVEIS, nome) ? EXEMPLOS_VARIAVEIS[nome]! : inteiro))

/** Mensagem que o doador recebe, com dados de exemplo: o rascunho (ou o padrão, se em branco) + o final fixo, quando houver. */
export function previaMensagem(rascunho: string, modelo: CampoModelo): string {
  const inicio = rascunho.trim() || modelo.padrao
  return comExemplos(modelo.sufixoFixo ? `${inicio}\n${modelo.sufixoFixo}` : inicio)
}
