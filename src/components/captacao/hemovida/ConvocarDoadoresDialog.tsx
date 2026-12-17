import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, Megaphone, Search, Send, UserCheck, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDateISO } from '@/lib/format'
import { hemovidaService } from '@/services/hemovidaService'
import { hemovidaConvocacaoService } from '@/services/hemovidaConvocacaoService'
import type { ConvocacaoModo } from '@/services/hemovidaConvocacaoService'
import type { HemovidaDoador } from '@/shared/hemovida'
import { errorMessage } from '../captacaoLogic'
import { SITUACAO_CONFIG, fmtTipo, parseSituacao } from '../estoqueSituacao'
import {
  filtrarPorNome, isWhatsAppDesabilitado, listaParaSelecao, mascararTelefone, plural, previaMensagem,
  resumoConvocacao, separarElegiveis, temWhatsApp, tiposCompativeis, ultimos4,
} from './convocacaoLogic'

/** Tamanho da página interna da lista de doadores. */
const LISTA_PAGE_SIZE = 50
/** Limite de páginas (de 200) buscadas por tipo, para não puxar a base inteira no navegador. */
const MAX_PAGINAS_POR_TIPO = 10
const API_PAGE_SIZE = 200

type Passo = 'modo' | 'lista' | 'confirmar'

interface Props {
  open: boolean
  onClose: () => void
  tipoSanguineo: string
  situacao: string
  quantidadeEstoque: number
  /** Disparo aceito pelo back (a página mostra o aviso e recarrega o histórico). */
  onConvocado?: (r: { id: number; totalDestinatarios: number }) => void
}

async function carregarCumpridos(tipos: string[]): Promise<{ doadores: HemovidaDoador[]; truncado: boolean }> {
  let truncado = false
  const porTipo = await Promise.all(tipos.map(async (tipo) => {
    const acc: HemovidaDoador[] = []
    for (let page = 0; page < MAX_PAGINAS_POR_TIPO; page++) {
      const res = await hemovidaService.getDonors({ tipo, situacao: 'INTERVALO CUMPRIDO', page, pageSize: API_PAGE_SIZE })
      acc.push(...res.data)
      if (page + 1 >= res.totalPages) return acc
    }
    truncado = true
    return acc
  }))
  return { doadores: porTipo.flat(), truncado }
}

/** Convocação de doadores por WhatsApp para um tipo em estoque crítico/emergência (modo → lista → confirmação). */
export const ConvocarDoadoresDialog: React.FC<Props> = ({ open, onClose, tipoSanguineo, situacao, quantidadeEstoque, onConvocado }) => {
  const sit = parseSituacao(situacao)
  const cfg = SITUACAO_CONFIG[sit]
  const tipoFmt = fmtTipo(tipoSanguineo)
  const tipos = useMemo(() => tiposCompativeis(tipoSanguineo), [tipoSanguineo])

  const [passo, setPasso] = useState<Passo>('modo')
  const [modo, setModo] = useState<ConvocacaoModo | null>(null)
  const [elegiveis, setElegiveis] = useState<HemovidaDoador[]>([])
  const [semWhatsApp, setSemWhatsApp] = useState(0)
  const [semWhatsAppLista, setSemWhatsAppLista] = useState<HemovidaDoador[]>([])
  const [truncado, setTruncado] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selecionados, setSelecionados] = useState<Set<string>>(() => new Set())
  const [busca, setBusca] = useState('')
  const [pagina, setPagina] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [whatsappOff, setWhatsappOff] = useState(false)

  const reqId = useRef(0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const passoAnterior = useRef<Passo>('modo')
  const buscaId = useId()
  const radioName = useId()

  const carregar = useCallback(async () => {
    const id = ++reqId.current
    setLoading(true)
    setLoadError(null)
    try {
      const { doadores, truncado: t } = await carregarCumpridos(tiposCompativeis(tipoSanguineo))
      if (id !== reqId.current) return
      const r = separarElegiveis(doadores)
      // TODO(test): remover filtro de WhatsApp — mostra todos com INTERVALO CUMPRIDO
      const todos = doadores.filter((d) => d.situacao === 'INTERVALO CUMPRIDO')
      setElegiveis(todos)
      setSemWhatsApp(r.semWhatsApp)
      setSemWhatsAppLista([])
      setTruncado(t)
    } catch (e) {
      if (id === reqId.current) setLoadError(errorMessage(e, 'Não foi possível carregar os doadores.'))
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [tipoSanguineo])

  useEffect(() => {
    if (!open) { reqId.current++; return }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia o estado e busca ao abrir (padrão do projeto)
    setPasso('modo'); setModo(null); setSelecionados(new Set()); setBusca(''); setPagina(0)
    setSendError(null); setWhatsappOff(false); setElegiveis([]); setSemWhatsApp(0); setSemWhatsAppLista([]); setTruncado(false)
    passoAnterior.current = 'modo'
    void carregar()
  }, [open, carregar])

  // Foco no título do passo ao avançar/voltar (o Radix cuida do foco inicial e do retorno ao fechar).
  useEffect(() => {
    if (passoAnterior.current !== passo) headingRef.current?.focus()
    passoAnterior.current = passo
  }, [passo])

  const todosNaLista = useMemo(() => [...elegiveis, ...semWhatsAppLista], [elegiveis, semWhatsAppLista])
  const filtrados = useMemo(() => filtrarPorNome(todosNaLista, busca), [todosNaLista, busca])
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / LISTA_PAGE_SIZE))
  const paginaAtual = Math.min(pagina, totalPaginas - 1)
  const visiveis = filtrados.slice(paginaAtual * LISTA_PAGE_SIZE, (paginaAtual + 1) * LISTA_PAGE_SIZE)
  const aptosVisiveis = visiveis.filter((d) => temWhatsApp(d))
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

  const resumo = resumoConvocacao(modo ?? 'TODOS', {
    elegiveis: elegiveis.length, semWhatsApp, selecionados: selecionados.size,
  })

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

  const enviar = async () => {
    if (!modo || enviando) return
    setEnviando(true)
    setSendError(null)
    try {
      const res = await hemovidaConvocacaoService.convocar({
        tipoSanguineo,
        modo,
        ...(modo === 'SELECIONADOS' ? { registros: [...selecionados] } : {}),
      })
      onConvocado?.(res)
      onClose()
    } catch (e) {
      if (isWhatsAppDesabilitado(e)) setWhatsappOff(true)
      else setSendError(errorMessage(e, 'Não foi possível agendar as mensagens. Verifique a conexão e tente de novo.'))
    } finally {
      setEnviando(false)
    }
  }

  const podeContinuar = passo === 'modo' ? modo !== null && !loading && elegiveis.length > 0
    : passo === 'lista' ? selecionados.size > 0 : false
  const podeEnviar = passo === 'confirmar' && !whatsappOff && !enviando && resumo.chamados > 0

  const tiposTexto = tipos.map(fmtTipo).join(', ')

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !enviando) onClose() }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-[760px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-5 custom-scrollbar">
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

        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 ref={headingRef} tabIndex={-1} className="text-base font-black text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded">
              {tituloPasso}
            </h3>
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">Passo {numeroPasso} de {totalPassos}</span>
          </div>

          {whatsappOff && (
            <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p><strong>O envio por WhatsApp está desativado no servidor.</strong> Nenhuma mensagem foi agendada. Peça ao administrador para ativar a integração.</p>
            </div>
          )}

          {loadError ? (
            <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p>{loadError}</p>
              <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void carregar()}>Tentar de novo</Button>
            </div>
          ) : passo === 'modo' ? (
            <PassoModo
              loading={loading}
              elegiveis={elegiveis.length}
              semWhatsApp={semWhatsApp}
              truncado={truncado}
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
                    type="search"
                    value={busca}
                    onChange={(e) => { setBusca(e.target.value); setPagina(0) }}
                    placeholder="Buscar por nome"
                    className="pl-9 min-h-[44px] sm:min-h-10"
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-700" aria-live="polite">
                  {plural(filtrados.length, 'doador', 'doadores')} · <strong>{plural(selecionados.size, 'selecionado', 'selecionados')}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" className="min-h-[44px] sm:min-h-8" disabled={visiveis.length === 0 || todosVisiveisMarcados} onClick={() => marcarVisiveis(true)}>
                    Selecionar todos visíveis
                  </Button>
                  {selecionados.size > 0 && (
                    <Button type="button" variant="ghost" size="sm" className="min-h-[44px] sm:min-h-8" onClick={() => setSelecionados(new Set())}>
                      Limpar seleção
                    </Button>
                  )}
                </div>
              </div>

              {visiveis.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-600">
                  Nenhum doador elegível com esse nome.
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
                      {visiveis.map((d) => {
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

              {filtrados.length > LISTA_PAGE_SIZE && (
                <nav aria-label="Paginação dos doadores" className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
                  <span>
                    {paginaAtual * LISTA_PAGE_SIZE + 1}–{Math.min((paginaAtual + 1) * LISTA_PAGE_SIZE, filtrados.length)} de {filtrados.length.toLocaleString('pt-BR')}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="icon" aria-label="Página anterior" disabled={paginaAtual === 0} onClick={() => setPagina(paginaAtual - 1)}>
                      <ChevronLeft aria-hidden="true" />
                    </Button>
                    <span aria-current="page">Página {paginaAtual + 1} de {totalPaginas}</span>
                    <Button type="button" variant="outline" size="icon" aria-label="Próxima página" disabled={paginaAtual >= totalPaginas - 1} onClick={() => setPagina(paginaAtual + 1)}>
                      <ChevronRight aria-hidden="true" />
                    </Button>
                  </div>
                </nav>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <section aria-label="Resumo" className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-2xl font-black text-slate-800 tabular-nums">{plural(resumo.chamados, 'doador será chamado', 'doadores serão chamados')}</p>
                <p className="mt-1 text-sm text-slate-600">
                  Tipos incluídos: {tiposTexto}.{modo === 'TODOS' && ' Estimativa: a lista final é recalculada no momento do envio.'}
                </p>
                {resumo.ignorados.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-slate-700">
                    {resumo.ignorados.map((i) => (
                      <li key={i.motivo}><strong className="tabular-nums">{plural(i.quantidade, 'ignorado', 'ignorados')}</strong>: {i.motivo}</li>
                    ))}
                  </ul>
                )}
              </section>
              <section aria-label="Prévia da mensagem">
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">Prévia da mensagem</p>
                <div className="rounded-2xl rounded-tl-sm border border-green-200 bg-green-50 p-3 text-sm text-slate-800 whitespace-pre-line">
                  {previaMensagem(tipoFmt, cfg.label)}
                </div>
                <p className="mt-1 text-xs text-slate-600">O nome é trocado pelo primeiro nome de cada doador.</p>
              </section>
              {sendError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sendError}</p>}
            </div>
          )}
        </div>

        <DialogFooter className="-mb-4 sm:-mb-6 pb-4 sm:pb-6">
          {passo === 'modo' ? (
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" onClick={onClose}>Cancelar</Button>
          ) : (
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" disabled={enviando} onClick={voltar}>Voltar</Button>
          )}
          {passo === 'confirmar' ? (
            <Button type="button" className="min-h-[44px] sm:min-h-10 bg-red-700 text-white hover:bg-red-800" disabled={!podeEnviar} onClick={() => void enviar()}>
              {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
              {enviando ? 'Agendando…' : `Enviar ${plural(resumo.chamados, 'mensagem', 'mensagens')}`}
            </Button>
          ) : (
            <Button type="button" className="min-h-[44px] sm:min-h-10" disabled={!podeContinuar} onClick={continuar}>Continuar</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface PassoModoProps {
  loading: boolean
  elegiveis: number
  semWhatsApp: number
  truncado: boolean
  tiposTexto: string
  modo: ConvocacaoModo | null
  onModo: (m: ConvocacaoModo) => void
  radioName: string
}

function PassoModo({ loading, elegiveis, semWhatsApp, truncado, tiposTexto, modo, onModo, radioName }: PassoModoProps) {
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
        {truncado && ' A lista foi limitada aos primeiros registros de cada tipo.'}
      </p>
    </div>
  )
}
