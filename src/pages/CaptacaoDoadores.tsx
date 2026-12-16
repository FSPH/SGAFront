import { useState, useEffect, useCallback, useRef } from 'react'
import { CaptacaoShell } from '@/components/captacao/CaptacaoShell'
import { hemovidaService } from '@/services/hemovidaService'
import type { HemovidaPageCounts, HemovidaPageParams } from '@/services/hemovidaService'
import type { HemovidaDoador, HemovidaSituacao, TelefoneStatus } from '@/shared/hemovida'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { RefreshCw, Download, Phone, MessageCircle, X, Edit2, ChevronLeft, ChevronRight } from 'lucide-react'

// ─── Cores ───────────────────────────────────────────────────────────────────
const SITUACAO_COLOR: Record<HemovidaSituacao, string> = {
  'INTERVALO CUMPRIDO': 'bg-green-100 text-green-800',
  'PROXIMO DO RETORNO': 'bg-yellow-100 text-yellow-800',
  'AGUARDANDO INTERVALO': 'bg-slate-100 text-slate-700',
}

const TEL_COLOR: Record<TelefoneStatus, string> = {
  ok: 'text-green-700',
  corrigido: 'text-blue-700',
  fixo: 'text-slate-500',
  invalido: 'text-red-600',
  manual: 'text-blue-700',
}

const PAGE_SIZE = 50
const DEFAULT_TEMPLATE = 'Olá {primeiro_nome}! Você está elegível para doação de sangue ({tipo}). Gostaríamos de convidá-lo(a) a agendar sua doação. Obrigado!'

function buildWhatsAppUrl(doador: HemovidaDoador, template: string): string {
  const primNome = doador.nome.split(' ')[0] ?? doador.nome
  const msg = template
    .replace(/{primeiro_nome}/g, primNome)
    .replace(/{nome}/g, doador.nome)
    .replace(/{tipo}/g, doador.tipoSanguineo)
    .replace(/{doacoes}/g, String(doador.doacoes))
  return `https://wa.me/${doador.whatsapp}?text=${encodeURIComponent(msg)}`
}

// Debounce simples para a busca por texto
function useDebounce<T>(value: T, ms = 300): T {
  const [dv, setDv] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDv(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return dv
}

export default function CaptacaoDoadores() {
  // ─── Estado dos dados ───
  const [data, setData] = useState<HemovidaDoador[]>([])
  const [counts, setCounts] = useState<HemovidaPageCounts>({ CUMPRIDO: 0, PROXIMO: 0, AGUARDANDO: 0, total: 0, prontos: 0, ajuste: 0, invalidos: 0 })
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // ─── Filtros ───
  const [filterSituacao, setFilterSituacao] = useState<HemovidaSituacao | ''>('')
  const [filterTelStatus, setFilterTelStatus] = useState<TelefoneStatus | ''>('')
  const [filterTipo, setFilterTipo] = useState('')
  const [search, setSearch] = useState('')
  const [hideContacted, setHideContacted] = useState(false)
  const [page, setPage] = useState(0)
  const debouncedSearch = useDebounce(search)

  // ─── Tipos únicos (vem da primeira carga completa sem filtros para popular o select) ───
  const [tipos, setTipos] = useState<string[]>([])

  // ─── Modal ajuste de telefone ───
  const [phoneModal, setPhoneModal] = useState<{ doador: HemovidaDoador; numero: string } | null>(null)
  const [savingPhone, setSavingPhone] = useState(false)

  // ─── Template WhatsApp ───
  const [template, setTemplate] = useState<string>(() => {
    try { return JSON.parse(localStorage.getItem('painelDoadores') ?? 'null')?.template ?? DEFAULT_TEMPLATE } catch { return DEFAULT_TEMPLATE }
  })
  const [templateModal, setTemplateModal] = useState(false)
  const [templateDraft, setTemplateDraft] = useState(template)

  // ─── Busca ───
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async (params: HemovidaPageParams & { force?: boolean } = {}) => {
    abortRef.current?.abort()
    abortRef.current = new AbortController()

    if (params.force) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const result = await hemovidaService.getDonors({
        page: params.page ?? page,
        pageSize: PAGE_SIZE,
        situacao: params.situacao !== undefined ? params.situacao : filterSituacao,
        telStatus: params.telStatus !== undefined ? params.telStatus : filterTelStatus,
        tipo: params.tipo !== undefined ? params.tipo : filterTipo,
        search: params.search !== undefined ? params.search : debouncedSearch,
        hideContacted: params.hideContacted !== undefined ? params.hideContacted : hideContacted,
        atualizar: params.force,
      })
      setData(result.data)
      setCounts(result.counts)
      setTotal(result.total)
      setTotalPages(result.totalPages)
      // Popula lista de tipos na primeira carga
      if (tipos.length === 0 && !filterSituacao && !filterTelStatus && !filterTipo && !debouncedSearch) {
        // busca tipos em carga separada sem filtro
      }
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return
      setError(e instanceof Error ? e.message : 'Erro ao carregar doadores')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [page, filterSituacao, filterTelStatus, filterTipo, debouncedSearch, hideContacted, tipos.length])

  // Carrega tipos disponíveis uma vez (sem filtros, page 0, pageSize 1 — só counts)
  useEffect(() => {
    hemovidaService.getDonors({ page: 0, pageSize: 1 }).then((r) => {
      // O backend não retorna a lista de tipos — precisamos de uma carga inicial
      // Usamos a primeira carga completa para derivar os tipos únicos
      setTipos([]) // será populado após a primeira carga de dados
    }).catch(() => {/* ignora */})
  }, [])

  // Recarrega quando filtros ou página mudam
  useEffect(() => {
    load({ page, situacao: filterSituacao, telStatus: filterTelStatus, tipo: filterTipo, search: debouncedSearch, hideContacted })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterSituacao, filterTelStatus, filterTipo, debouncedSearch, hideContacted])

  // Coleta tipos únicos da primeira carga completa
  useEffect(() => {
    if (tipos.length === 0 && data.length > 0 && !filterSituacao && !filterTelStatus && !filterTipo && !debouncedSearch) {
      // tipos vêm de todas as páginas, não só desta — carrega lista completa só para tipos
      hemovidaService.getDonors({ page: 0, pageSize: 9999 }).then((r) => {
        const uniq = [...new Set(r.data.map((d) => d.tipoSanguineo).filter(Boolean))].sort()
        setTipos(uniq)
      }).catch(() => {/* ignora */})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  function changeFilter<K extends keyof typeof filterState>(key: K, value: (typeof filterState)[K]) {
    setPage(0)
    if (key === 'situacao') setFilterSituacao(value as HemovidaSituacao | '')
    else if (key === 'telStatus') setFilterTelStatus(value as TelefoneStatus | '')
    else if (key === 'tipo') setFilterTipo(value as string)
    else if (key === 'hideContacted') setHideContacted(value as boolean)
  }
  const filterState = { situacao: filterSituacao, telStatus: filterTelStatus, tipo: filterTipo, hideContacted }

  // ─── Ações ───
  async function handleMarkContacted(d: HemovidaDoador) {
    await hemovidaService.markContacted(d.registro)
    setData((prev) => prev.map((x) => x.registro === d.registro ? { ...x, contatado: true, contatadoEm: new Date().toISOString() } : x))
  }

  async function handleUnmarkContacted(d: HemovidaDoador) {
    await hemovidaService.unmarkContacted(d.registro)
    setData((prev) => prev.map((x) => x.registro === d.registro ? { ...x, contatado: false, contatadoEm: null } : x))
  }

  async function handleSavePhone() {
    if (!phoneModal) return
    setSavingPhone(true)
    try {
      await hemovidaService.updatePhone(phoneModal.doador.registro, phoneModal.numero)
      setData((prev) => prev.map((x) =>
        x.registro === phoneModal.doador.registro
          ? { ...x, telefoneNumero: phoneModal.numero, telefoneFormatado: phoneModal.numero, telefoneStatus: 'manual', whatsapp: '55' + phoneModal.numero.replace(/\D/g, '') }
          : x
      ))
      setPhoneModal(null)
    } finally {
      setSavingPhone(false)
    }
  }

  async function handleDeletePhone(d: HemovidaDoador) {
    await hemovidaService.deletePhone(d.registro)
    setData((prev) => prev.map((x) =>
      x.registro === d.registro
        ? { ...x, telefoneStatus: 'invalido', telefoneNumero: '', whatsapp: '' }
        : x
    ))
  }

  function saveTemplate() {
    setTemplate(templateDraft)
    localStorage.setItem('painelDoadores', JSON.stringify({ template: templateDraft }))
    setTemplateModal(false)
  }

  // ─── Ações do cabeçalho ───
  const headerActions = (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => load({ force: true })} disabled={refreshing}>
        <RefreshCw className={`h-4 w-4 mr-1 ${refreshing ? 'animate-spin' : ''}`} />
        Atualizar
      </Button>
      <Button variant="outline" size="sm" onClick={() => setTemplateModal(true)}>
        <Edit2 className="h-4 w-4 mr-1" />
        Template
      </Button>
      <a href="/api/admin/captacao/hemovida/doadores/exportar.csv" download>
        <Button variant="outline" size="sm">
          <Download className="h-4 w-4 mr-1" />
          Exportar CSV
        </Button>
      </a>
    </div>
  )

  return (
    <CaptacaoShell
      title="Convocação de doadores"
      subtitle="Doadores do hemovida elegíveis para doação com contato via WhatsApp."
      actions={headerActions}
    >
      {/* Cards de situação */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {([
          { label: 'Intervalo Cumprido', value: counts.CUMPRIDO, sit: 'INTERVALO CUMPRIDO' as HemovidaSituacao, color: 'border-green-400' },
          { label: 'Próximo do Retorno', value: counts.PROXIMO, sit: 'PROXIMO DO RETORNO' as HemovidaSituacao, color: 'border-yellow-400' },
          { label: 'Aguardando', value: counts.AGUARDANDO, sit: 'AGUARDANDO INTERVALO' as HemovidaSituacao, color: 'border-slate-300' },
          { label: 'Total', value: counts.total, sit: '' as const, color: 'border-blue-400' },
        ] as const).map(({ label, value, sit, color }) => (
          <button
            key={label}
            onClick={() => { changeFilter('situacao', filterSituacao === sit ? '' : sit) }}
            className={`text-left p-4 rounded-lg border-2 hover:bg-muted/50 transition-colors ${filterSituacao === sit ? color + ' bg-muted/50' : 'border-border'}`}
          >
            {loading ? <Skeleton className="h-7 w-16 mb-1" /> : <div className="text-2xl font-bold">{value}</div>}
            <div className="text-sm text-muted-foreground">{label}</div>
          </button>
        ))}
      </div>

      {/* Cards de telefone */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        {([
          { label: 'Prontos para WhatsApp', value: counts.prontos, color: 'text-green-700' },
          { label: 'Precisam de ajuste', value: counts.ajuste, color: 'text-blue-700' },
          { label: 'Fixos/inválidos', value: counts.invalidos, color: 'text-red-600' },
        ]).map(({ label, value, color }) => (
          <div key={label} className="p-3 rounded-lg border bg-muted/30">
            {loading ? <Skeleton className="h-6 w-12 mb-1" /> : <div className={`text-xl font-bold ${color}`}>{value}</div>}
            <div className="text-xs text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 items-center mb-4">
        <Input
          placeholder="Buscar nome, registro ou telefone..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0) }}
          className="w-64"
        />
        <select
          value={filterTipo}
          onChange={(e) => changeFilter('tipo', e.target.value)}
          className="border rounded px-2 py-1 text-sm bg-background"
        >
          <option value="">Todos os tipos</option>
          {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          value={filterTelStatus}
          onChange={(e) => changeFilter('telStatus', e.target.value as TelefoneStatus | '')}
          className="border rounded px-2 py-1 text-sm bg-background"
        >
          <option value="">Todos os tel.</option>
          <option value="ok">OK</option>
          <option value="corrigido">Corrigido</option>
          <option value="manual">Manual</option>
          <option value="fixo">Fixo</option>
          <option value="invalido">Inválido</option>
        </select>
        <label className="flex items-center gap-1 text-sm cursor-pointer">
          <input type="checkbox" checked={hideContacted} onChange={(e) => changeFilter('hideContacted', e.target.checked)} />
          Ocultar contatados
        </label>
        <span className="text-sm text-muted-foreground ml-auto">
          {loading ? '…' : `${total} doadores`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 mb-4">
          <p className="text-red-700 text-sm mb-2">{error}</p>
          <Button variant="outline" size="sm" onClick={() => load()}>Tentar novamente</Button>
        </div>
      )}

      {/* Tabela */}
      <div className="rounded-lg border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 sticky top-0 z-10">
            <tr>
              <th className="text-left p-3 font-medium">Nome</th>
              <th className="text-center p-3 font-medium">Tipo</th>
              <th className="text-center p-3 font-medium">Doacões</th>
              <th className="text-left p-3 font-medium hidden md:table-cell">Última doação</th>
              <th className="text-left p-3 font-medium hidden md:table-cell">Pode doar em</th>
              <th className="text-center p-3 font-medium">Dias</th>
              <th className="text-left p-3 font-medium">Situação</th>
              <th className="text-left p-3 font-medium">Telefone</th>
              <th className="text-center p-3 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-3"><Skeleton className="h-4 w-40" /></td>
                    <td className="p-3"><Skeleton className="h-4 w-8 mx-auto" /></td>
                    <td className="p-3"><Skeleton className="h-4 w-10 mx-auto" /></td>
                    <td className="p-3 hidden md:table-cell"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3 hidden md:table-cell"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3"><Skeleton className="h-4 w-10 mx-auto" /></td>
                    <td className="p-3"><Skeleton className="h-5 w-20" /></td>
                    <td className="p-3"><Skeleton className="h-4 w-28" /></td>
                    <td className="p-3"><Skeleton className="h-7 w-16 mx-auto" /></td>
                  </tr>
                ))
              : data.map((d) => (
                  <tr key={d.registro} className={`border-t hover:bg-muted/30 ${d.contatado ? 'opacity-60' : ''}`}>
                    <td className="p-3">
                      <div className="font-medium">{d.nome}</div>
                      <div className="text-xs text-muted-foreground">#{d.registro}</div>
                      {d.contatado && d.contatadoEm && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          Contatado em {new Date(d.contatadoEm).toLocaleDateString('pt-BR')}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span className="font-mono text-xs font-semibold">{d.tipoSanguineo}</span>
                    </td>
                    <td className="p-3 text-center">
                      <div>{d.doacoes}</div>
                      <div className="text-xs text-muted-foreground">{d.doacoes365 ?? 0} últ. 12m</div>
                    </td>
                    <td className="p-3 hidden md:table-cell">
                      {d.ultimaDoacao
                        ? new Date(d.ultimaDoacao + 'T00:00:00').toLocaleDateString('pt-BR')
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="p-3 hidden md:table-cell">
                      {d.proximaDoacao
                        ? <span className={d.diasParaRetorno !== null && d.diasParaRetorno <= 0 ? 'text-green-700 font-semibold' : ''}>
                            {new Date(d.proximaDoacao + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </span>
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="p-3 text-center">
                      <span className={d.diasParaRetorno !== null && d.diasParaRetorno <= 0 ? 'text-green-700 font-semibold' : ''}>
                        {d.diasParaRetorno !== null ? d.diasParaRetorno : '—'}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${SITUACAO_COLOR[d.situacao]}`}>
                        {d.situacao === 'INTERVALO CUMPRIDO' ? 'Cumprido' : d.situacao === 'PROXIMO DO RETORNO' ? 'Próximo' : 'Aguardando'}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`${TEL_COLOR[d.telefoneStatus]} flex items-center gap-1`}>
                        <Phone className="h-3 w-3" />
                        {d.telefoneFormatado || <span className="text-muted-foreground italic">sem tel.</span>}
                      </span>
                      {d.telefoneMotivo && <div className="text-xs text-muted-foreground">{d.telefoneMotivo}</div>}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1">
                        {d.whatsapp && (
                          <a
                            href={buildWhatsAppUrl(d, template)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleMarkContacted(d)}
                            title="Convidar via WhatsApp"
                          >
                            <Button size="sm" variant="outline" className="h-7 px-2">
                              <MessageCircle className="h-3 w-3" />
                            </Button>
                          </a>
                        )}
                        <Button size="sm" variant="ghost" className="h-7 px-2" title="Ajustar telefone"
                          onClick={() => setPhoneModal({ doador: d, numero: d.telefoneNumero })}>
                          <Edit2 className="h-3 w-3" />
                        </Button>
                        {d.telefoneStatus === 'manual' && (
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-red-600" title="Remover ajuste"
                            onClick={() => handleDeletePhone(d)}>
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                        {d.contatado && (
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-muted-foreground" title="Desmarcar contatado"
                            onClick={() => handleUnmarkContacted(d)}>
                            ✓
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
            }
            {!loading && data.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-muted-foreground">Nenhum doador encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Paginação */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="h-4 w-4 mr-1" />
            Anterior
          </Button>
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            {/* janela de páginas ao redor da atual */}
            {Array.from({ length: totalPages }, (_, i) => i)
              .filter((i) => i === 0 || i === totalPages - 1 || Math.abs(i - page) <= 2)
              .reduce<(number | '…')[]>((acc, i, idx, arr) => {
                if (idx > 0 && i - (arr[idx - 1] as number) > 1) acc.push('…')
                acc.push(i)
                return acc
              }, [])
              .map((item, idx) =>
                item === '…'
                  ? <span key={`e${idx}`} className="px-1">…</span>
                  : <button key={item} onClick={() => setPage(item)}
                      className={`w-7 h-7 rounded text-xs ${item === page ? 'bg-primary text-primary-foreground font-bold' : 'hover:bg-muted'}`}>
                      {(item as number) + 1}
                    </button>
              )
            }
          </div>
          <Button variant="outline" size="sm" disabled={page >= totalPages - 1 || loading} onClick={() => setPage(page + 1)}>
            Próxima
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </div>
      )}

      {/* Modal ajuste de telefone */}
      <Dialog open={!!phoneModal} onOpenChange={(o) => !o && setPhoneModal(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Ajustar telefone</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{phoneModal?.doador.nome}</p>
          <p className="text-xs text-muted-foreground">Original: {phoneModal?.doador.telefoneOriginal}</p>
          <Input
            placeholder="Ex: 79999887766"
            value={phoneModal?.numero ?? ''}
            onChange={(e) => setPhoneModal((m) => m ? { ...m, numero: e.target.value } : null)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPhoneModal(null)}>Cancelar</Button>
            <Button onClick={handleSavePhone} disabled={savingPhone}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal template WhatsApp */}
      <Dialog open={templateModal} onOpenChange={setTemplateModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Template da mensagem WhatsApp</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Variáveis: {'{primeiro_nome}'}, {'{nome}'}, {'{tipo}'}, {'{doacoes}'}</p>
          <textarea
            className="w-full border rounded p-2 text-sm min-h-[100px] bg-background"
            value={templateDraft}
            onChange={(e) => setTemplateDraft(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateModal(false)}>Cancelar</Button>
            <Button onClick={saveTemplate}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CaptacaoShell>
  )
}
