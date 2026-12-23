/** Regras puras da convocação de doadores por WhatsApp (sem React, testáveis). */
import { ApiError } from '@/lib/apiClient'
import { EMPTY, formatDateISO } from '@/lib/format'
import type { HemovidaDoador } from '@/shared/hemovida'
import type {
  ContadoresResposta, ConversaEstado, ConvocacaoEnvioStatus, ConvocacaoEnvioTipo, ConvocacaoModo,
} from '@/services/hemovidaConvocacaoService'

/** "a +" / "A−" → "A+" / "A-". */
export const normalizarTipo = (tipo: string): string =>
  tipo.replace(/\s+/g, '').replace(/−/g, '-').toUpperCase()

/**
 * Doadores cujas hemácias são compatíveis com o receptor do tipo informado (ABO/Rh), o próprio tipo primeiro.
 * Precisa ser a MESMA regra usada pelo back no modo "TODOS".
 */
const COMPATIVEIS: Record<string, string[]> = {
  'O-':  ['O-'],
  'O+':  ['O+', 'O-'],
  'A-':  ['A-', 'O-'],
  'A+':  ['A+', 'A-', 'O+', 'O-'],
  'B-':  ['B-', 'O-'],
  'B+':  ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
}

export function tiposCompativeis(tipo: string): string[] {
  const t = normalizarTipo(tipo)
  return COMPATIVEIS[t] ?? [t]
}

/** Só os últimos 4 dígitos ficam visíveis (LGPD: nada de telefone completo na tela). */
export function mascararTelefone(numero: string | null | undefined): string {
  const digits = (numero ?? '').replace(/\D/g, '')
  if (digits.length < 4) return '••••'
  return `••••${digits.slice(-4)}`
}

export const ultimos4 = (numero: string | null | undefined): string => (numero ?? '').replace(/\D/g, '').slice(-4)

/** Elegível = intervalo cumprido + WhatsApp válido (o back só preenche `whatsapp` quando o número é utilizável). */
export const temWhatsApp = (d: Pick<HemovidaDoador, 'whatsapp'>): boolean => Boolean(d.whatsapp)

/** Separa doadores em aptos (com WhatsApp) e inaptos (sem WhatsApp). Ambos ficam na lista do passo 2. */
export function separarElegiveis(doadores: HemovidaDoador[]): { elegiveis: HemovidaDoador[]; semWhatsApp: number } {
  const elegiveis: HemovidaDoador[] = []
  let semWhatsApp = 0
  for (const d of doadores) {
    if (d.situacao !== 'INTERVALO CUMPRIDO') continue
    if (temWhatsApp(d)) elegiveis.push(d)
    else semWhatsApp++
  }
  return { elegiveis, semWhatsApp }
}

/** Lista completa para o passo 2: aptos primeiro, depois sem WhatsApp (desabilitados). */
export function listaParaSelecao(doadores: HemovidaDoador[]): { apto: HemovidaDoador[]; semWhatsApp: HemovidaDoador[] } {
  const apto: HemovidaDoador[] = []
  const semWhatsApp: HemovidaDoador[] = []
  for (const d of doadores) {
    if (d.situacao !== 'INTERVALO CUMPRIDO') continue
    if (temWhatsApp(d)) apto.push(d)
    else semWhatsApp.push(d)
  }
  return { apto, semWhatsApp }
}

/** Busca local por nome (sem acento, sem caixa). */
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export function filtrarPorNome<T extends { nome: string }>(lista: T[], busca: string): T[] {
  const q = semAcento(busca.trim())
  if (!q) return lista
  return lista.filter((d) => semAcento(d.nome).includes(q))
}

export interface ResumoConvocacao {
  chamados: number
  ignorados: { motivo: string; quantidade: number }[]
}

export function resumoConvocacao(
  modo: ConvocacaoModo,
  dados: { elegiveis: number; semWhatsApp: number; selecionados: number; bloqueados?: number },
): ResumoConvocacao {
  const chamados = modo === 'TODOS' ? dados.elegiveis : dados.selecionados
  const ignorados: ResumoConvocacao['ignorados'] = []
  if (modo === 'SELECIONADOS' && dados.elegiveis > dados.selecionados) {
    ignorados.push({ motivo: 'elegíveis não selecionados', quantidade: dados.elegiveis - dados.selecionados })
  }
  if (dados.semWhatsApp > 0) {
    ignorados.push({ motivo: 'sem WhatsApp válido no cadastro', quantidade: dados.semWhatsApp })
  }
  if ((dados.bloqueados ?? 0) > 0) {
    ignorados.push({ motivo: 'pediram para não receber mensagens', quantidade: dados.bloqueados ?? 0 })
  }
  return { chamados, ignorados }
}

/** 422 AGENDA_INDISPONIVEL do disparo: a mensagem do campo `agendaId` (ou a geral); null para qualquer outro erro. */
export function agendaIndisponivelErro(e: unknown): string | null {
  if (!(e instanceof ApiError) || e.code !== 'AGENDA_INDISPONIVEL') return null
  return e.fields?.agendaId || e.message || 'A agenda escolhida não pode receber convocações agora.'
}

/**
 * Aviso do convite antecipado (doador ainda no intervalo entre doações), com a data a partir da qual pode doar quando conhecida.
 * null quando o doador já pode doar.
 */
export function avisoConviteAntecipado(d: Pick<HemovidaDoador, 'situacao' | 'proximaDoacao'>): string | null {
  if (d.situacao === 'INTERVALO CUMPRIDO') return null
  const data = formatDateISO(d.proximaDoacao)
  return data !== EMPTY
    ? `Este doador ainda não cumpriu o intervalo entre doações; pode doar a partir de ${data}. O convite vai como antecipado.`
    : 'Este doador ainda não cumpriu o intervalo entre doações. O convite vai como antecipado.'
}

/** Motivos de recusa do 422 SEM_DESTINATARIOS com texto próprio (singular, plural), na ordem em que aparecem. */
const MOTIVO_SEM_DESTINATARIO: Record<string, [string, string]> = {
  COOLDOWN: [
    'recebeu uma convocação recentemente (aguarde o intervalo entre convocações)',
    'receberam uma convocação recentemente (aguarde o intervalo entre convocações)',
  ],
  BLOQUEADO: ['pediu para não receber mais mensagens', 'pediram para não receber mais mensagens'],
  SEM_WHATSAPP: ['está sem WhatsApp válido no cadastro', 'estão sem WhatsApp válido no cadastro'],
  NAO_ENCONTRADO: [
    'não foi encontrado na base de doadores (atualize a lista)',
    'não foram encontrados na base de doadores (atualize a lista)',
  ],
}

/**
 * 422 SEM_DESTINATARIOS do disparo (corpo: `{ code, ignorados, ignoradosPorMotivo: { MOTIVO: n } }`): explica por que ninguém
 * recebeu (cooldown, bloqueio, sem WhatsApp, fora da base); outros motivos caem no texto geral. null para qualquer outro erro.
 */
export function semDestinatarioMensagem(e: unknown): string | null {
  if (!(e instanceof ApiError) || e.code !== 'SEM_DESTINATARIOS') return null
  const body = e.body as { ignoradosPorMotivo?: Record<string, unknown> } | undefined
  const porMotivo = body?.ignoradosPorMotivo ?? {}
  const partes = Object.entries(MOTIVO_SEM_DESTINATARIO).flatMap(([motivo, [um, varios]]) => {
    const n = Number(porMotivo[motivo] ?? 0)
    return Number.isFinite(n) && n > 0 ? [`${plural(n, 'doador', 'doadores')} ${n === 1 ? um : varios}`] : []
  })
  if (partes.length === 0) return 'Nenhum doador elegível para esta convocação. Nenhuma mensagem foi agendada.'
  return `Nenhuma mensagem foi agendada: ${partes.join('; ')}.`
}

/** O back recusa o disparo quando o envio por WhatsApp está desligado no servidor (código dedicado ou 503). */
export const isWhatsAppDesabilitado = (e: unknown): boolean =>
  e instanceof ApiError && (e.code === 'WHATSAPP_DISABLED' || e.status === 503)

export const ENVIO_STATUS: Record<ConvocacaoEnvioStatus, { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'outline' }> = {
  PENDING: { label: 'Pendente', variant: 'secondary' },
  SENDING: { label: 'Enviando', variant: 'warning' },
  SENT:    { label: 'Enviado',  variant: 'success' },
  FAILED:  { label: 'Falhou',   variant: 'destructive' },
  CANCELED: { label: 'Cancelado', variant: 'outline' },
}

/** Tipo do envio: a convocação em si ou uma resposta automática da conversa (o texto nunca aparece). */
export const ENVIO_TIPO_LABEL: Record<ConvocacaoEnvioTipo, string> = {
  CONVOCACAO: 'Convocação',
  RESPOSTA_SIM: 'Resposta',
  RESPOSTA_SIM_SEM_AGENDA: 'Resposta',
  RESPOSTA_NAO: 'Resposta',
  PERMANENCIA_MANTIDA: 'Resposta',
  REFORMULE: 'Resposta',
  REFORMULE_PERMANENCIA: 'Resposta',
  CONFIRMA_BLOQUEIO: 'Resposta',
}

/** Estado da conversa aberta pela convocação (só o estado: nunca o texto do doador nem o motivo do bloqueio). */
export const CONVERSA_ESTADO: Record<ConversaEstado, { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'outline' }> = {
  AGUARDANDO_RESPOSTA: { label: 'Aguardando resposta', variant: 'warning' },
  CONFIRMADA:          { label: 'Confirmado',          variant: 'success' },
  RECUSADA:            { label: 'Recusado',            variant: 'secondary' },
  BLOQUEADA:           { label: 'Bloqueado',           variant: 'destructive' },
  EXPIRADA:            { label: 'Expirado',            variant: 'outline' },
  SUBSTITUIDA:         { label: 'Substituído',         variant: 'outline' },
}

/** Verbo do resumo de respostas por estado (singular, plural). */
const RESPOSTA_RESUMO: Record<ConversaEstado, [string, string]> = {
  CONFIRMADA:          ['confirmou', 'confirmaram'],
  RECUSADA:            ['recusou', 'recusaram'],
  BLOQUEADA:           ['bloqueou', 'bloquearam'],
  AGUARDANDO_RESPOSTA: ['aguardando', 'aguardando'],
  EXPIRADA:            ['expirou', 'expiraram'],
  SUBSTITUIDA:         ['substituída', 'substituídas'],
}

/** Ordem do resumo: o que importa para a operação primeiro. */
const ORDEM_RESUMO: readonly ConversaEstado[] = ['CONFIRMADA', 'RECUSADA', 'BLOQUEADA', 'AGUARDANDO_RESPOSTA', 'EXPIRADA', 'SUBSTITUIDA']

/** "12 confirmaram · 3 recusaram · 1 bloqueou" (só os estados com contagem); [] se nenhuma conversa ainda. */
export function resumoRespostas(respostas: ContadoresResposta): { estado: ConversaEstado; texto: string }[] {
  return ORDEM_RESUMO
    .filter((e) => (respostas[e] ?? 0) > 0)
    .map((e) => ({ estado: e, texto: plural(respostas[e], ...RESPOSTA_RESUMO[e]) }))
}

export const MODO_LABEL: Record<ConvocacaoModo, string> = {
  TODOS: 'Todos elegíveis',
  SELECIONADOS: 'Selecionados',
}

export const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`
