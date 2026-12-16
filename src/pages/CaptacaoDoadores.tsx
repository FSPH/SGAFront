import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { CaptacaoShell } from '@/components/captacao/CaptacaoShell'
import { hemovidaService } from '@/services/hemovidaService'
import type { HemovidaDoador, HemovidaSituacao, TelefoneStatus } from '@/shared/hemovida'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { RefreshCw, Download, Phone, MessageCircle, X, Edit2 } from 'lucide-react'

// ─── Cores por situação ───────────────────────────────────────────────────────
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

// Quantos itens renderizar por vez (scroll infinito simples)
const CHUNK = 50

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

export default function CaptacaoDoadores() {
  const [donors, setDonors] = useState<HemovidaDoador[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // Filtros
  const [filterSituacao, setFilterSituacao] = useState<HemovidaSituacao | ''>('')
  const [filterTelStatus, setFilterTelStatus] = useState<TelefoneStatus | ''>('')
  const [filterTipo, setFilterTipo] = useState('')
  const [search, setSearch] = useState('')
  const [hideContacted, setHideContacted] = useState(false)

  // Scroll infinito
  const [visible, setVisible] = useState(CHUNK)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Modal ajuste de telefone
  const [phoneModal, setPhoneModal] = useState<{ doador: HemovidaDoador; numero: string } | null>(null)
  const [savingPhone, setSavingPhone] = useState(false)

  // Template WhatsApp (localStorage)
  const [template, setTemplate] = useState<string>(() => {
    try { return JSON.parse(localStorage.getItem('painelDoadores') ?? 'null')?.template ?? DEFAULT_TEMPLATE } catch { return DEFAULT_TEMPLATE }
  })
  const [templateModal, setTemplateModal] = useState(false)
  const [templateDraft, setTemplateDraft] = useState(template)

  async function load(force = false) {
    if (force) setRefreshing(true)
    setError(null)
    try {
      const data = await hemovidaService.getDonors(force)
      setDonors(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar doadores')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => { load() }, [])

  // Reseta visible ao mudar filtros
  const resetFilters = useCallback(() => setVisible(CHUNK), [])

  // ─── Contadores para cards ───
  const counts = useMemo(() => {
    const c = { CUMPRIDO: 0, PROXIMO: 0, AGUARDANDO: 0, total: 0, prontos: 0, ajuste: 0, invalidos: 0 }
    for (const d of donors) {
      c.total++
      if (d.situacao === 'INTERVALO CUMPRIDO') c.CUMPRIDO++
      else if (d.situacao === 'PROXIMO DO RETORNO') c.PROXIMO++
      else c.AGUARDANDO++
      if (d.whatsapp) c.prontos++
      else if (d.telefoneStatus === 'invalido') c.invalidos++
      else c.ajuste++
    }
    return c
  }, [donors])

  // ─── Lista filtrada ───
  const filtered = useMemo(() => {
    return donors.filter((d) => {
      if (filterSituacao && d.situacao !== filterSituacao) return false
      if (filterTelStatus && d.telefoneStatus !== filterTelStatus) return false
      if (filterTipo && d.tipoSanguineo !== filterTipo) return false
      if (hideContacted && d.contatado) return false
      if (search) {
        const q = search.toLowerCase()
        if (!d.nome.toLowerCase().includes(q) && !d.registro.includes(q) && !d.telefoneFormatado.includes(q) && !d.telefoneOriginal.includes(q)) return false
      }
      return true
    })
  }, [donors, filterSituacao, filterTelStatus, filterTipo, search, hideContacted])

  const rows = filtered.slice(0, visible)

  // Scroll infinito via IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) setVisible((v) => Math.min(v + CHUNK, filtered.length))
    }, { threshold: 0.1 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [filtered.length])

  // ─── Ações ───
  async function handleMarkContacted(d: HemovidaDoador) {
    await hemovidaService.markContacted(d.registro)
    setDonors((prev) => prev.map((x) => x.registro === d.registro ? { ...x, contatado: true, contatadoEm: new Date().toISOString() } : x))
  }

  async function handleUnmarkContacted(d: HemovidaDoador) {
    await hemovidaService.unmarkContacted(d.registro)
    setDonors((prev) => prev.map((x) => x.registro === d.registro ? { ...x, contatado: false, contatadoEm: null } : x))
  }

  async function handleSavePhone() {
    if (!phoneModal) return
    setSavingPhone(true)
    try {
      await hemovidaService.updatePhone(phoneModal.doador.registro, phoneModal.numero)
      setDonors((prev) => prev.map((x) =>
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
    setDonors((prev) => prev.map((x) =>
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

  const tipos = useMemo(() => [...new Set(donors.map((d) => d.tipoSanguineo).filter(Boolean))].sort(), [donors])

  // ─── Ações do cabeçalho ───
  const headerActions = (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => load(true)} disabled={refreshing}>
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
            onClick={() => { setFilterSituacao(filterSituacao === sit ? '' : sit); resetFilters() }}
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
          onChange={(e) => { setSearch(e.target.value); resetFilters() }}
          className="w-56"
        />
        <select
          value={filterTipo}
          onChange={(e) => { setFilterTipo(e.target.value); resetFilters() }}
          className="border rounded px-2 py-1 text-sm bg-background"
        >
          <option value="">Todos os tipos</option>
          {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          value={filterTelStatus}
          onChange={(e) => { setFilterTelStatus(e.target.value as TelefoneStatus | ''); resetFilters() }}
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
          <input type="checkbox" checked={hideContacted} onChange={(e) => { setHideContacted(e.target.checked); resetFilters() }} />
          Ocultar contatados
        </label>
        <span className="text-sm text-muted-foreground ml-auto">
          {loading ? '…' : `${filtered.length} doadores`}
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
              <th className="text-center p-3 font-medium hidden lg:table-cell">Últ. 12m</th>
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
                    <td className="p-3"><Skeleton className="h-4 w-6 mx-auto" /></td>
                    <td className="p-3 hidden lg:table-cell"><Skeleton className="h-4 w-6 mx-auto" /></td>
                    <td className="p-3 hidden md:table-cell"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3 hidden md:table-cell"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3"><Skeleton className="h-4 w-10 mx-auto" /></td>
                    <td className="p-3"><Skeleton className="h-5 w-20" /></td>
                    <td className="p-3"><Skeleton className="h-4 w-28" /></td>
                    <td className="p-3"><Skeleton className="h-7 w-16 mx-auto" /></td>
                  </tr>
                ))
              : rows.map((d) => (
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
                      <div className="text-xs text-muted-foreground">total</div>
                    </td>
                    <td className="p-3 text-center hidden lg:table-cell">
                      <span className={d.doacoes365 && d.doacoes365 > 0 ? 'font-semibold' : 'text-muted-foreground'}>
                        {d.doacoes365 ?? 0}
                      </span>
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
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2"
                          title="Ajustar telefone"
                          onClick={() => setPhoneModal({ doador: d, numero: d.telefoneNumero })}
                        >
                          <Edit2 className="h-3 w-3" />
                        </Button>
                        {d.telefoneStatus === 'manual' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-red-600"
                            title="Remover ajuste"
                            onClick={() => handleDeletePhone(d)}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                        {d.contatado && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-muted-foreground"
                            title="Desmarcar contatado"
                            onClick={() => handleUnmarkContacted(d)}
                          >
                            ✓
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
            }
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-muted-foreground">Nenhum doador encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Sentinel para scroll infinito */}
      {!loading && visible < filtered.length && (
        <div ref={sentinelRef} className="py-4 text-center text-sm text-muted-foreground">
          Carregando mais… ({rows.length} de {filtered.length})
        </div>
      )}

      {/* Modal ajuste de telefone */}
      <Dialog open={!!phoneModal} onOpenChange={(o) => !o && setPhoneModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajustar telefone</DialogTitle>
          </DialogHeader>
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
          <DialogHeader>
            <DialogTitle>Template da mensagem WhatsApp</DialogTitle>
          </DialogHeader>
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
