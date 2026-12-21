/** Regras puras do aviso/feedback do espelho de doadores (cópia periódica do Hemovida no servidor). Sem React, testáveis. */
import { ApiError } from '@/lib/apiClient'
import type { HemovidaSyncStatus } from '@/shared/hemovida'

const fmtDataHora = (iso: string): string =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Texto do aviso quando a base pode estar velha (null = sem aviso). */
export function avisoSync(sync: HemovidaSyncStatus | null | undefined): { titulo: string; detalhe: string; grave: boolean } | null {
  if (!sync || !sync.desatualizado) return null
  const quando = sync.atualizadoEm
    ? `A última atualização com o Hemovida foi em ${fmtDataHora(sync.atualizadoEm)}.`
    : 'A base ainda não foi copiada do Hemovida.'
  return {
    titulo: sync.atualizadoEm ? 'Dados de doadores possivelmente desatualizados' : 'Base de doadores ainda não sincronizada',
    detalhe: sync.convocacaoBloqueada
      ? `${quando} O envio de convocações por WhatsApp fica bloqueado até a próxima atualização.`
      : `${quando} A lista pode não refletir doações recentes; o sistema tenta de novo automaticamente.`,
    grave: sync.convocacaoBloqueada,
  }
}

const minutos = (segundos: number) => Math.max(1, Math.ceil(segundos / 60))

/** Mensagem do pedido de atualização manual (409 já em andamento, 429 aguarde). */
export function mensagemSyncErro(e: unknown): { texto: string; emAndamento: boolean } {
  if (e instanceof ApiError && e.status === 409) {
    return { texto: 'Já há uma atualização em andamento. A lista é recarregada quando terminar.', emAndamento: true }
  }
  if (e instanceof ApiError && e.status === 429) {
    const espera = e.retryAfterSeconds != null ? ` Tente de novo em ${minutos(e.retryAfterSeconds)} min.` : ' Tente de novo em instantes.'
    return { texto: `A base foi atualizada há pouco.${espera}`, emAndamento: false }
  }
  return { texto: 'Não foi possível pedir a atualização agora. Tente de novo em instantes.', emAndamento: false }
}

/** Mensagem ao fim da atualização manual, pelo último status do servidor. */
export function mensagemSyncFim(sync: HemovidaSyncStatus): { texto: string; erro: boolean } {
  if (sync.ultimoStatus === 'SUCESSO') return { texto: 'Base de doadores atualizada.', erro: false }
  return { texto: 'Não foi possível atualizar com o Hemovida agora. A lista mostra a última cópia disponível.', erro: true }
}
