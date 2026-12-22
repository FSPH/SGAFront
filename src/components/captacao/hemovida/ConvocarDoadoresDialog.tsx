import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Loader2, Megaphone, Search, Send, UserCheck, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { selectCls } from '@/components/admin/crud/fieldClasses'
import { formatDateISO } from '@/lib/format'
import { hemovidaService } from '@/services/hemovidaService'
import { hemovidaConvocacaoService } from '@/services/hemovidaConvocacaoService'
import type { AgendaConvocavel, ConvocacaoModo } from '@/services/hemovidaConvocacaoService'
import type { HemovidaDoador } from '@/shared/hemovida'
import { errorMessage } from '../captacaoLogic'
import { SITUACAO_CONFIG, fmtTipo, parseSituacao } from '../estoqueSituacao'
import {
  agendaIndisponivelErro, avisoConviteAntecipado, isWhatsAppDesabilitado, mascararTelefone, normalizarTipo, plural,
  resumoConvocacao, semDestinatarioMensagem, temWhatsApp, tiposCompativeis, ultimos4,
} from './convocacaoLogic'

/** Tamanho da página do passo 2 (server-side). */
const LISTA_PAGE_SIZE = 50

type Passo = 'modo' | 'lista' | 'confirmar'

/** Doador do convite individual (tela de Doadores): o que o diálogo mostra e envia (só o `registro` vai para o servidor). */
type DoadorUnico = Pick<HemovidaDoador, 'registro' | 'nome' | 'tipoSanguineo' | 'situacao' | 'proximaDoacao'>

interface BaseProps {
  open: boolean
  onClose: () => void
  onConvocado?: (r: { id: number; totalDestinatarios: number }) => void
}

/** Convocação pelo estoque (tela de Estoque): modo → lista → confirmação. */
interface PropsEstoque extends BaseProps {
  tipoSanguineo: string
  situacao: string
  quantidadeEstoque: number
  doadorUnico?: undefined
}

/**
 * Convite individual (tela de Doadores): abre direto na confirmação, com o próprio doador selecionado (`individual: true` no envio).
 * Aceita doador ainda no intervalo (convite antecipado); o servidor mantém cooldown, bloqueio e WhatsApp.
 */
interface PropsIndividual extends BaseProps {
  doadorUnico: DoadorUnico
  tipoSanguineo?: undefined
  situacao?: undefined
  quantidadeEstoque?: undefined
}

type Props = PropsEstoque | PropsIndividual

interface Previa {
  total: number
  semWhatsApp: number
  /** Pediram para não receber mais mensagens (bloqueio de contato). */
  bloqueados: number
  /** A mensagem como chega ao doador, montada pelo servidor (nome fictício). */
  mensagemExemplo: string
  bloqueada: boolean
}

/**
 * Prévia da convocação numa ÚNICA chamada (mesma regra do envio no servidor): quantos receberiam agora (já sem cooldown, bloqueio
 * e dentro do teto), quantos cumprem o intervalo mas estão sem WhatsApp ou bloqueados, somando os tipos compatíveis.
 */
async function buscarPrevia(tipoSanguineo: string): Promise<Previa> {
  const r = await hemovidaService.getContagem(tipoSanguineo)
  return {
    total: r.total.elegiveis,
    semWhatsApp: r.total.semWhatsapp,
    bloqueados: r.total.bloqueados ?? 0,
    mensagemExemplo: r.mensagemExemplo ?? '',
    bloqueada: Boolean(r.sync?.convocacaoBloqueada),
  }
}

/** Busca uma página de doadores por nome (server-side), filtrando pelos tipos compatíveis. */
async function buscarPagina(
  tipos: string[],
  search: string,
  page: number,
): Promise<{ doadores: HemovidaDoador[]; total: number }> {
  const resultado = await hemovidaService.getDonors({
    tipo: tipos,
    situacao: 'INTERVALO CUMPRIDO',
    search: search.trim() || undefined,
    page,
    pageSize: LISTA_PAGE_SIZE,
    // Só a página: o servidor pré-filtra no banco e não calcula os contadores da tela de doadores.
    contagens: false,
  })
  return { doadores: resultado.data, total: resultado.total }
}

/**
 * Convocação de doadores por WhatsApp para um tipo em estoque crítico/emergência (modo → lista → confirmação) ou, com `doadorUnico`,
 * o convite individual da tela de Doadores (só a confirmação). Os dois usam o mesmo endpoint, que abre a conversa de resposta.
 */
export const ConvocarDoadoresDialog: React.FC<Props> = (props) => {
  const { open, onClose, onConvocado } = props
  const doadorUnico = props.doadorUnico ?? null
  const registroUnico = doadorUnico?.registro ?? null
  const tipoSanguineo = props.doadorUnico ? normalizarTipo(props.doadorUnico.tipoSanguineo) : props.tipoSanguineo
  const quantidadeEstoque = props.doadorUnico ? 0 : props.quantidadeEstoque
  const sit = parseSituacao(props.doadorUnico ? '' : props.situacao)
  const cfg = SITUACAO_CONFIG[sit]
  const avisoAntecipado = doadorUnico ? avisoConviteAntecipado(doadorUnico) : null
  const tipoFmt = fmtTipo(tipoSanguineo)
  const tipos = useMemo(() => tiposCompativeis(tipoSanguineo), [tipoSanguineo])

  // ── passo 1: contagem ──
  const [totalElegiveis, setTotalElegiveis] = useState(0)
  const [semWhatsApp, setSemWhatsApp] = useState(0)
  const [bloqueados, setBloqueados] = useState(0)
  const [mensagemExemplo, setMensagemExemplo] = useState('')
  const [baseBloqueada, setBaseBloqueada] = useState(false)
  const [loadingContagem, setLoadingContagem] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  // ── passo 2: lista server-side ──
  const [resultados, setResultados] = useState<HemovidaDoador[]>([])
  const [totalResultados, setTotalResultados] = useState(0)
  const [pagina, setPagina] = useState(0)
  const [busca, setBusca] = useState('')
  const [loadingLista, setLoadingLista] = useState(false)
  const [listaError, setListaError] = useState<string | null>(null)

  // ── agenda do link da resposta SIM (obrigatória no envio) ──
  const [agendas, setAgendas] = useState<AgendaConvocavel[]>([])
  const [loadingAgendas, setLoadingAgendas] = useState(false)
  const [agendasError, setAgendasError] = useState<string | null>(null)
  const [agendaId, setAgendaId] = useState<number | null>(null)
  const [agendaErro, setAgendaErro] = useState<string | null>(null)

  // ── fluxo ──
  const [passo, setPasso] = useState<Passo>('modo')
  const [modo, setModo] = useState<ConvocacaoModo | null>(null)
  const [selecionados, setSelecionados] = useState<Set<string>>(() => new Set())
  const [enviando, setEnviando] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [whatsappOff, setWhatsappOff] = useState(false)

  const reqId = useRef(0)
  const listReqId = useRef(0)
  const agendasReqId = useRef(0)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const passoAnterior = useRef<Passo>('modo')
  const buscaId = useId()
  const radioName = useId()
  const agendaSelectId = useId()

  // ── carregar contagem (passo 1) ──
  const carregarContagem = useCallback(async () => {
    const id = ++reqId.current
    setLoadingContagem(true)
    setLoadError(null)
    try {
      const p = await buscarPrevia(tipoSanguineo)
      if (id !== reqId.current) return
      setTotalElegiveis(p.total)
      setSemWhatsApp(p.semWhatsApp)
      setBloqueados(p.bloqueados)
      setMensagemExemplo(p.mensagemExemplo)
      setBaseBloqueada(p.bloqueada)
    } catch (e) {
      if (id === reqId.current) setLoadError(errorMessage(e, 'Não foi possível carregar os doadores.'))
    } finally {
      if (id === reqId.current) setLoadingContagem(false)
    }
  }, [tipoSanguineo])

  // ── carregar agendas convocáveis (select da confirmação) ──
  const carregarAgendas = useCallback(async () => {
    const id = ++agendasReqId.current
    setLoadingAgendas(true)
    setAgendasError(null)
    try {
      const lista = await hemovidaConvocacaoService.listarAgendasConvocaveis()
      if (id !== agendasReqId.current) return
      setAgendas(lista)
      // a agenda escolhida pode ter deixado de ser convocável entre uma carga e outra
      setAgendaId((atual) => (atual !== null && lista.some((a) => a.id === atual) ? atual : null))
    } catch (e) {
      if (id === agendasReqId.current) setAgendasError(errorMessage(e, 'Não foi possível carregar as agendas.'))
    } finally {
      if (id === agendasReqId.current) setLoadingAgendas(false)
    }
  }, [])

  // ── carregar lista (passo 2, chamado no debounce ou paginação) ──
  const carregarLista = useCallback(async (search: string, page: number) => {
    const id = ++listReqId.current
    setLoadingLista(true)
    setListaError(null)
    try {
      const { doadores, total } = await buscarPagina(tiposCompativeis(tipoSanguineo), search, page)
      if (id !== listReqId.current) return
      setResultados(doadores)
      setTotalResultados(total)
    } catch (e) {
      if (id === listReqId.current) setListaError(errorMessage(e, 'Não foi possível carregar a lista.'))
    } finally {
      if (id === listReqId.current) setLoadingLista(false)
    }
  }, [tipoSanguineo])

  // ── reset ao abrir/fechar ──
  useEffect(() => {
    if (!open) { reqId.current++; listReqId.current++; agendasReqId.current++; return }
    // Convite individual: direto na confirmação, com o próprio doador já selecionado.
    const passoInicial: Passo = registroUnico ? 'confirmar' : 'modo'
    setPasso(passoInicial); setModo(registroUnico ? 'SELECIONADOS' : null)
    setSelecionados(registroUnico ? new Set([registroUnico]) : new Set())
    setBusca(''); setPagina(0); setResultados([]); setTotalResultados(0)
    setSendError(null); setWhatsappOff(false)
    setTotalElegiveis(0); setSemWhatsApp(0); setBloqueados(0); setMensagemExemplo('')
    setBaseBloqueada(false); setLoadError(null); setListaError(null)
    setAgendas([]); setAgendaId(null); setAgendaErro(null); setAgendasError(null)
    passoAnterior.current = passoInicial
    void carregarContagem()
    void carregarAgendas()
  }, [open, registroUnico, carregarContagem, carregarAgendas])

  // ── ao entrar no passo 2, carrega primeira página ──
  useEffect(() => {
    if (passo === 'lista') void carregarLista('', 0)
  }, [passo, carregarLista])

  // ── debounce da busca ──
  useEffect(() => {
    if (passo !== 'lista') return
    if (debounceTimer.current) clearTimeout(debounceTimer.current)
    debounceTimer.current = setTimeout(() => void carregarLista(busca, 0), 350)
    return () => { if (debounceTimer.current) clearTimeout(debounceTimer.current) }
  }, [busca, passo, carregarLista])

  // ── paginação ──
  useEffect(() => {
    if (passo !== 'lista') return
    void carregarLista(busca, pagina)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagina])

  // ── foco ao mudar passo ──
  useEffect(() => {
    if (passoAnterior.current !== passo) headingRef.current?.focus()
    passoAnterior.current = passo
  }, [passo])

  const totalPaginas = Math.max(1, Math.ceil(totalResultados / LISTA_PAGE_SIZE))
  const aptosVisiveis = resultados.filter((d) => temWhatsApp(d))
  const todosVisiveisMarcados = aptosVisiveis.length > 0 && aptosVisiveis.every((d) => selecionados.has(d.registro))
  const algunsVisiveisMarcados = aptosVisiveis.some((d) => selecionados.has(d.registro))

  const toggle = (registro: string, marcado: boolean) => setSelecionados((prev) => {
    const next = new Set(prev)
    if (marcado) next.add(registro)
    else next.delete(registro)
    return next
  })

  const marcarVisiveis = (marcado: boolean) => setSelecionados((prev) => {
    const next = new Set(prev)
    for (const d of aptosVisiveis) {
      if (marcado) next.add(d.registro)
      else next.delete(d.registro)
    }
    return next
  })

  // Convite individual: 1 doador, sem a conta de "elegíveis não selecionados" do modo SELECIONADOS (não se aplica aqui).
  const resumo = doadorUnico
    ? { chamados: selecionados.size, ignorados: [] }
    : resumoConvocacao(modo ?? 'TODOS', { elegiveis: totalElegiveis, semWhatsApp, selecionados: selecionados.size, bloqueados })

  const totalPassos = modo === 'TODOS' ? 2 : 3
  const numeroPasso = passo === 'modo' ? 1 : passo === 'lista' ? 2 : totalPassos
  const tituloPasso = passo === 'modo' ? 'Quem chamar?' : passo === 'lista' ? 'Escolha os doadores' : 'Confirme o envio'

  const continuar = () => {
    if (passo === 'modo') setPasso(modo === 'SELECIONADOS' ? 'lista' : 'confirmar')
    else if (passo === 'lista') setPasso('confirmar')
  }
  const voltar = () => {
    setSendError(null)
    if (passo === 'confirmar') setPasso(modo === 'SELECIONADOS' ? 'lista' : 'modo')
    else setPasso('modo')
  }

  const escolherAgenda = (valor: string) => {
    setAgendaId(valor ? Number(valor) : null)
    setAgendaErro(null)
  }

  const enviar = async () => {
    if (!modo || enviando || agendaId === null) return
    setEnviando(true)
    setSendError(null)
    setAgendaErro(null)
    try {
      const res = await hemovidaConvocacaoService.convocar({
        tipoSanguineo,
        modo,
        ...(modo === 'SELECIONADOS' ? { registros: [...selecionados] } : {}),
        agendaId,
        ...(doadorUnico ? { individual: true as const } : {}),
      })
      onConvocado?.(res)
      onClose()
    } catch (e) {
      const erroAgenda = agendaIndisponivelErro(e)
      if (erroAgenda) {
        // a agenda deixou de ser convocável: aponta no campo e recarrega a lista (ela some do select)
        setAgendaErro(erroAgenda)
        void carregarAgendas()
      } else if (isWhatsAppDesabilitado(e)) setWhatsappOff(true)
      else setSendError(semDestinatarioMensagem(e) ?? errorMessage(e, 'Não foi possível agendar as mensagens. Verifique a conexão e tente de novo.'))
    } finally {
      setEnviando(false)
    }
  }

  const podeContinuar = passo === 'modo' ? modo !== null && !loadingContagem && totalElegiveis > 0
    : passo === 'lista' ? selecionados.size > 0 : false
  const podeEnviar = passo === 'confirmar' && !whatsappOff && !baseBloqueada && !enviando && resumo.chamados > 0
    && agendaId !== null && !agendaErro

  const tiposTexto = tipos.map(fmtTipo).join(', ')

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !enviando) onClose() }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-[760px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-5 custom-scrollbar">
        {doadorUnico ? (
          <DialogHeader className="pr-10">
            <DialogTitle className="font-black text-slate-800 flex flex-wrap items-center gap-2 leading-tight">
              <Megaphone className="size-5 text-red-700 shrink-0" aria-hidden="true" />
              Convidar {doadorUnico.nome}
            </DialogTitle>
            <DialogDescription>
              Tipo sanguíneo {tipoFmt}. A mensagem vai por WhatsApp e o doador pode responder pela própria conversa.
            </DialogDescription>
          </DialogHeader>
        ) : (
          <DialogHeader className="pr-10">
            <DialogTitle className="font-black text-slate-800 flex flex-wrap items-center gap-2 leading-tight">
              <Megaphone className="size-5 text-red-700 shrink-0" aria-hidden="true" />
              Chamar doadores {tipoFmt}
              <Badge className="h-6 px-2.5 text-xs font-bold" style={{ background: cfg.bg, color: cfg.text }}>{cfg.label}</Badge>
            </DialogTitle>
            <DialogDescription>
              Estoque atual: {plural(quantidadeEstoque, 'bolsa', 'bolsas')}. A mensagem vai por WhatsApp para doadores com intervalo cumprido.
            </DialogDescription>
          </DialogHeader>
        )}

        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 ref={headingRef} tabIndex={-1} className="text-base font-black text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded">
              {tituloPasso}
            </h3>
            {!doadorUnico && <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">Passo {numeroPasso} de {totalPassos}</span>}
          </div>

          {avisoAntecipado && (
            <div role="note" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{avisoAntecipado}</p>
            </div>
          )}

          {baseBloqueada && (
            <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p><strong>A base de doadores está desatualizada.</strong> O envio fica bloqueado até a próxima atualização com o Hemovida. Use "Atualizar" na tela de Doadores ou tente mais tarde.</p>
            </div>
          )}

          {whatsappOff && (
            <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p><strong>O envio por WhatsApp está desativado no servidor.</strong> Nenhuma mensagem foi agendada. Peça ao administrador para ativar a integração.</p>
            </div>
          )}

          {loadError ? (
            <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p>{loadError}</p>
              <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void carregarContagem()}>Tentar de novo</Button>
            </div>
          ) : passo === 'modo' ? (
            <PassoModo
              loading={loadingContagem}
              elegiveis={totalElegiveis}
              semWhatsApp={semWhatsApp}
              bloqueados={bloqueados}
              tiposTexto={tiposTexto}
              modo={modo}
              onModo={setModo}
              radioName={radioName}
            />
          ) : passo === 'lista' ? (
            <div className="space-y-3">
              <div>
                <label htmlFor={buscaId} className="sr-only">Buscar doador por nome</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-500" aria-hidden="true" />
                  <Input
                    id={buscaId}
                    type="text"
                    value={busca}
                    onChange={(e) => { setBusca(e.target.value); setPagina(0) }}
                    placeholder="Buscar por nome…"
                    className="pl-9 min-h-[44px] sm:min-h-10"
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-700" aria-live="polite">
                  {loadingLista
                    ? 'Carregando…'
                    : <>{plural(totalResultados, 'doador', 'doadores')} · <strong>{plural(selecionados.size, 'selecionado', 'selecionados')}</strong></>
                  }
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" className="min-h-[44px] sm:min-h-8" disabled={aptosVisiveis.length === 0 || todosVisiveisMarcados || loadingLista} onClick={() => marcarVisiveis(true)}>
                    Selecionar todos visíveis
                  </Button>
                  {selecionados.size > 0 && (
                    <Button type="button" variant="ghost" size="sm" className="min-h-[44px] sm:min-h-8" onClick={() => setSelecionados(new Set())}>
                      Limpar seleção
                    </Button>
                  )}
                </div>
              </div>

              {listaError ? (
                <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <p>{listaError}</p>
                  <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void carregarLista(busca, pagina)}>Tentar de novo</Button>
                </div>
              ) : loadingLista ? (
                <div role="status" aria-label="Carregando doadores" className="space-y-2">
                  {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
                  <span className="sr-only">Carregando…</span>
                </div>
              ) : resultados.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-600">
                  {busca ? 'Nenhum doador encontrado com esse nome.' : 'Nenhum doador elegível no momento.'}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200">
                  <Table aria-label={`Doadores elegíveis para ${tipoFmt}`}>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <Checkbox
                            aria-label="Selecionar todos visíveis"
                            checked={todosVisiveisMarcados ? true : algunsVisiveisMarcados ? 'indeterminate' : false}
                            onCheckedChange={(v) => marcarVisiveis(v === true)}
                          />
                        </TableHead>
                        <TableHead>Nome</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Telefone</TableHead>
                        <TableHead className="hidden sm:table-cell">Última doação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {resultados.map((d) => {
                        const apto = temWhatsApp(d)
                        const marcado = apto && selecionados.has(d.registro)
                        const cbId = `cv-${d.registro}`
                        return (
                          <TableRow key={d.registro} data-state={marcado ? 'selected' : undefined} className={!apto ? 'opacity-50' : undefined}>
                            <TableCell>
                              {apto
                                ? <Checkbox id={cbId} checked={marcado} onCheckedChange={(v) => toggle(d.registro, v === true)} aria-label={`Selecionar ${d.nome}`} />
                                : <Checkbox id={cbId} checked={false} disabled aria-label={`${d.nome} — sem WhatsApp`} />
                              }
                            </TableCell>
                            <TableCell className="font-semibold text-slate-800 max-w-[220px]">
                              {apto
                                ? <label htmlFor={cbId} className="block truncate cursor-pointer" title={d.nome}>{d.nome}</label>
                                : <span className="block truncate" title={`${d.nome} — sem WhatsApp válido`}>{d.nome}</span>
                              }
                            </TableCell>
                            <TableCell className="font-bold text-slate-700">{fmtTipo(d.tipoSanguineo)}</TableCell>
                            <TableCell className="font-mono text-slate-700 whitespace-nowrap">
                              {apto
                                ? <><span aria-hidden="true">{mascararTelefone(d.whatsapp)}</span><span className="sr-only">terminado em {ultimos4(d.whatsapp)}</span></>
                                : <span className="text-xs text-slate-500 not-italic font-sans">Sem WhatsApp</span>
                              }
                            </TableCell>
                            <TableCell className="hidden sm:table-cell text-slate-700 whitespace-nowrap">{formatDateISO(d.ultimaDoacao)}</TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              {totalResultados > LISTA_PAGE_SIZE && (
                <nav aria-label="Paginação dos doadores" className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
                  <span>
                    {pagina * LISTA_PAGE_SIZE + 1}–{Math.min((pagina + 1) * LISTA_PAGE_SIZE, totalResultados)} de {totalResultados.toLocaleString('pt-BR')}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="icon" aria-label="Página anterior" disabled={pagina === 0 || loadingLista} onClick={() => setPagina((p) => p - 1)}>
                      <ChevronLeft aria-hidden="true" />
                    </Button>
                    <span aria-current="page">Página {pagina + 1} de {totalPaginas}</span>
                    <Button type="button" variant="outline" size="icon" aria-label="Próxima página" disabled={pagina >= totalPaginas - 1 || loadingLista} onClick={() => setPagina((p) => p + 1)}>
                      <ChevronRight aria-hidden="true" />
                    </Button>
                  </div>
                </nav>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <section aria-label="Resumo" className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                {doadorUnico ? (
                  <p className="text-2xl font-black text-slate-800 tabular-nums">{plural(resumo.chamados, 'doador será convidado', 'doadores serão convidados')}</p>
                ) : (
                  <>
                    <p className="text-2xl font-black text-slate-800 tabular-nums">{plural(resumo.chamados, 'doador será chamado', 'doadores serão chamados')}</p>
                    <p className="mt-1 text-sm text-slate-600">
                      Tipos incluídos: {tiposTexto}.{modo === 'TODOS' && ' Estimativa: a lista final é recalculada no momento do envio.'}
                    </p>
                  </>
                )}
                {resumo.ignorados.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-slate-700">
                    {resumo.ignorados.map((i) => (
                      <li key={i.motivo}><strong className="tabular-nums">{plural(i.quantidade, 'ignorado', 'ignorados')}</strong>: {i.motivo}</li>
                    ))}
                  </ul>
                )}
              </section>
              <AgendaDoLink
                selectId={agendaSelectId}
                agendas={agendas}
                loading={loadingAgendas}
                error={agendasError}
                agendaId={agendaId}
                agendaErro={agendaErro}
                disabled={enviando}
                onChange={escolherAgenda}
                onRetry={() => void carregarAgendas()}
              />
              {mensagemExemplo && (
                <section aria-label="Prévia da mensagem">
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">Prévia da mensagem</p>
                  <div className="rounded-2xl rounded-tl-sm border border-green-200 bg-green-50 p-3 text-sm text-slate-800 whitespace-pre-line">
                    {mensagemExemplo}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {doadorUnico ? 'O nome é trocado pelo primeiro nome do doador.' : 'O nome é trocado pelo primeiro nome de cada doador.'}
                  </p>
                </section>
              )}
              {sendError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sendError}</p>}
            </div>
          )}
        </div>

        <DialogFooter className="-mb-4 sm:-mb-6 pb-4 sm:pb-6">
          {passo === 'modo' || doadorUnico ? (
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" disabled={enviando} onClick={onClose}>Cancelar</Button>
          ) : (
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" disabled={enviando} onClick={voltar}>Voltar</Button>
          )}
          {passo === 'confirmar' ? (
            <Button type="button" className="min-h-[44px] sm:min-h-10 bg-red-700 text-white hover:bg-red-800" disabled={!podeEnviar} onClick={() => void enviar()}>
              {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
              {enviando ? 'Agendando…' : doadorUnico ? 'Enviar convite' : `Enviar ${plural(resumo.chamados, 'mensagem', 'mensagens')}`}
            </Button>
          ) : (
            <Button type="button" className="min-h-[44px] sm:min-h-10" disabled={!podeContinuar} onClick={continuar}>Continuar</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface AgendaDoLinkProps {
  selectId: string
  agendas: AgendaConvocavel[]
  loading: boolean
  error: string | null
  agendaId: number | null
  agendaErro: string | null
  disabled: boolean
  onChange: (valor: string) => void
  onRetry: () => void
}

/** "Doação Centro · Unidade Centro · Campanha Verão" (só o que existir). */
const rotuloAgenda = (a: AgendaConvocavel) =>
  [a.name, a.unidade, a.campanha ? `Campanha ${a.campanha.nome}` : null].filter(Boolean).join(' · ')

/** Agenda cujo link vai na resposta SIM do doador (obrigatória para enviar). */
function AgendaDoLink({ selectId, agendas, loading, error, agendaId, agendaErro, disabled, onChange, onRetry }: AgendaDoLinkProps) {
  const hintId = `${selectId}-hint`
  const errId = `${selectId}-err`
  return (
    <section aria-label="Agenda do link" className="space-y-1.5">
      <label htmlFor={selectId} className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
        <CalendarDays className="size-3.5" aria-hidden="true" /> Agenda do link de agendamento
      </label>
      {error ? (
        <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p>{error}</p>
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={onRetry}>Tentar de novo</Button>
        </div>
      ) : loading && agendas.length === 0 ? (
        <Skeleton role="status" aria-label="Carregando agendas" className="h-10 w-full" />
      ) : agendas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-3 text-sm text-slate-600">
          <p className="font-bold text-slate-800">Nenhuma agenda ativa para receber convocações</p>
          <p className="mt-1">Ative uma agenda (ou abra as inscrições da campanha) na Captação para poder enviar.</p>
        </div>
      ) : (
        <>
          <select
            id={selectId}
            className={`${selectCls} min-h-[44px] sm:min-h-10`}
            value={agendaId ?? ''}
            disabled={disabled}
            aria-invalid={agendaErro ? true : undefined}
            aria-describedby={agendaErro ? `${hintId} ${errId}` : hintId}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">Escolha a agenda…</option>
            {agendas.map((a) => <option key={a.id} value={a.id}>{rotuloAgenda(a)}</option>)}
          </select>
          <p id={hintId} className="text-xs text-slate-600">Quem responder SIM recebe o link para agendar nesta agenda.</p>
          {agendaErro && <p id={errId} role="alert" className="text-sm font-bold text-red-700">{agendaErro}</p>}
        </>
      )}
    </section>
  )
}

interface PassoModoProps {
  loading: boolean
  elegiveis: number
  semWhatsApp: number
  bloqueados: number
  tiposTexto: string
  modo: ConvocacaoModo | null
  onModo: (m: ConvocacaoModo) => void
  radioName: string
}

function PassoModo({ loading, elegiveis, semWhatsApp, bloqueados, tiposTexto, modo, onModo, radioName }: PassoModoProps) {
  if (loading) {
    return (
      <div role="status" aria-label="Carregando doadores elegíveis" className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <span className="sr-only">Carregando doadores elegíveis…</span>
      </div>
    )
  }
  if (elegiveis === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-600">
        <Users className="mx-auto mb-2 size-8 text-slate-400" aria-hidden="true" />
        <p className="font-bold text-slate-800">Nenhum doador elegível agora</p>
        <p className="mt-1">
          Procuramos doadores dos tipos {tiposTexto} com intervalo de doação cumprido e WhatsApp válido.
        </p>
        {semWhatsApp > 0 && (
          <p className="mt-1">
            {plural(semWhatsApp, 'doador cumpre', 'doadores cumprem')} o intervalo, mas sem WhatsApp válido. Corrija os telefones na tela de Doadores.
          </p>
        )}
        {bloqueados > 0 && (
          <p className="mt-1">{plural(bloqueados, 'doador pediu', 'doadores pediram')} para não receber mensagens.</p>
        )}
      </div>
    )
  }

  const opcoes: { value: ConvocacaoModo; titulo: string; desc: string; Icon: typeof Users }[] = [
    { value: 'TODOS', titulo: 'Chamar todos elegíveis', desc: `Cerca de ${plural(elegiveis, 'doador', 'doadores')} com WhatsApp válido.`, Icon: Users },
    { value: 'SELECIONADOS', titulo: 'Escolher pessoas específicas', desc: 'Selecione na lista quem vai receber a mensagem.', Icon: UserCheck },
  ]

  return (
    <div className="space-y-3">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Modo de convocação</legend>
        {opcoes.map(({ value, titulo, desc, Icon }) => {
          const ativo = modo === value
          return (
            <label
              key={value}
              className={`flex cursor-pointer gap-3 rounded-xl border p-4 min-h-[44px] focus-within:ring-2 focus-within:ring-blue-500 ${ativo ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}
            >
              <input type="radio" name={radioName} value={value} checked={ativo} onChange={() => onModo(value)} className="mt-1 h-4 w-4 shrink-0" />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-black text-slate-800">
                  <Icon className="size-4 shrink-0" aria-hidden="true" /> {titulo}
                </span>
                <span className="mt-1 block text-sm text-slate-600">{desc}</span>
              </span>
            </label>
          )
        })}
      </fieldset>
      <p className="text-xs text-slate-600">
        Tipos compatíveis incluídos: {tiposTexto}.
        {semWhatsApp > 0 && ` ${plural(semWhatsApp, 'doador', 'doadores')} sem WhatsApp válido ficam de fora.`}
        {bloqueados > 0 && ` Ficam de fora ${plural(bloqueados, 'doador que pediu', 'doadores que pediram')} para não receber mensagens.`}
      </p>
    </div>
  )
}
