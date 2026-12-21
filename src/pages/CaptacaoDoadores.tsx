import { useState, useEffect, useCallback, useRef } from 'react'
import { CaptacaoShell } from '@/components/captacao/CaptacaoShell'
import { hemovidaService } from '@/services/hemovidaService'
import type { HemovidaPageCounts, HemovidaPageParams } from '@/services/hemovidaService'
import type { HemovidaDoador, HemovidaSituacao, HemovidaSyncStatus, TelefoneStatus } from '@/shared/hemovida'
import { avisoSync, mensagemSyncErro, mensagemSyncFim } from '@/components/captacao/hemovida/syncLogic'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { RefreshCw, Download, Phone, MessageCircle, X, Edit2, ChevronLeft, ChevronRight, CheckCircle2, RotateCcw, AlertCircle, UserCheck } from 'lucide-react'
import { corDoTipo } from '@/lib/bloodType'

// ─── Cores ───────────────────────────────────────────────────────────────────
const SITUACAO_BADGE: Record<HemovidaSituacao, { cls: string; label: string }> = {
  'INTERVALO CUMPRIDO':  { cls: 'bg-green-100 text-green-800 border border-green-300',  label: 'Pode doar' },
  'PROXIMO DO RETORNO':  { cls: 'bg-yellow-100 text-yellow-800 border border-yellow-300', label: 'Próximo' },
  'AGUARDANDO INTERVALO':{ cls: 'bg-slate-100 text-slate-600 border border-slate-300',  label: 'Aguardando' },
}

const TEL_COLOR: Record<TelefoneStatus, string> = {
  ok: 'text-green-700',
  corrigido: 'text-blue-700',
  fixo: 'text-slate-500',
  invalido: 'text-red-600',
  manual: 'text-blue-700',
}

const PAGE_SIZE_OPTIONS = [25, 50, 100, 200]
const DEFAULT_PAGE_SIZE = 50

function loadPageSize(): number {
  try { return Number(localStorage.getItem('painelDoadoresPageSize')) || DEFAULT_PAGE_SIZE } catch { return DEFAULT_PAGE_SIZE }
}

// Tipos sanguíneos fixos — os 8 grupos ABO/Rh
const TIPOS_SANGUINEOS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

const DEFAULT_TEMPLATE_CUMPRIDO =
  'Olá, {primeiro_nome}! Aqui é do {hemocentro}.\n' +
  'Sua última doação foi em {ultima_doacao} e você já pode doar sangue novamente. Seu sangue {tipo} pode ajudar a salvar até 4 vidas.\n' +
  'Podemos contar com você? Responda esta mensagem para combinarmos o melhor dia.'

const DEFAULT_TEMPLATE_AGUARDANDO =
  'Olá, {primeiro_nome}! Aqui é do {hemocentro}.\n' +
  'A partir de {proxima_doacao} você já poderá doar sangue novamente. Seu sangue {tipo} faz muita diferença para quem precisa.\n' +
  'Podemos contar com você? Responda esta mensagem para agendarmos.'

const VARIAVEIS: { tag: string; label: string }[] = [
  { tag: '{primeiro_nome}', label: '{primeiro_nome}' },
  { tag: '{nome}',          label: '{nome}' },
  { tag: '{tipo}',          label: '{tipo}' },
  { tag: '{ultima_doacao}', label: '{ultima_doacao}' },
  { tag: '{proxima_doacao}',label: '{proxima_doacao}' },
  { tag: '{dias}',          label: '{dias}' },
  { tag: '{hemocentro}',    label: '{hemocentro}' },
]

function interpolar(template: string, doador: HemovidaDoador, hemocentro: string): string {
  const primNome = doador.nome.split(' ')[0] ?? doador.nome
  const fmtData = (iso: string | null) =>
    iso ? new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR') : ''
  return template
    .replace(/{primeiro_nome}/g, primNome)
    .replace(/{nome}/g, doador.nome)
    .replace(/{tipo}/g, doador.tipoSanguineo)
    .replace(/{ultima_doacao}/g, fmtData(doador.ultimaDoacao))
    .replace(/{proxima_doacao}/g, fmtData(doador.proximaDoacao))
    .replace(/{dias}/g, doador.diasParaRetorno !== null ? String(Math.abs(doador.diasParaRetorno)) : '')
    .replace(/{hemocentro}/g, hemocentro)
    .replace(/{doacoes}/g, String(doador.doacoes))
}

type WhatsAppMode = 'wame' | 'web' | 'app'

const WA_OPCOES: { value: WhatsAppMode; label: string }[] = [
  { value: 'wame', label: 'wa.me (escolhe automaticamente)' },
  { value: 'web',  label: 'WhatsApp Web' },
  { value: 'app',  label: 'Aplicativo WhatsApp do computador' },
]

function buildWhatsAppUrl(doador: HemovidaDoador, tplCumprido: string, tplAguardando: string, hemocentro: string, mode: WhatsAppMode): string {
  const tpl = doador.situacao === 'INTERVALO CUMPRIDO' ? tplCumprido : tplAguardando
  const msg = interpolar(tpl, doador, hemocentro)
  const num = doador.whatsapp
  const txt = encodeURIComponent(msg)
  if (mode === 'web')  return `https://web.whatsapp.com/send?phone=${num}&text=${txt}`
  if (mode === 'app')  return `whatsapp://send?phone=${num}&text=${txt}`
  return `https://wa.me/${num}?text=${txt}`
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
  // Espelho de doadores no servidor: status (aviso de desatualizado) e feedback do "Atualizar".
  const [sync, setSync] = useState<HemovidaSyncStatus | null>(null)
  const [syncMsg, setSyncMsg] = useState<{ texto: string; erro: boolean } | null>(null)
  const syncPoll = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ─── Filtros ───
  const [filterSituacao, setFilterSituacao] = useState<HemovidaSituacao | ''>('')
  const [filterTelGroup, setFilterTelGroup] = useState<TelGroup>('')
  const [filterTelStatus, setFilterTelStatus] = useState<TelefoneStatus | ''>('')
  const [filterTipo, setFilterTipo] = useState('')
  const [filterRhNeg, setFilterRhNeg] = useState(false)
  const [filterDdd, setFilterDdd] = useState('')
  const [search, setSearch] = useState('')
  const [hideContacted, setHideContacted] = useState(false)
  const [filterOnlyContacted, setFilterOnlyContacted] = useState(false)
  const [page, setPage] = useState(0)
  const debouncedSearch = useDebounce(search)

  const [pageSize, setPageSize] = useState<number>(loadPageSize)

  // ─── Modais ───
  const [phoneModal, setPhoneModal] = useState<{ doador: HemovidaDoador; numero: string } | null>(null)
  const [savingPhone, setSavingPhone] = useState(false)

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem('painelDoadores') ?? 'null') ?? {} } catch { return {} }
  }
  const [tplCumprido, setTplCumprido] = useState<string>(() => loadPrefs().tplCumprido ?? DEFAULT_TEMPLATE_CUMPRIDO)
  const [tplAguardando, setTplAguardando] = useState<string>(() => loadPrefs().tplAguardando ?? DEFAULT_TEMPLATE_AGUARDANDO)
  const [hemocentro, setHemocentro] = useState<string>(() => loadPrefs().hemocentro ?? 'hemocentro')
  const [autoMarcar, setAutoMarcar] = useState<boolean>(() => loadPrefs().autoMarcar !== false)
  const [whatsappMode, setWhatsappMode] = useState<WhatsAppMode>(() => (loadPrefs().whatsappMode as WhatsAppMode) ?? 'wame')

  const [templateModal, setTemplateModal] = useState(false)
  const [draftCumprido, setDraftCumprido] = useState(tplCumprido)
  const [draftAguardando, setDraftAguardando] = useState(tplAguardando)
  const [draftHemocentro, setDraftHemocentro] = useState(hemocentro)
  const [draftAutoMarcar, setDraftAutoMarcar] = useState(autoMarcar)
  const [draftMode, setDraftMode] = useState<WhatsAppMode>(whatsappMode)
  // campo de textarea focado para inserir variáveis
  const [focusedField, setFocusedField] = useState<'cumprido' | 'aguardando'>('cumprido')
  const refCumprido = useRef<HTMLTextAreaElement>(null)
  const refAguardando = useRef<HTMLTextAreaElement>(null)

  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async (params: HemovidaPageParams = {}) => {
    abortRef.current?.abort()
    abortRef.current = new AbortController()
    setLoading(true)
    setError(null)
    try {
      const result = await hemovidaService.getDonors({
        page: params.page ?? page,
        pageSize: params.pageSize ?? pageSize,
        situacao: params.situacao !== undefined ? params.situacao : filterSituacao,
        telGroup: params.telGroup !== undefined ? params.telGroup : filterTelGroup,
        telStatus: params.telStatus !== undefined ? params.telStatus : filterTelStatus,
        tipo: params.tipo !== undefined ? params.tipo : filterTipo,
        search: params.search !== undefined ? params.search : debouncedSearch,
        hideContacted: params.hideContacted !== undefined ? params.hideContacted : hideContacted,
        onlyContacted: params.onlyContacted !== undefined ? params.onlyContacted : filterOnlyContacted,
        ddd: params.ddd !== undefined ? params.ddd : filterDdd,
        rhNeg: params.rhNeg !== undefined ? params.rhNeg : filterRhNeg,
      })
      setData(result.data)
      if (result.counts) setCounts(result.counts)
      setSync(result.sync ?? null)
      setTotal(result.total)
      setTotalPages(result.totalPages)
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return
      setError(e instanceof Error ? e.message : 'Erro ao carregar doadores')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, filterSituacao, filterTelGroup, filterTelStatus, filterTipo, debouncedSearch, hideContacted, filterOnlyContacted, filterDdd, filterRhNeg])

  useEffect(() => {
    load({ page, situacao: filterSituacao, telGroup: filterTelGroup, telStatus: filterTelStatus, tipo: filterTipo, search: debouncedSearch, hideContacted, onlyContacted: filterOnlyContacted, ddd: filterDdd, rhNeg: filterRhNeg })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, filterSituacao, filterTelGroup, filterTelStatus, filterTipo, debouncedSearch, hideContacted, filterOnlyContacted, filterDdd, filterRhNeg])

  useEffect(() => () => { if (syncPoll.current) clearTimeout(syncPoll.current) }, [])

  /** Acompanha a atualização no servidor (a cada 3 s, até ~2 min) e recarrega a lista ao terminar. */
  function acompanharSync(restantes = 40) {
    syncPoll.current = setTimeout(async () => {
      try {
        const st = await hemovidaService.getSyncStatus()
        setSync(st)
        if (st.emAndamento && restantes > 0) { acompanharSync(restantes - 1); return }
        setRefreshing(false)
        if (!st.emAndamento) {
          setSyncMsg(mensagemSyncFim(st))
          void load()
        }
      } catch {
        setRefreshing(false)
      }
    }, 3000)
  }

  /** "Atualizar": pede o sync ao servidor (202) sem travar a tela; 409/429 viram aviso. */
  async function handleSync() {
    if (refreshing) return
    setRefreshing(true)
    setSyncMsg(null)
    try {
      await hemovidaService.syncNow()
      setSyncMsg({ texto: 'Atualização com o Hemovida iniciada. A lista é recarregada quando terminar.', erro: false })
      acompanharSync()
    } catch (e) {
      const m = mensagemSyncErro(e)
      setSyncMsg({ texto: m.texto, erro: !m.emAndamento })
      if (m.emAndamento) acompanharSync()
      else setRefreshing(false)
    }
  }

  const aviso = avisoSync(sync)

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
  function openTemplateModal() {
    setDraftCumprido(tplCumprido)
    setDraftAguardando(tplAguardando)
    setDraftHemocentro(hemocentro)
    setDraftAutoMarcar(autoMarcar)
    setDraftMode(whatsappMode)
    setFocusedField('cumprido')
    setTemplateModal(true)
  }

  function saveTemplate() {
    setTplCumprido(draftCumprido)
    setTplAguardando(draftAguardando)
    setHemocentro(draftHemocentro)
    setAutoMarcar(draftAutoMarcar)
    setWhatsappMode(draftMode)
    localStorage.setItem('painelDoadores', JSON.stringify({
      tplCumprido: draftCumprido,
      tplAguardando: draftAguardando,
      hemocentro: draftHemocentro,
      autoMarcar: draftAutoMarcar,
      whatsappMode: draftMode,
    }))
    setTemplateModal(false)
  }

  function restaurarPadrao() {
    setDraftCumprido(DEFAULT_TEMPLATE_CUMPRIDO)
    setDraftAguardando(DEFAULT_TEMPLATE_AGUARDANDO)
  }

  function inserirVariavel(tag: string) {
    const ref = focusedField === 'cumprido' ? refCumprido : refAguardando
    const setter = focusedField === 'cumprido' ? setDraftCumprido : setDraftAguardando
    const el = ref.current
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    const val = el.value
    const novo = val.slice(0, start) + tag + val.slice(end)
    setter(novo)
    setTimeout(() => {
      el.focus()
      el.setSelectionRange(start + tag.length, start + tag.length)
    }, 0)
  }

  const headerActions = (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" className="h-10 rounded-full px-4" onClick={() => void handleSync()} disabled={refreshing}>
        <RefreshCw className={`h-4 w-4 mr-1 ${refreshing ? 'animate-spin' : ''}`} />
        Atualizar
      </Button>
      <Button variant="outline" size="sm" className="h-10 rounded-full px-4" onClick={openTemplateModal}>
        <Edit2 className="h-4 w-4 mr-1" />
        Mensagens
      </Button>
      <a href="/api/admin/captacao/hemovida/doadores/exportar.csv" download>
        <Button variant="outline" size="sm" className="h-10 rounded-full px-4">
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
      {aviso && (
        <div role="status" className={`flex gap-2 rounded-xl border p-3 mb-3 text-sm ${aviso.grave ? 'border-red-200 bg-red-50 text-red-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p><strong>{aviso.titulo}.</strong> {aviso.detalhe}</p>
        </div>
      )}
      <div aria-live="polite">
        {syncMsg && <p className={`mb-3 text-sm ${syncMsg.erro ? 'text-red-700' : 'text-slate-700'}`}>{syncMsg.texto}</p>}
      </div>

      {/* ── Row 1: Cards de situação ── */}
      <section aria-label="Resumo" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        {/* Card CUMPRIDO — destaque */}
        <button
          onClick={() => toggleSituacao('INTERVALO CUMPRIDO')}
          className={`text-left px-[22px] py-[18px] min-h-[120px] flex flex-col gap-1.5 rounded-2xl border bg-white transition-colors ${
            activeSit('INTERVALO CUMPRIDO') ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="text-[13px] font-medium text-slate-700">Já podem doar</div>
          {loading
            ? <Skeleton className="h-9 w-20" />
            : <div className="text-[34px] leading-[1.1] font-extrabold text-slate-900">{fmt(counts.CUMPRIDO)}</div>}
          <div className="text-[13px] text-slate-700">
            {loading ? '' : `${fmt(counts.prontosNoCumprido)} com WhatsApp pronto · ${fmt(counts.contatados)} já convidados`}
          </div>
        </button>

        {/* Card PROXIMO */}
        <button
          onClick={() => toggleSituacao('PROXIMO DO RETORNO')}
          className={`text-left px-[22px] py-[18px] min-h-[120px] flex flex-col gap-1.5 rounded-2xl border bg-white transition-colors ${
            activeSit('PROXIMO DO RETORNO') ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
            <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" />
            Liberam em até 7 dias
          </div>
          {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-[28px] leading-[1.1] font-extrabold text-slate-900">{fmt(counts.PROXIMO)}</div>}
          <div className="text-[13px] text-slate-700">bom momento para o convite antecipado</div>
        </button>

        {/* Card AGUARDANDO */}
        <button
          onClick={() => toggleSituacao('AGUARDANDO INTERVALO')}
          className={`text-left px-[22px] py-[18px] min-h-[120px] flex flex-col gap-1.5 rounded-2xl border bg-white transition-colors ${
            activeSit('AGUARDANDO INTERVALO') ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
            <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
            Aguardando intervalo
          </div>
          {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-[28px] leading-[1.1] font-extrabold text-slate-900">{fmt(counts.AGUARDANDO)}</div>}
          <div className="text-[13px] text-slate-700">
            {loading ? '' : counts.mediaDiasAguardando > 0 ? `faltam em média ${counts.mediaDiasAguardando} dias` : ''}
          </div>
        </button>

        {/* Card TOTAL */}
        <button
          onClick={() => { setFilterSituacao(''); resetPage() }}
          className={`text-left px-[22px] py-[18px] min-h-[120px] flex flex-col gap-1.5 rounded-2xl border bg-white transition-colors ${
            filterSituacao === '' ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="text-[13px] font-medium text-slate-700">Total na lista</div>
          {loading ? <Skeleton className="h-8 w-20" /> : <div className="text-[28px] leading-[1.1] font-extrabold text-slate-900">{fmt(counts.total)}</div>}
          <div className="text-[13px] text-slate-700">doadores aptos no período</div>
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
      </section>

      {/* ── Row 2: Cards de telefone + convidados (interativos) ── */}
      <section aria-label="Telefones" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <button
          onClick={() => toggleTelGroup('prontos')}
          className={`flex items-center gap-3 px-5 py-4 min-h-[84px] rounded-2xl border bg-white transition-colors text-left ${
            activeTelGroup('prontos') ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-slate-400 text-slate-700"><CheckCircle2 className="h-4 w-4" /></span>
          <div>
            {loading ? <Skeleton className="h-5 w-16 mb-0.5" /> : <div className="text-xl font-extrabold text-slate-900">{fmt(counts.prontos)}</div>}
            <div className="text-sm font-medium text-slate-700">telefones prontos</div>
            <div className="text-[13px] text-slate-500">celular válido para WhatsApp</div>
          </div>
        </button>

        <button
          onClick={() => { setFilterTelStatus((prev) => prev === 'corrigido' ? '' : 'corrigido'); setFilterTelGroup(''); resetPage() }}
          className={`flex items-center gap-3 px-5 py-4 min-h-[84px] rounded-2xl border bg-white transition-colors text-left ${
            filterTelStatus === 'corrigido' && !filterTelGroup ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-slate-400 text-slate-700"><RotateCcw className="h-4 w-4" /></span>
          <div>
            {loading ? <Skeleton className="h-5 w-16 mb-0.5" /> : <div className="text-xl font-extrabold text-slate-900">{fmt(counts.ajuste)}</div>}
            <div className="text-sm font-medium text-slate-700">corrigidos automaticamente</div>
            <div className="text-[13px] text-slate-500">confira antes de enviar, se quiser</div>
          </div>
        </button>

        <button
          onClick={() => toggleTelGroup('ajuste')}
          className={`flex items-center gap-3 px-5 py-4 min-h-[84px] rounded-2xl border bg-white transition-colors text-left ${
            activeTelGroup('ajuste') ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-slate-400 text-slate-700"><AlertCircle className="h-4 w-4" /></span>
          <div>
            {loading ? <Skeleton className="h-5 w-16 mb-0.5" /> : <div className="text-xl font-extrabold text-slate-900">{fmt(counts.invalidos)}</div>}
            <div className="text-sm font-medium text-slate-700">precisam de ajuste</div>
            <div className="text-[13px] text-slate-500">inválidos ou fixos: clique para revisar</div>
          </div>
        </button>

        {/* Card Já convidados */}
        <button
          onClick={() => { setFilterOnlyContacted((prev) => !prev); setHideContacted(false); resetPage() }}
          className={`flex items-center gap-3 px-5 py-4 min-h-[84px] rounded-2xl border bg-white transition-colors text-left ${
            filterOnlyContacted ? 'border-2 border-slate-900' : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-slate-400 text-slate-700"><UserCheck className="h-4 w-4" /></span>
          <div>
            {loading ? <Skeleton className="h-5 w-16 mb-0.5" /> : <div className="text-xl font-extrabold text-slate-900">{fmt(counts.contatados)}</div>}
            <div className="text-sm font-medium text-slate-700">já convidados</div>
            <div className="text-[13px] text-slate-500">contatados via WhatsApp</div>
          </div>
        </button>
      </section>

      {/* ── Filtros ── */}
      <div className="flex flex-wrap gap-3 items-center mb-4">
        <Input
          placeholder="Buscar por nome, telefone ou registro"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0) }}
          className="w-96 rounded-full"
        />
        <Input
          placeholder="DDD"
          value={filterDdd}
          maxLength={2}
          onChange={(e) => { setFilterDdd(e.target.value.replace(/\D/g, '')); resetPage() }}
          className="w-20 rounded-full"
        />
        <select
          value={filterTipo}
          onChange={(e) => { setFilterTipo(e.target.value); resetPage() }}
        >
          <option value="">Todos os tipos</option>
          {TIPOS_SANGUINEOS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          value={filterTelStatus}
          onChange={(e) => { setFilterTelStatus(e.target.value as TelefoneStatus | ''); setFilterTelGroup(''); resetPage() }}
        >
          <option value="">Todos os telefones</option>
          <option value="ok">OK</option>
          <option value="corrigido">Corrigido</option>
          <option value="manual">Manual</option>
          <option value="fixo">Fixo</option>
          <option value="invalido">Inválido</option>
        </select>
        <label className="flex h-10 items-center gap-2.5 px-2 text-sm font-semibold text-slate-900 cursor-pointer select-none whitespace-nowrap">
          <input type="checkbox" checked={hideContacted} onChange={(e) => { setHideContacted(e.target.checked); setFilterOnlyContacted(false); resetPage() }} />
          Ocultar já contatados
        </label>
        <label className="flex h-10 items-center gap-2.5 px-2 text-sm font-semibold text-slate-900 cursor-pointer select-none whitespace-nowrap">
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
      <div className="rounded-2xl border border-slate-200 overflow-x-auto bg-white">
        <table className="w-full whitespace-nowrap text-[15px] text-slate-900 bg-white">
          <thead className="bg-slate-50 sticky top-0 z-10 border-b">
            <tr>
              <th className="text-left px-3 py-3 font-medium">Nome</th>
              <th className="text-center px-3 py-3 font-medium">Tipo</th>
              <th className="text-center px-3 py-3 font-medium">Doacões</th>
              <th className="text-left px-3 py-3 font-medium hidden md:table-cell">Pode doar em</th>
              <th className="text-center px-3 py-3 font-medium">Dias</th>
              <th className="text-left px-3 py-3 font-medium">Situação</th>
              <th className="text-left px-3 py-3 font-medium">Telefone</th>
              <th className="text-center px-3 py-3 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-3 py-2.5"><Skeleton className="h-4 w-40" /></td>
                    <td className="px-3 py-2.5"><Skeleton className="h-4 w-8 mx-auto" /></td>
                    <td className="px-3 py-2.5"><Skeleton className="h-4 w-10 mx-auto" /></td>
                    <td className="px-3 py-2.5 hidden md:table-cell"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-3 py-2.5 hidden md:table-cell"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-3 py-2.5"><Skeleton className="h-4 w-10 mx-auto" /></td>
                    <td className="px-3 py-2.5"><Skeleton className="h-5 w-20" /></td>
                    <td className="px-3 py-2.5"><Skeleton className="h-4 w-28" /></td>
                    <td className="px-3 py-2.5"><Skeleton className="h-7 w-16 mx-auto" /></td>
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
                  <tr key={d.registro} className={`border-t h-16 hover:bg-slate-50 ${d.contatado ? 'opacity-60' : ''}`}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium uppercase leading-tight whitespace-nowrap">{d.nome}</div>
                      <div className="text-[12.5px] text-slate-600 whitespace-nowrap">
                        Reg. {d.registro}
                        {d.idade ? ` · ${d.idade} anos` : ''}
                      </div>
                      <div className="text-[12.5px] text-slate-600 whitespace-nowrap">
                        Última doação: {d.ultimaDoacao ? new Date(d.ultimaDoacao + 'T00:00:00').toLocaleDateString('pt-BR') : '—'}
                      </div>
                      {d.contatado && d.contatadoEm && (
                        <div className="text-xs text-blue-600 mt-0.5">
                          Contatado em {new Date(d.contatadoEm).toLocaleDateString('pt-BR')}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className="inline-flex min-w-[3rem] items-center justify-center rounded-full px-3 py-1 text-sm font-extrabold"
                        style={{ background: corDoTipo(d.tipoSanguineo).bg, color: corDoTipo(d.tipoSanguineo).fg }}
                      >
                        {d.tipoSanguineo || '?'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <div className="font-medium">{d.doacoes}</div>
                      <div className="text-xs text-muted-foreground">{d.doacoes365 ?? 0} em 12 meses</div>
                    </td>
                    <td className="px-3 py-2.5 hidden md:table-cell">
                      {d.proximaDoacao
                        ? new Date(d.proximaDoacao + 'T00:00:00').toLocaleDateString('pt-BR')
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <div className={`text-[15px] font-bold ${diasCls}`}>{diasLabel}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`${TEL_COLOR[d.telefoneStatus]} flex items-center gap-1`}>
                        <Phone className="h-3.5 w-3.5" />
                        {d.telefoneFormatado || <span className="text-muted-foreground italic">sem tel.</span>}
                      </span>
                      {d.telefoneMotivo && <div className="text-xs text-muted-foreground">{d.telefoneMotivo}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        {d.whatsapp && (
                          <a
                            href={buildWhatsAppUrl(d, tplCumprido, tplAguardando, hemocentro, whatsappMode)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => { if (autoMarcar) handleMarkContacted(d) }}
                            title="Convidar via WhatsApp"
                          >
                            <Button size="sm" variant="outline" className="h-8 w-8 rounded-full p-0">
                              <MessageCircle className="h-3 w-3" />
                            </Button>
                          </a>
                        )}
                        <Button size="sm" variant="ghost" className="h-8 w-8 rounded-full p-0" title="Ajustar telefone"
                          onClick={() => setPhoneModal({ doador: d, numero: d.telefoneNumero })}>
                          <Edit2 className="h-3 w-3" />
                        </Button>
                        {d.telefoneStatus === 'manual' && (
                          <Button size="sm" variant="ghost" className="h-8 w-8 rounded-full p-0 text-red-600" title="Remover ajuste"
                            onClick={() => handleDeletePhone(d)}>
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                        {d.contatado && (
                          <Button size="sm" variant="ghost" className="h-8 w-8 rounded-full p-0 text-muted-foreground" title="Desmarcar contatado"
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
                <td colSpan={8} className="p-6 text-center text-muted-foreground">Nenhum doador encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── Paginação ── */}
      <div className="flex items-center justify-between pt-2 gap-2">
        <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>
          <ChevronLeft className="h-4 w-4 mr-1" />
          Anterior
        </Button>

        {totalPages > 1 && (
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
        )}

        <div className="flex items-center gap-2">
          <label className="text-xs text-muted-foreground whitespace-nowrap">Por página</label>
          <select
            value={pageSize}
            onChange={(e) => {
              const v = Number(e.target.value)
              setPageSize(v)
              setPage(0)
              localStorage.setItem('painelDoadoresPageSize', String(v))
            }}
            className="w-20"
          >
            {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>

        <Button variant="outline" size="sm" disabled={page >= totalPages - 1 || loading} onClick={() => setPage(page + 1)}>
          Próxima
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>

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

      {/* ── Modal mensagens do convite ── */}
      {templateModal && (() => {
        const previewDoador = data[0] ?? null
        const previewTpl = focusedField === 'cumprido' ? draftCumprido : draftAguardando
        const previewTexto = previewDoador ? interpolar(previewTpl, previewDoador, draftHemocentro) : null

        return (
          <Dialog open onOpenChange={(o) => { if (!o) setTemplateModal(false) }}>
            <DialogContent className="sm:max-w-3xl w-[92vw]">
              <DialogHeader>
                <DialogTitle>Mensagens do convite</DialogTitle>
              </DialogHeader>

              <div className="flex flex-col gap-5 max-h-[72vh] overflow-y-auto py-1 pr-1">

                {/* Linha 1: modo WhatsApp */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium">Abrir o WhatsApp em</label>
                  <select
                    value={draftMode}
                    onChange={(e) => setDraftMode(e.target.value as WhatsAppMode)}
                    className="w-full"
                  >
                    {WA_OPCOES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                {/* Hemocentro — acima dos templates */}
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium">
                    Nome para <span className="font-mono text-xs">{'{hemocentro}'}</span>
                  </label>
                  <Input
                    value={draftHemocentro}
                    onChange={(e) => setDraftHemocentro(e.target.value)}
                    placeholder="Ex: HEMOSE"
                    className="w-56"
                  />
                </div>

                {/* Template CUMPRIDO */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium">Para quem já pode doar</label>
                  <textarea
                    ref={refCumprido}
                    rows={4}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm resize-y focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={draftCumprido}
                    onFocus={() => setFocusedField('cumprido')}
                    onChange={(e) => setDraftCumprido(e.target.value)}
                  />
                </div>

                {/* Template AGUARDANDO */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium">Para quem ainda está aguardando o intervalo</label>
                  <textarea
                    ref={refAguardando}
                    rows={4}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm resize-y focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={draftAguardando}
                    onFocus={() => setFocusedField('aguardando')}
                    onChange={(e) => setDraftAguardando(e.target.value)}
                  />
                </div>

                {/* Chips de variáveis */}
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">Clique para inserir no campo selecionado:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {VARIAVEIS.map(({ tag, label }) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => inserirVariavel(tag)}
                        className="inline-flex items-center rounded-full border border-input bg-background px-3 py-1 text-xs font-mono text-foreground hover:bg-muted transition-colors"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Prévia */}
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">Prévia com o primeiro doador da lista:</p>
                  {previewTexto ? (
                    <div className="flex justify-end">
                      <div className="max-w-[80%] rounded-2xl rounded-tr-none bg-[#dcf8c6] px-4 py-3 text-sm text-slate-800 whitespace-pre-wrap shadow-sm leading-relaxed">
                        {previewTexto}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">Carregue os doadores para ver a prévia.</p>
                  )}
                </div>

                {/* Auto-marcar */}
                <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draftAutoMarcar}
                    onChange={(e) => setDraftAutoMarcar(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Marcar como contatado ao abrir o WhatsApp
                </label>

              </div>

              {/* Footer */}
              <div className="flex items-center justify-between pt-4 border-t mt-1">
                <Button variant="outline" size="sm" onClick={restaurarPadrao}>
                  Restaurar textos padrão
                </Button>
                <Button onClick={saveTemplate} className="bg-red-600 hover:bg-red-700 text-white px-6">
                  Concluir
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )
      })()}
    </CaptacaoShell>
  )
}
