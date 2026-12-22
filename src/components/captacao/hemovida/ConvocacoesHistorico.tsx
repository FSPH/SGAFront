import React, { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, Megaphone, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EMPTY, formatDateTime } from '@/lib/format'
import { CONVOCACOES_PAGE_SIZE, hemovidaConvocacaoService } from '@/services/hemovidaConvocacaoService'
import type { ConversaEstado, HemovidaConvocacao, HemovidaConvocacaoEnvio } from '@/services/hemovidaConvocacaoService'
import { errorMessage } from '../captacaoLogic'
import { SITUACAO_CONFIG, fmtTipo, parseSituacao } from '../estoqueSituacao'
import { CONVERSA_ESTADO, ENVIO_STATUS, ENVIO_TIPO_LABEL, MODO_LABEL, resumoRespostas } from './convocacaoLogic'

interface Props {
  /** Muda a cada novo disparo: volta para a primeira página e recarrega. */
  refreshKey?: number
}

type Detalhe = { loading: boolean; error: string | null; envios: HemovidaConvocacaoEnvio[] }

const COLS = 8

/** Cor do resumo de respostas por estado (mesma paleta dos contadores de envio). */
const RESPOSTA_COR: Record<ConversaEstado, string> = {
  CONFIRMADA: 'text-[#11643A]',
  RECUSADA: 'text-[#374151]',
  BLOQUEADA: 'text-[#9B1C13]',
  AGUARDANDO_RESPOSTA: 'text-[#92400E]',
  EXPIRADA: 'text-[#6B7280]',
  SUBSTITUIDA: 'text-[#6B7280]',
}

/** "12 confirmaram · 3 recusaram · 1 bloqueou" (só estados com conversa; nunca o texto do doador). */
function ResumoRespostas({ respostas }: { respostas: HemovidaConvocacao['respostas'] }) {
  const itens = resumoRespostas(respostas)
  if (itens.length === 0) return <span className="text-[#6B7280]">Sem respostas</span>
  return (
    <span className="flex flex-wrap gap-x-1.5 gap-y-0.5">
      {itens.map((i, idx) => (
        <span key={i.estado} className={`whitespace-nowrap font-semibold ${RESPOSTA_COR[i.estado]}`}>
          {i.texto}{idx < itens.length - 1 && <span className="font-normal text-[#9CA3AF]" aria-hidden="true"> ·</span>}
        </span>
      ))}
    </span>
  )
}

/** Histórico paginado das convocações por WhatsApp; a linha expande com o status de cada envio. */
export const ConvocacoesHistorico: React.FC<Props> = ({ refreshKey = 0 }) => {
  const [page, setPage] = useState(0)
  const [itens, setItens] = useState<HemovidaConvocacao[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aberta, setAberta] = useState<number | null>(null)
  const [detalhes, setDetalhes] = useState<Record<number, Detalhe>>({})
  const reqId = useRef(0)

  const carregar = useCallback(async (p: number) => {
    const id = ++reqId.current
    setLoading(true)
    setError(null)
    try {
      const res = await hemovidaConvocacaoService.listar(p)
      if (id !== reqId.current) return
      setItens(res.itens)
      setTotal(res.total)
      setDetalhes({})
    } catch (e) {
      if (id === reqId.current) setError(errorMessage(e, 'Não foi possível carregar o histórico de convocações.'))
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    // novo disparo: volta à primeira página
    setPage(0); setAberta(null)
    void carregar(0)
  }, [refreshKey, carregar])

  const irPara = (p: number) => { setPage(p); setAberta(null); void carregar(p) }

  const carregarDetalhe = async (convId: number) => {
    setDetalhes((d) => ({ ...d, [convId]: { loading: true, error: null, envios: [] } }))
    try {
      const res = await hemovidaConvocacaoService.detalhe(convId)
      setDetalhes((d) => ({ ...d, [convId]: { loading: false, error: null, envios: res.envios } }))
    } catch (e) {
      setDetalhes((d) => ({ ...d, [convId]: { loading: false, error: errorMessage(e, 'Não foi possível carregar os envios.'), envios: [] } }))
    }
  }

  const alternar = (convId: number) => {
    if (aberta === convId) { setAberta(null); return }
    setAberta(convId)
    const atual = detalhes[convId]
    if (!atual || atual.error) void carregarDetalhe(convId)
  }

  const totalPaginas = Math.max(1, Math.ceil(total / CONVOCACOES_PAGE_SIZE))

  return (
    <section aria-labelledby="convocacoes-historico-titulo" className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="convocacoes-historico-titulo" className="m-0 text-xl font-extrabold text-[#1F2937]">Histórico de convocações</h2>
        <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" disabled={loading} onClick={() => irPara(page)}>
          <RefreshCw className={loading ? 'animate-spin' : undefined} aria-hidden="true" />
          Atualizar
        </Button>
      </div>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(16,24,40,.05)]">
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm font-semibold text-[#9B1C13]">
            <span className="min-w-0 flex-1">{error}</span>
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" onClick={() => irPara(page)}>Tentar novamente</Button>
          </div>
        ) : loading && itens.length === 0 ? (
          <div role="status" aria-label="Carregando histórico" className="space-y-2 p-4">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}
          </div>
        ) : itens.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-[#FFF1F0]" aria-hidden="true">
              <Megaphone className="size-7 text-[#B42318]" />
            </span>
            <p className="m-0 text-[15px] font-bold text-[#1F2937]">Nenhuma convocação ainda</p>
            <p className="m-0 mt-1 text-sm text-[#4B5563]">
              Quando um tipo sanguíneo estiver em nível crítico ou emergência, use &quot;Chamar doadores&quot; no card para enviar mensagens.
            </p>
          </div>
        ) : (
          <>
            <Table aria-label="Convocações enviadas" aria-busy={loading}>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Modo</TableHead>
                  <TableHead>Agenda</TableHead>
                  <TableHead className="text-right">Enviados / Falhas / Pendentes / Cancelados</TableHead>
                  <TableHead>Respostas</TableHead>
                  <TableHead>Disparado por</TableHead>
                  <TableHead className="w-12"><span className="sr-only">Detalhes</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map((c) => {
                  const cfg = SITUACAO_CONFIG[parseSituacao(c.situacaoEstoque)]
                  const expandida = aberta === c.id
                  const detalheId = `convocacao-detalhe-${c.id}`
                  return (
                    <Fragment key={c.id}>
                      <TableRow className="cursor-pointer" onClick={() => alternar(c.id)}>
                        <TableCell className="whitespace-nowrap text-[#1F2937]">{formatDateTime(c.criadoEm)}</TableCell>
                        <TableCell>
                          <Badge className="h-6 gap-1.5 px-2.5 text-xs font-bold" style={{ background: cfg.bg, color: cfg.text }}>
                            {fmtTipo(c.tipoSanguineo)} <span className="font-semibold">· {cfg.label}</span>
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[#374151]">
                          {MODO_LABEL[c.modo]} <span className="text-[#4B5563]">({c.totalDestinatarios.toLocaleString('pt-BR')})</span>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate text-[#374151]" title={c.agenda?.name}>
                          {c.agenda ? c.agenda.name : <span className="text-[#6B7280]">Sem agenda</span>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                          <span className="text-[#11643A]" title="Enviados">{c.contadores.SENT}</span>
                          <span className="text-[#9CA3AF]" aria-hidden="true"> / </span>
                          <span className="text-[#9B1C13]" title="Falhas">{c.contadores.FAILED}</span>
                          <span className="text-[#9CA3AF]" aria-hidden="true"> / </span>
                          <span className="text-[#4B5563]" title="Pendentes">{c.contadores.PENDING}</span>
                          <span className="text-[#9CA3AF]" aria-hidden="true"> / </span>
                          <span className="text-[#6B7280]" title="Cancelados (contato bloqueado antes do envio)">{c.contadores.CANCELED}</span>
                          <span className="sr-only">
                            : {c.contadores.SENT} enviados, {c.contadores.FAILED} falhas, {c.contadores.PENDING} pendentes, {c.contadores.CANCELED} cancelados
                          </span>
                        </TableCell>
                        <TableCell className="min-w-[140px] text-sm"><ResumoRespostas respostas={c.respostas} /></TableCell>
                        <TableCell className="max-w-[180px] truncate text-[#374151]">{c.criadoPorNome || EMPTY}</TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-expanded={expandida}
                            aria-controls={detalheId}
                            aria-label={`${expandida ? 'Ocultar' : 'Ver'} envios da convocação de ${formatDateTime(c.criadoEm)}`}
                            onClick={(e) => { e.stopPropagation(); alternar(c.id) }}
                          >
                            <ChevronDown className={`transition-transform motion-reduce:transition-none ${expandida ? 'rotate-180' : ''}`} aria-hidden="true" />
                          </Button>
                        </TableCell>
                      </TableRow>
                      {expandida && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={COLS} id={detalheId} className="bg-[#F8FAFC] p-3 sm:p-4">
                            <DetalheEnvios detalhe={detalhes[c.id]} onRetry={() => void carregarDetalhe(c.id)} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>

            {total > CONVOCACOES_PAGE_SIZE && (
              <nav aria-label="Paginação do histórico" className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] px-4 py-3 text-sm text-[#374151]">
                <span>{total.toLocaleString('pt-BR')} convocações</span>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="icon" aria-label="Página anterior" disabled={loading || page === 0} onClick={() => irPara(page - 1)}>
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                  <span aria-current="page">Página {page + 1} de {totalPaginas}</span>
                  <Button type="button" variant="outline" size="icon" aria-label="Próxima página" disabled={loading || page >= totalPaginas - 1} onClick={() => irPara(page + 1)}>
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function DetalheEnvios({ detalhe, onRetry }: { detalhe: Detalhe | undefined; onRetry: () => void }) {
  if (!detalhe || detalhe.loading) {
    return <p role="status" className="m-0 flex items-center gap-2 text-sm text-[#4B5563]"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Carregando envios…</p>
  }
  if (detalhe.error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-[#9B1C13]">
        <span>{detalhe.error}</span>
        <Button type="button" variant="outline" size="sm" className="min-h-[44px] sm:min-h-8" onClick={onRetry}>Tentar de novo</Button>
      </div>
    )
  }
  if (detalhe.envios.length === 0) {
    return <p className="m-0 text-sm text-[#4B5563]">Nenhum envio registrado nesta convocação.</p>
  }
  return (
    <Table aria-label="Envios da convocação" containerClassName="max-h-72 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white">
      <TableHeader>
        <TableRow>
          <TableHead>Registro</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Conversa</TableHead>
          <TableHead>Horário</TableHead>
          <TableHead className="hidden sm:table-cell">Erro</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {detalhe.envios.map((e) => {
          const st = ENVIO_STATUS[e.status] ?? { label: e.status, variant: 'outline' as const }
          const conversa = e.tipo === 'CONVOCACAO' && e.conversaEstado ? CONVERSA_ESTADO[e.conversaEstado] : null
          return (
            <TableRow key={e.id}>
              <TableCell className="font-mono text-[#1F2937]">{e.registro}</TableCell>
              <TableCell>
                <Badge variant={e.tipo === 'CONVOCACAO' ? 'outline' : 'secondary'}>{ENVIO_TIPO_LABEL[e.tipo] ?? 'Resposta'}</Badge>
              </TableCell>
              <TableCell><Badge variant={st.variant}>{st.label}</Badge></TableCell>
              <TableCell>{conversa ? <Badge variant={conversa.variant}>{conversa.label}</Badge> : <span className="text-[#6B7280]">{EMPTY}</span>}</TableCell>
              <TableCell className="whitespace-nowrap text-[#374151]">{formatDateTime(e.sentAt)}</TableCell>
              <TableCell className="hidden sm:table-cell max-w-[260px] truncate text-[#4B5563]" title={e.lastError ?? undefined}>{e.lastError || EMPTY}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
