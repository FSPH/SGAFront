import { useState, useEffect, useCallback, useRef } from 'react'
import { CaptacaoShell } from '@/components/captacao/CaptacaoShell'
import { hemovidaService } from '@/services/hemovidaService'
import type { HemovidaPageCounts, HemovidaPageParams } from '@/services/hemovidaService'
import type { HemovidaDoador, HemovidaSituacao, TelefoneStatus } from '@/shared/hemovida'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { RefreshCw, Download, Phone, MessageCircle, X, Edit2, ChevronLeft, ChevronRight, CheckCircle2, RotateCcw, AlertCircle } from 'lucide-react'

// ─── Cores ───────────────────────────────────────────────────────────────────
const SITUACAO_BADGE: Record<HemovidaSituacao, { cls: string; label: string }> = {
  'INTERVALO CUMPRIDO':  { cls: 'bg-green-100 text-green-800 border border-green-300',  label: 'Pode doar' },
  'PROXIMO DO RETORNO':  { cls: 'bg-yellow-100 text-yellow-800 border border-yellow-300', label: 'Próximo' },
  'AGUARDANDO INTERVALO':{ cls: 'bg-slate-100 text-slate-600 border border-slate-300',  label: 'Aguardando' },
}

// Badge do tipo sanguíneo por grupo ABO/Rh
function tipoSanguineoStyle(tipo: string): string {
  if (!tipo) return 'bg-slate-100 text-slate-700'
  if (tipo.includes('O')) return tipo.includes('-') ? 'bg-red-700 text-white' : 'bg-red-500 text-white'
  if (tipo.includes('A')) return tipo.includes('-') ? 'bg-blue-700 text-white' : 'bg-blue-500 text-white'
  if (tipo.includes('B')) return tipo.includes('-') ? 'bg-green-700 text-white' : 'bg-green-500 text-white'
  if (tipo.includes('AB')) return tipo.includes('-') ? 'bg-purple-700 text-white' : 'bg-purple-500 text-white'
  return 'bg-slate-200 text-slate-800'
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

function fmt(n: number) { return n.toLocaleString('pt-BR') }

function useDebounce<T>(value: T, ms = 300): T {
  const [dv, setDv] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDv(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return dv
}

type TelGroup = 'prontos' | 'ajuste' | ''

export default function CaptacaoDoadores() {
  // ─── Dados ───
  const [data, setData] = useState<HemovidaDoador[]>([])
  const [counts, setCounts] = useState<HemovidaPageCounts>({
    CUMPRIDO: 0, PROXIMO: 0, AGUARDANDO: 0, total: 0,
    prontos: 0, ajuste: 0, invalidos: 0,
    contatados: 0, prontosNoCumprido: 0, mediaDiasAguardando: 0,
  })
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // ─── Filtros ───
  const [filterSituacao, setFilterSituacao] = useState<HemovidaSituacao | ''>('')
  const [filterTelGroup, setFilterTelGroup] = useState<TelGroup>('')
  const [filterTelStatus, setFilterTelStatus] = useState<TelefoneStatus | ''>('')
  const [filterTipo, setFilterTipo] = useState('')
  const [filterRhNeg, setFilterRhNeg] = useState(false)
  const [search, setSearch] = useState('')
  const [hideContacted, setHideContacted] = useState(false)
  const [page, setPage] = useState(0)
  const debouncedSearch = useDebounce(search)

  const [tipos, setTipos] = useState<string[]>([])

  // ─── Modais ───
  const [phoneModal, setPhoneModal] = useState<{ doador: HemovidaDoador; numero: string } | null>(null)
  const [savingPhone, setSavingPhone] = useState(false)
  const [template, setTemplate] = useState<string>(() => {
    try { return JSON.parse(localStorage.getItem('painelDoadores') ?? 'null')?.template ?? DEFAULT_TEMPLATE } catch { return DEFAULT_TEMPLATE }
  })
  const [templateModal, setTemplateModal] = useState(false)
  const [templateDraft, setTemplateDraft] = useState(template)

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
        telGroup: params.telGroup !== undefined ? params.telGroup : filterTelGroup,
        telStatus: params.telStatus !== undefined ? params.telStatus : filterTelStatus,
        tipo: params.tipo !== undefined ? params.tipo : filterTipo,
        search: params.search !== undefined ? params.search : debouncedSearch,
        hideContacted: params.hideContacted !== undefined ? params.hideContacted : hideContacted,
        rhNeg: params.rhNeg !== undefined ? params.rhNeg : filterRhNeg,
        atualizar: params.force,
      })
      setData(result.data)
      setCounts(result.counts)
      setTotal(result.total)
      setTotalPages(result.totalPages)
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return
      setError(e instanceof Error ? e.message : 'Erro ao carregar doadores')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [page, filterSituacao, filterTelGroup, filterTelStatus, filterTipo, debouncedSearch, hideContacted, filterRhNeg])

  useEffect(() => {
    load({ page, situacao: filterSituacao, telGroup: filterTelGroup, telStatus: filterTelStatus, tipo: filterTipo, search: debouncedSearch, hideContacted, rhNeg: filterRhNeg })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterSituacao, filterTelGroup, filterTelStatus, filterTipo, debouncedSearch, hideContacted, filterRhNeg])

  // Carrega tipos únicos uma vez
  useEffect(() => {
    if (tipos.length === 0 && data.length > 0 && !filterSituacao && !filterTelGroup && !filterTipo && !debouncedSearch) {
      hemovidaService.getDonors({ page: 0, pageSize: 9999 }).then((r) => {
        const uniq = [...new Set(r.data.map((d) => d.tipoSanguineo).filter(Boolean))].sort()
        setTipos(uniq)
      }).catch(() => {/* ignora */})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  function resetPage() { setPage(0) }

  function toggleSituacao(sit: HemovidaSituacao | '') {
    setFilterSituacao((prev) => prev === sit ? '' : sit)
    resetPage()
  }

  function toggleTelGroup(group: TelGroup) {
    setFilterTelGroup((prev) => prev === group ? '' : group)
    setFilterTelStatus('')
    resetPage()
  }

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
    } finally { setSavingPhone(false) }
  }
  async function handleDeletePhone(d: HemovidaDoador) {
    await hemovidaService.deletePhone(d.registro)
    setData((prev) => prev.map((x) =>
      x.registro === d.registro ? { ...x, telefoneStatus: 'invalido', telefoneNumero: '', whatsapp: '' } : x
    ))
  }
  function saveTemplate() {
    setTemplate(templateDraft)
    localStorage.setItem('painelDoadores', JSON.stringify({ template: templateDraft }))
    setTemplateModal(false)
  }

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

  // helpers para active state dos cards
  const activeSit = (sit: HemovidaSituacao | '') => filterSituacao === sit && sit !== ''
  const activeTelGroup = (g: TelGroup) => filterTelGroup === g && g !== ''

  return (
    <CaptacaoShell
      title="Convocação de doadores"
      subtitle="Doadores do hemovida elegíveis para doação com contato via WhatsApp."
      actions={headerActions}
    >
      {/* ── Row 1: Cards de situação ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        {/* Card CUMPRIDO — destaque */}
        <button
          onClick={() => toggleSituacao('INTERVALO CUMPRIDO')}
          className={`text-left p-4 rounded-lg border-2 transition-colors col-span-1 ${
            activeSit('INTERVALO CUMPRIDO')
              ? 'border-red-600 bg-red-600 text-white'
              : 'border-red-200 hover:border-red-400 hover:bg-red-50'
          }`}
        >
          <div className="text-xs font-medium mb-1 opacity-80">Já podem doar</div>
          {loading
            ? <Skeleton className="h-8 w-20 mb-1" />
            : <div className={`text-3xl font-bold ${activeSit('INTERVALO CUMPRIDO') ? 'text-white' : 'text-red-700'}`}>{fmt(counts.CUMPRIDO)}</div>}
          <div className={`text-xs mt-1 ${activeSit('INTERVALO CUMPRIDO') ? 'text-red-100' : 'text-muted-foreground'}`}>
            {loading ? '' : `${fmt(counts.prontosNoCumprido)} com WhatsApp pronto · ${fmt(counts.contatados)} já convidados`}
          </div>
        </button>

        {/* Card PROXIMO */}
        <button
          onClick={() => toggleSituacao('PROXIMO DO RETORNO')}
          className={`text-left p-4 rounded-lg border-2 transition-colors ${
            activeSit('PROXIMO DO RETORNO')
              ? 'border-yellow-500 bg-yellow-50'
              : 'border-border hover:bg-muted/50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-yellow-600 mb-1">
            <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" />
            Liberam em até 7 dias
          </div>
          {loading ? <Skeleton className="h-7 w-16 mb-1" /> : <div className="text-2xl font-bold">{fmt(counts.PROXIMO)}</div>}
          <div className="text-xs text-muted-foreground mt-1">bom momento para o convite antecipado</div>
        </button>

        {/* Card AGUARDANDO */}
        <button
          onClick={() => toggleSituacao('AGUARDANDO INTERVALO')}
          className={`text-left p-4 rounded-lg border-2 transition-colors ${
            activeSit('AGUARDANDO INTERVALO')
              ? 'border-slate-500 bg-slate-50'
              : 'border-border hover:bg-muted/50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-1">
            <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
            Aguardando intervalo
          </div>
          {loading ? <Skeleton className="h-7 w-16 mb-1" /> : <div className="text-2xl font-bold">{fmt(counts.AGUARDANDO)}</div>}
          <div className="text-xs text-muted-foreground mt-1">
            {loading ? '' : counts.mediaDiasAguardando > 0 ? `faltam em média ${counts.mediaDiasAguardando} dias` : ''}
          </div>
        </button>

        {/* Card TOTAL */}
        <button
          onClick={() => { setFilterSituacao(''); resetPage() }}
          className={`text-left p-4 rounded-lg border-2 transition-colors ${
            filterSituacao === ''
              ? 'border-slate-800 bg-background'
              : 'border-border hover:bg-muted/50'
          }`}
        >
          <div className="text-xs font-medium text-muted-foreground mb-1">Total na lista</div>
          {loading ? <Skeleton className="h-7 w-20 mb-1" /> : <div className="text-2xl font-bold">{fmt(counts.total)}</div>}
          <div className="text-xs text-muted-foreground mt-1">doadores aptos no período</div>
          {/* barra de progresso cumpridos/total */}
          {!loading && counts.total > 0 && (
            <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-green-500 rounded-full transition-all"
                style={{ width: `${Math.round((counts.CUMPRIDO / counts.total) * 100)}%` }}
              />
            </div>
          )}
        </button>
      </div>

      {/* ── Row 2: Cards de telefone (interativos) ── */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <button
          onClick={() => toggleTelGroup('prontos')}
          className={`flex items-center gap-3 p-3 rounded-lg border transition-colors text-left ${
            activeTelGroup('prontos') ? 'border-green-500 bg-green-50' : 'border-border hover:bg-muted/30'
          }`}
        >
          <CheckCircle2 className={`h-5 w-5 shrink-0 ${activeTelGroup('prontos') ? 'text-green-600' : 'text-green-500'}`} />
          <div>
            {loading ? <Skeleton className="h-5 w-16 mb-0.5" /> : <div className="text-lg font-bold text-green-700">{fmt(counts.prontos)}</div>}
            <div className="text-xs text-muted-foreground">telefones prontos</div>
            <div className="text-xs text-slate-400">celular válido para WhatsApp</div>
          </div>
        </button>

        <button
          onClick={() => { setFilterTelStatus((prev) => prev === 'corrigido' ? '' : 'corrigido'); setFilterTelGroup(''); resetPage() }}
          className={`flex items-center gap-3 p-3 rounded-lg border transition-colors text-left ${
            filterTelStatus === 'corrigido' && !filterTelGroup ? 'border-blue-500 bg-blue-50' : 'border-border hover:bg-muted/30'
          }`}
        >
          <RotateCcw className={`h-5 w-5 shrink-0 ${filterTelStatus === 'corrigido' && !filterTelGroup ? 'text-blue-600' : 'text-blue-400'}`} />
          <div>
            {loading ? <Skeleton className="h-5 w-16 mb-0.5" /> : <div className="text-lg font-bold text-blue-700">{fmt(counts.ajuste)}</div>}
            <div className="text-xs text-muted-foreground">corrigidos automaticamente</div>
            <div className="text-xs text-slate-400">confira antes de enviar, se quiser</div>
          </div>
        </button>

        <button
          onClick={() => toggleTelGroup('ajuste')}
          className={`flex items-center gap-3 p-3 rounded-lg border transition-colors text-left ${
            activeTelGroup('ajuste') ? 'border-orange-500 bg-orange-50' : 'border-border hover:bg-muted/30'
          }`}
        >
          <AlertCircle className={`h-5 w-5 shrink-0 ${activeTelGroup('ajuste') ? 'text-orange-600' : 'text-orange-400'}`} />
          <div>
            {loading ? <Skeleton className="h-5 w-16 mb-0.5" /> : <div className="text-lg font-bold text-orange-700">{fmt(counts.invalidos)}</div>}
            <div className="text-xs text-muted-foreground">precisam de ajuste</div>
            <div className="text-xs text-slate-400">inválidos ou fixos: clique para revisar</div>
          </div>
        </button>
      </div>

      {/* ── Filtros ── */}
      <div className="flex flex-wrap gap-3 items-center mb-4">
        <Input
          placeholder="Buscar por nome, documento, telefone ou registro"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0) }}
          className="w-72"
        />
        <select
          value={filterTipo}
          onChange={(e) => { setFilterTipo(e.target.value); resetPage() }}
          className="border rounded px-2 py-1.5 text-sm bg-background"
        >
          <option value="">Todos os tipos</option>
          {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          value={filterTelStatus}
          onChange={(e) => { setFilterTelStatus(e.target.value as TelefoneStatus | ''); setFilterTelGroup(''); resetPage() }}
          className="border rounded px-2 py-1.5 text-sm bg-background"
        >
          <option value="">Todos os telefones</option>
          <option value="ok">OK</option>
          <option value="corrigido">Corrigido</option>
          <option value="manual">Manual</option>
          <option value="fixo">Fixo</option>
          <option value="invalido">Inválido</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm cursor-pointer select-none">
          <input type="checkbox" checked={hideContacted} onChange={(e) => { setHideContacted(e.target.checked); resetPage() }} />
          Ocultar já contatados
        </label>
        <label className="flex items-center gap-1.5 text-sm cursor-pointer select-none">
          <input type="checkbox" checked={filterRhNeg} onChange={(e) => { setFilterRhNeg(e.target.checked); resetPage() }} />
          Rh negativo
        </label>
        <span className="text-sm text-muted-foreground ml-auto">
          {loading ? '…' : `${fmt(total)} de ${fmt(counts.total)} doadores`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 mb-4">
          <p className="text-red-700 text-sm mb-2">{error}</p>
          <Button variant="outline" size="sm" onClick={() => load()}>Tentar novamente</Button>
        </div>
      )}

      {/* ── Tabela ── */}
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
              : data.map((d) => {
                  const dias = d.diasParaRetorno
                  const diasLabel = dias === null ? '—'
                    : dias < 0 ? `há ${Math.abs(dias)} d`
                    : dias === 0 ? 'hoje'
                    : `em ${dias} d`
                  const diasCls = dias !== null && dias <= 0 ? 'text-green-700 font-bold' : dias !== null && dias <= 7 ? 'text-yellow-700 font-semibold' : 'text-slate-700'
                  const badge = SITUACAO_BADGE[d.situacao]
                  return (
                  <tr key={d.registro} className={`border-t hover:bg-muted/30 ${d.contatado ? 'opacity-60' : ''}`}>
                    <td className="p-3">
                      <div className="font-medium leading-tight">{d.nome}</div>
                      <div className="text-xs text-muted-foreground">
                        Reg. {d.registro}
                        {d.documento ? ` · Doc. ${d.documento}` : ''}
                        {d.idade ? ` · ${d.idade} anos` : ''}
                      </div>
                      {d.contatado && d.contatadoEm && (
                        <div className="text-xs text-blue-600 mt-0.5">
                          Contatado em {new Date(d.contatadoEm).toLocaleDateString('pt-BR')}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full text-sm font-bold ${tipoSanguineoStyle(d.tipoSanguineo)}`}>
                        {d.tipoSanguineo || '?'}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <div className="font-semibold">{d.doacoes}</div>
                      <div className="text-xs text-muted-foreground">{d.doacoes365 ?? 0} em 12 meses</div>
                    </td>
                    <td className="p-3 hidden md:table-cell">
                      {d.ultimaDoacao
                        ? new Date(d.ultimaDoacao + 'T00:00:00').toLocaleDateString('pt-BR')
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="p-3 hidden md:table-cell">
                      {d.proximaDoacao
                        ? new Date(d.proximaDoacao + 'T00:00:00').toLocaleDateString('pt-BR')
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="p-3 text-center">
                      <div className={`text-sm font-semibold ${diasCls}`}>{diasLabel}</div>
                      {d.proximaDoacao && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {new Date(d.proximaDoacao + 'T00:00:00').toLocaleDateString('pt-BR')}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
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
                  )
                })
            }
            {!loading && data.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-muted-foreground">Nenhum doador encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── Paginação ── */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="h-4 w-4 mr-1" />
            Anterior
          </Button>
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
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

      {/* ── Modal ajuste de telefone ── */}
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

      {/* ── Modal template WhatsApp ── */}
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
