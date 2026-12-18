/** Regras puras da convocação de doadores por WhatsApp (sem React, testáveis). */
import { ApiError } from '@/lib/apiClient'
import type { HemovidaDoador } from '@/shared/hemovida'
import type { ConvocacaoEnvioStatus, ConvocacaoModo } from '@/services/hemovidaConvocacaoService'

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
  dados: { elegiveis: number; semWhatsApp: number; selecionados: number },
): ResumoConvocacao {
  const chamados = modo === 'TODOS' ? dados.elegiveis : dados.selecionados
  const ignorados: ResumoConvocacao['ignorados'] = []
  if (modo === 'SELECIONADOS' && dados.elegiveis > dados.selecionados) {
    ignorados.push({ motivo: 'elegíveis não selecionados', quantidade: dados.elegiveis - dados.selecionados })
  }
  if (dados.semWhatsApp > 0) {
    ignorados.push({ motivo: 'sem WhatsApp válido no cadastro', quantidade: dados.semWhatsApp })
  }
  return { chamados, ignorados }
}

/**
 * Prévia exibida na confirmação — deve ser idêntica ao TEMPLATE_CONVOCACAO do backend.
 * Se o template mudar no back, atualizar aqui também.
 */
export function previaMensagem(tipo: string, hemocentro: string, primeiroNome = 'Maria'): string {
  return (
    `Olá, ${primeiroNome}! O estoque de sangue ${tipo} do ${hemocentro} está em nível crítico e você já pode doar novamente. ` +
    'Seu tipo sanguíneo é compatível e sua doação pode salvar vidas. Contamos com você!'
  )
}

/** O back recusa o disparo quando o envio por WhatsApp está desligado no servidor (código dedicado ou 503). */
export const isWhatsAppDesabilitado = (e: unknown): boolean =>
  e instanceof ApiError && (e.code === 'WHATSAPP_DISABLED' || e.status === 503)

export const ENVIO_STATUS: Record<ConvocacaoEnvioStatus, { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }> = {
  PENDING: { label: 'Pendente', variant: 'secondary' },
  SENDING: { label: 'Enviando', variant: 'warning' },
  SENT:    { label: 'Enviado',  variant: 'success' },
  FAILED:  { label: 'Falhou',   variant: 'destructive' },
}

export const MODO_LABEL: Record<ConvocacaoModo, string> = {
  TODOS: 'Todos elegíveis',
  SELECIONADOS: 'Selecionados',
}

export const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`
