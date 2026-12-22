import { useState, useEffect, useCallback, useMemo, useId } from 'react'
import { corDoTipo, GRUPO_ABO_COLORS } from '@/lib/bloodType'
import { totaisPorGrupo } from '@/components/captacao/estoqueTotais'
import { CaptacaoShell } from '@/components/captacao/CaptacaoShell'
import { BloodDrop } from '@/components/captacao/BloodDrop'
import { estoqueService } from '@/services/estoqueService'
import type { EstoqueItem } from '@/services/estoqueService'
import { EstoqueParamsEditor } from '@/components/captacao/hemovida/EstoqueParamsEditor'
import { MensagemTemplateEditor } from '@/components/captacao/hemovida/MensagemTemplateEditor'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { canEditEstoqueParams } from '@/utils/routePermissions'
import { SITUACAO_CONFIG, parseSituacao, fmtTipo, isSituacaoConvocavel } from '@/components/captacao/estoqueSituacao'
import type { Situacao } from '@/components/captacao/estoqueSituacao'
import { ConvocarDoadoresDialog } from '@/components/captacao/hemovida/ConvocarDoadoresDialog'
import { ConvocacoesHistorico } from '@/components/captacao/hemovida/ConvocacoesHistorico'
import { RefreshCw, AlertTriangle, ChevronDown, Info, SlidersHorizontal, Megaphone, X } from 'lucide-react'

// ─── situação ──────────────────────────────────────────────────────────────

type Filtro = null | 'emergencia' | 'critico' | 'alerta' | 'ideal' | 'emergencia+critico'

const SITUACAO_ORDER: Situacao[] = ['emergencia', 'critico', 'alerta', 'ideal', 'outro']

// ─── ordenação ─────────────────────────────────────────────────────────────

/** Ordena por gravidade; empate mantém a ordem da API (Array.prototype.sort é estável). */
function sortItens(itens: EstoqueItem[]): EstoqueItem[] {
  return [...itens].sort(
    (a, b) => SITUACAO_ORDER.indexOf(parseSituacao(a.situacao)) - SITUACAO_ORDER.indexOf(parseSituacao(b.situacao)),
  )
}

// ─── filtro ────────────────────────────────────────────────────────────────

const FILTRO_TITULO: Record<Exclude<Filtro, null>, string> = {
  emergencia: 'Situação: Emergência',
  critico: 'Situação: Crítico',
  alerta: 'Situação: Alerta',
  ideal: 'Situação: Ideal',
  'emergencia+critico': 'Situação: Emergência e crítico',
}

function matchFiltro(sit: Situacao, filtro: Filtro): boolean {
  if (filtro === null) return true
  if (filtro === 'emergencia+critico') return sit === 'emergencia' || sit === 'critico'
  return sit === filtro
}

// ─── formatação ────────────────────────────────────────────────────────────

function fmtNum(v: number | null): string {
  if (v == null) return '—'
  const n = Number(v)
  if (isNaN(n)) return '—'
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '')
}

const COLOR = {
  ink: '#1F2937',
  muted: '#4B5563',
  border: '#E5E7EB',
  link: '#2F6BDC',
}

const CONTADORES: { key: Exclude<Situacao, 'outro'>; label: string; color: string }[] = [
  { key: 'emergencia', label: 'Emergência', color: '#DC2626' },
  { key: 'critico',    label: 'Crítico',    color: '#EA580C' },
  { key: 'alerta',     label: 'Alerta',     color: '#FBBF24' },
  { key: 'ideal',      label: 'Ideal',      color: '#16A249' },
]

const LEGENDA: { key: Exclude<Situacao, 'outro'>; label: string }[] = [
  { key: 'emergencia', label: 'Emergência' },
  { key: 'critico',    label: 'Crítico' },
  { key: 'alerta',     label: 'Alerta' },
  { key: 'ideal',      label: 'Ideal' },
]

const PAGE_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap');
@keyframes estoque-spin { to { transform: rotate(360deg); } }
@keyframes estoque-skeleton { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }
.estoque-btn { outline: none; }
.estoque-btn:focus-visible { outline: 3px solid #1F2937; outline-offset: 2px; }
.estoque-btn-light:focus-visible { outline: 3px solid #FFFFFF; outline-offset: 2px; }
.estoque-total { transition: filter .15s, box-shadow .15s; }
.estoque-total:hover { filter: brightness(1.06); box-shadow: 0 4px 12px rgba(37,99,235,.28); }
.estoque-counter { transition: border-color .15s, box-shadow .15s; }
.estoque-counter:hover { box-shadow: 0 2px 6px rgba(16,24,40,.08); }
.estoque-k5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 900px) { .estoque-k5 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.estoque-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
@media (max-width: 1279px) { .estoque-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 639px) { .estoque-grid { grid-template-columns: minmax(0, 1fr); } }
.estoque-refresh:hover:not(:disabled) { background: #F3F5F8 !important; }
.estoque-convocar { transition: filter .15s; }
.estoque-convocar:hover { filter: brightness(.94); }
@media (prefers-reduced-motion: reduce) {
  .estoque-anim, .estoque-anim * { animation: none !important; transition: none !important; }
}
`

// ─── componente ────────────────────────────────────────────────────────────

export default function CaptacaoEstoquePage() {
  const [itens, setItens] = useState<EstoqueItem[]>([])
  const [total, setTotal] = useState(0)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>(null)
  const [legendaAberta, setLegendaAberta] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [convocando, setConvocando] = useState<EstoqueItem | null>(null)
  const [historicoKey, setHistoricoKey] = useState(0)
  const podeEditarFaixas = useMemo(() => canEditEstoqueParams(), [])
  const [faixasAbertas, setFaixasAbertas] = useState(false)
  const [faixasDirty, setFaixasDirty] = useState(false)
  const [confirmarDescarte, setConfirmarDescarte] = useState(false)
  const [mensagensAbertas, setMensagensAbertas] = useState(false)
  const [totaisAbertos, setTotaisAbertos] = useState(false)

  const fecharFaixas = useCallback(() => {
    setFaixasAbertas(false)
    setFaixasDirty(false)
    setConfirmarDescarte(false)
  }, [])

  const onFaixasDirty = useCallback((dirty: boolean) => {
    setFaixasDirty(dirty)
    if (!dirty) setConfirmarDescarte(false)
  }, [])

  const pedirFecharFaixas = useCallback(() => {
    if (faixasDirty) setConfirmarDescarte(true)
    else fecharFaixas()
  }, [faixasDirty, fecharFaixas])

  // Aviso de sucesso some sozinho (o usuário também pode fechar antes).
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 6000)
    return () => clearTimeout(t)
  }, [aviso])

  const onConvocado = useCallback(({ totalDestinatarios: n }: { totalDestinatarios: number }) => {
    setAviso(n === 1 ? '1 mensagem agendada' : `${n.toLocaleString('pt-BR')} mensagens agendadas`)
    setHistoricoKey((k) => k + 1)
  }, [])

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const res = await estoqueService.getEstoque(force)
      setItens(sortItens(res.itens.map((i) => ({
        ...i,
        quantidade: Number(i.quantidade),
        minimo: i.minimo != null ? Number(i.minimo) : null,
        ideal:  i.ideal  != null ? Number(i.ideal)  : null,
      }))))
      setTotal(Number(res.total))
      setAtualizadoEm(res.atualizadoEm)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar estoque')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { load() }, [load])


  /** Críticos + emergência, do mais escasso para o mais abastecido. */
  const criticos = useMemo(
    () => itens
      .filter((i) => matchFiltro(parseSituacao(i.situacao), 'emergencia+critico'))
      .sort((a, b) => Number(a.quantidade) - Number(b.quantidade)),
    [itens],
  )

  const contagens = useMemo(() => {
    const acc: Record<Situacao, number> = { emergencia: 0, critico: 0, alerta: 0, ideal: 0, outro: 0 }
    for (const i of itens) acc[parseSituacao(i.situacao)]++
    return acc
  }, [itens])

  const itensFiltrados = useMemo(
    () => itens.filter((i) => matchFiltro(parseSituacao(i.situacao), filtro)),
    [itens, filtro],
  )

  const atualizadoFmt = atualizadoEm
    ? new Date(atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : null

  const tituloLista = filtro ? FILTRO_TITULO[filtro] : 'Por tipo sanguíneo'
  const busy = refreshing || loading

  // ── cabeçalho (ações à direita do PageHeader padrão) ──
  const headerActions = (
    <div className="estoque-anim" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontFamily: "'Manrope', sans-serif" }}>
      {atualizadoFmt && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: COLOR.muted, fontWeight: 500 }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: '#22C55E', display: 'inline-block', flexShrink: 0 }} />
          Atualizado às {atualizadoFmt}
        </span>
      )}
      <button
        type="button"
        className="estoque-btn estoque-refresh"
        onClick={() => load(true)}
        disabled={busy}
        aria-busy={refreshing}
        style={{
          height: 40,
          padding: '0 16px',
          border: '1px solid #D5D9E0',
          borderRadius: 10,
          background: '#fff',
          cursor: busy ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 14,
          fontWeight: 600,
          color: COLOR.ink,
          fontFamily: 'inherit',
          opacity: busy ? 0.6 : 1,
        }}
      >
        <RefreshCw size={15} aria-hidden="true" style={{ animation: refreshing ? 'estoque-spin 1s linear infinite' : 'none' }} />
        {refreshing ? 'Atualizando…' : 'Atualizar'}
      </button>
      {podeEditarFaixas && (
        <button
          type="button"
          className="estoque-btn estoque-refresh"
          onClick={() => setFaixasAbertas(true)}
          aria-haspopup="dialog"
          style={{
            height: 44,
            padding: '0 18px',
            border: '1px solid #D5D9E0',
            borderRadius: 12,
            background: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 14,
            fontWeight: 600,
            color: COLOR.ink,
            fontFamily: 'inherit',
          }}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          Configurar faixas
        </button>
      )}
      {podeEditarFaixas && (
        <button
          type="button"
          className="estoque-btn estoque-refresh"
          onClick={() => setMensagensAbertas(true)}
          aria-haspopup="dialog"
          style={{
            height: 44,
            padding: '0 18px',
            border: '1px solid #D5D9E0',
            borderRadius: 12,
            background: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 14,
            fontWeight: 600,
            color: COLOR.ink,
            fontFamily: 'inherit',
          }}
        >
          <Megaphone size={15} aria-hidden="true" />
          Mensagens de WhatsApp
        </button>
      )}
    </div>
  )

  return (
    <>
      <style>{PAGE_CSS}</style>

      <CaptacaoShell
        title="Estoque sanguíneo"
        subtitle="Hemocomponentes disponíveis"
        actions={headerActions}
      >
        <div className="estoque-anim" style={{ fontFamily: "'Manrope', sans-serif", color: COLOR.ink, paddingTop: 8 }}>

          {/* ── banner de alerta ── */}
          {!loading && !error && criticos.length > 0 && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
                background: '#FFF1F0',
                border: '1px solid #FBC9C4',
                borderRadius: 14,
                padding: '16px 20px',
                marginBottom: 24,
                color: '#B42318',
              }}
            >
              <AlertTriangle size={22} color="#B42318" style={{ flexShrink: 0 }} aria-hidden="true" />
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: 16, fontWeight: 800, color: '#B42318' }}>
                  {criticos.length === 1
                    ? '1 tipo sanguíneo em nível crítico ou emergência'
                    : `${criticos.length} tipos sanguíneos em nível crítico ou emergência`}
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 500, color: '#B42318' }}>
                  {criticos.map((i) => `${fmtTipo(i.tipoSanguineo)} (${fmtNum(i.quantidade)})`).join(' · ')}
                </p>
              </div>
              <button
                type="button"
                className="estoque-btn"
                onClick={() => setFiltro('emergencia+critico')}
                aria-pressed={filtro === 'emergencia+critico'}
                style={{
                  height: 40,
                  background: '#fff',
                  borderRadius: 10,
                  padding: '0 16px',
                  color: '#B42318',
                  border: '1px solid #FBC9C4',
                  fontSize: 14,
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  whiteSpace: 'nowrap',
                }}
              >
                Ver críticos
              </button>
            </div>
          )}

          {/* ── erro ── */}
          {error && (
            <div
              role="alert"
              style={{
                display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12,
                background: '#FDECEA', border: '1px solid #B42318', borderRadius: 12,
                padding: '14px 18px', marginBottom: 24, color: '#9B1C13', fontSize: 14, fontWeight: 600,
              }}
            >
              <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0 }}>{error}</span>
              <button
                type="button"
                className="estoque-btn"
                onClick={() => load(itens.length > 0)}
                disabled={busy}
                style={{
                  height: 40, padding: '0 14px', border: '1px solid #B42318', borderRadius: 10,
                  background: '#fff', color: '#9B1C13', fontWeight: 700, fontSize: 13,
                  cursor: busy ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
                }}
              >
                Tentar novamente
              </button>
            </div>
          )}

          {/* ── skeleton ── */}
          {loading && !error && (
            <div aria-busy="true" aria-label="Carregando estoque">
              <div className="estoque-k5" style={{ marginBottom: 28 }}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} style={{ minHeight: 112, borderRadius: 14, background: '#E9EBF0', animation: 'estoque-skeleton 1.5s ease-in-out infinite' }} />
                ))}
              </div>
              <div className="estoque-grid">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} style={{ height: 380, borderRadius: 16, background: '#E9EBF0', animation: 'estoque-skeleton 1.5s ease-in-out infinite' }} />
                ))}
              </div>
            </div>
          )}

          {!loading && !error && (
            <>
              {/* ── summary strip ── */}
              <div className="estoque-k5" style={{ marginBottom: 28 }}>
                <button
                  type="button"
                  className="estoque-btn estoque-btn-light estoque-total"
                  aria-haspopup="dialog"
                  aria-label={`${Math.round(total).toLocaleString('pt-BR')} bolsas no total. Ver por tipo geral`}
                  onClick={() => setTotaisAbertos(true)}
                  style={{
                    minHeight: 112,
                    boxSizing: 'border-box',
                    background: 'linear-gradient(135deg,#2563EB,#5B8CF0)',
                    border: 'none',
                    borderRadius: 14,
                    padding: '16px 22px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    justifyContent: 'center',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <span style={{ fontSize: 52, fontWeight: 800, color: '#fff', lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
                    {Math.round(total).toLocaleString('pt-BR')}
                  </span>
                  <span aria-hidden="true" style={{ fontSize: 14, color: '#fff', fontWeight: 600, marginTop: 6 }}>bolsas no total</span>
                </button>

                {CONTADORES.map(({ key, label, color }) => {
                  const isActive = filtro === key
                  const n = contagens[key]
                  return (
                    <button
                      key={key}
                      type="button"
                      className="estoque-btn estoque-counter"
                      aria-pressed={isActive}
                      aria-label={`${label}: ${n} ${n === 1 ? 'tipo' : 'tipos'}. ${isActive ? 'Remover filtro' : 'Filtrar'}`}
                      onClick={() => setFiltro(isActive ? null : key)}
                      style={{
                        minHeight: 112,
                        boxSizing: 'border-box',
                        background: '#fff',
                        border: isActive ? '2px solid #0F1729' : '1px solid #E2E8F0',
                        // compensa a borda de 2px para o conteúdo não "pular"
                        padding: isActive ? '13px 17px' : '14px 18px',
                        borderRadius: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        justifyContent: 'center',
                        gap: 10,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      <span aria-hidden="true" style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: 44,
                        height: 44,
                        padding: '0 10px',
                        boxSizing: 'border-box',
                        borderRadius: 11,
                        background: color,
                        color: key === 'alerta' ? '#0F1729' : '#fff',
                        fontSize: 22,
                        fontWeight: 800,
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {n}
                      </span>
                      <span aria-hidden="true" style={{ fontSize: 14, color: '#334155', fontWeight: 700 }}>{label}</span>
                    </button>
                  )
                })}
              </div>

              {/* ── título + legenda ── */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: COLOR.ink }} aria-live="polite">
                    {tituloLista}
                  </h2>
                  {filtro && (
                    <button
                      type="button"
                      className="estoque-btn"
                      onClick={() => setFiltro(null)}
                      style={{
                        background: 'none', border: 'none', padding: '4px 2px', cursor: 'pointer',
                        color: COLOR.link, textDecoration: 'underline', fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                      }}
                    >
                      Limpar filtro
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5, color: COLOR.muted, fontWeight: 600 }}>
                  <span>Nível da gota</span>
                  {LEGENDA.map(({ key, label }) => (
                    <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <BloodDrop situacao={key} width={16} height={20} animated={false} decorative />
                      {label}
                    </span>
                  ))}
                  <button
                    type="button"
                    className="estoque-btn"
                    aria-expanded={legendaAberta}
                    aria-label="Legenda dos campos dos cards"
                    onClick={() => setLegendaAberta((v) => !v)}
                    title="O que significam os campos?"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      background: legendaAberta ? '#E8F0FE' : 'none',
                      border: legendaAberta ? '1px solid #BFCFFF' : '1px solid transparent',
                      borderRadius: 8, padding: '3px 8px', cursor: 'pointer',
                      color: legendaAberta ? '#1D4FBF' : COLOR.muted,
                      fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit',
                    }}
                  >
                    <Info size={13} aria-hidden="true" />
                    Legenda
                  </button>
                </div>
              </div>

              {/* ── painel legenda ── */}
              {legendaAberta && (
                <div
                  role="note"
                  aria-label="Legenda dos campos"
                  style={{
                    background: '#fff',
                    border: '1px solid #E5E7EB',
                    borderRadius: 14,
                    padding: '16px 20px',
                    marginBottom: 16,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: '12px 24px',
                  }}
                >
                  {([
                    { label: 'Nível da gota', desc: 'Representação visual da quantidade atual em relação aos limiares. Quanto mais cheia, melhor o estoque.' },
                    { label: 'Dias de cobertura', desc: 'Estimativa de quantos dias o estoque atual suporta a demanda, calculada pela view do Hemovida.' },
                    { label: 'Mínimo', desc: 'Quantidade mínima de bolsas abaixo da qual o estoque entra em situação de alerta ou crítico.' },
                    { label: 'Ideal', desc: 'Quantidade alvo de bolsas para manter o banco de sangue em situação confortável.' },
                    { label: 'Emergência', desc: 'Limiar crítico abaixo do qual o tipo está em emergência e requer convocação imediata de doadores.' },
                    { label: 'Crítico (faixa)', desc: 'Faixa de quantidade entre o mínimo crítico e o máximo crítico — estoque funcionando, mas sob risco.' },
                  ] as const).map(({ label, desc }) => (
                    <div key={label}>
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 800, color: COLOR.ink, marginBottom: 2 }}>{label}</span>
                      <span style={{ display: 'block', fontSize: 12, color: COLOR.muted, lineHeight: 1.5 }}>{desc}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* ── cards ── */}
              {itens.length === 0 ? (
                <div style={{ background: '#fff', border: `1px dashed #D5D9E0`, borderRadius: 16, padding: '32px 20px', textAlign: 'center' }}>
                  <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: COLOR.ink }}>Nenhum dado de estoque disponível</p>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: COLOR.muted }}>Tente atualizar para buscar os dados mais recentes do Hemovida.</p>
                </div>
              ) : itensFiltrados.length === 0 ? (
                <div style={{ background: '#fff', border: `1px dashed #D5D9E0`, borderRadius: 16, padding: '32px 20px', textAlign: 'center' }}>
                  <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: COLOR.ink }}>Nenhum tipo sanguíneo nesta situação</p>
                  <button
                    type="button"
                    className="estoque-btn"
                    onClick={() => setFiltro(null)}
                    style={{
                      marginTop: 6, background: 'none', border: 'none', padding: '4px 2px', cursor: 'pointer',
                      color: COLOR.link, textDecoration: 'underline', fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                    }}
                  >
                    Limpar filtro
                  </button>
                </div>
              ) : (
                <ul className="estoque-grid" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {itensFiltrados.map((item) => (
                    <EstoqueCard key={item.tipoSanguineo} item={item} onConvocar={() => setConvocando(item)} />
                  ))}
                </ul>
              )}
            </>
          )}

          <ConvocacoesHistorico refreshKey={historicoKey} />
        </div>
      </CaptacaoShell>

      {podeEditarFaixas && (
        <Dialog open={faixasAbertas} onOpenChange={(open) => { if (!open) pedirFecharFaixas() }}>
          <DialogContent className="w-[96vw] sm:w-full sm:max-w-[1040px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-5 custom-scrollbar">
            <DialogHeader>
              <DialogTitle className="font-black text-slate-800 leading-tight">Faixas de estoque por tipo sanguíneo</DialogTitle>
              <DialogDescription>
                Definem a situação (emergência, crítico, alerta, ideal) de cada tipo. Salve linha a linha; o estoque é recalculado em seguida.
              </DialogDescription>
            </DialogHeader>

            {faixasAbertas && <EstoqueParamsEditor onSaved={() => void load(true)} onDirtyChange={onFaixasDirty} />}

            <DialogFooter className="-mb-4 sm:-mb-6 pb-4 sm:pb-6 sm:items-center">
              {confirmarDescarte ? (
                <>
                  <p role="alert" className="text-sm font-semibold text-amber-900 sm:mr-auto">Há alterações não salvas. Descartar?</p>
                  <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" onClick={() => setConfirmarDescarte(false)}>
                    Continuar editando
                  </Button>
                  <Button type="button" className="min-h-[44px] sm:min-h-10 bg-red-700 text-white hover:bg-red-800" onClick={fecharFaixas}>
                    Descartar e fechar
                  </Button>
                </>
              ) : (
                <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" onClick={pedirFecharFaixas}>Fechar</Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {podeEditarFaixas && (
        <Dialog open={mensagensAbertas} onOpenChange={setMensagensAbertas}>
          <DialogContent className="w-[96vw] sm:w-full sm:max-w-[640px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-5 custom-scrollbar">
            <DialogHeader>
              <DialogTitle className="font-black text-slate-800 leading-tight">Mensagens de WhatsApp</DialogTitle>
              <DialogDescription>
                Textos enviados aos doadores por WhatsApp. Cada campo é salvo sozinho.
              </DialogDescription>
            </DialogHeader>

            {mensagensAbertas && <MensagemTemplateEditor />}

            <DialogFooter className="-mb-4 sm:-mb-6 pb-4 sm:pb-6 sm:items-center">
              <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" onClick={() => setMensagensAbertas(false)}>Fechar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={totaisAbertos} onOpenChange={setTotaisAbertos}>
        <DialogContent className="w-[96vw] sm:w-full sm:max-w-[560px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-5 custom-scrollbar">
          <DialogHeader>
            <DialogTitle className="font-black text-slate-800 leading-tight">Bolsas por tipo geral</DialogTitle>
            <DialogDescription>
              Total de bolsas de cada grupo sanguíneo (A, B, AB e O), somando o fator Rh positivo e negativo.
            </DialogDescription>
          </DialogHeader>
          <TotaisPorGrupo itens={itens} />
          <DialogFooter className="-mb-4 sm:-mb-6 pb-4 sm:pb-6 sm:items-center">
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-10" onClick={() => setTotaisAbertos(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {convocando && (
        <ConvocarDoadoresDialog
          open
          onClose={() => setConvocando(null)}
          tipoSanguineo={convocando.tipoSanguineo}
          situacao={convocando.situacao ?? ''}
          quantidadeEstoque={Number(convocando.quantidade)}
          onConvocado={onConvocado}
        />
      )}

      <div aria-live="polite" role="status" style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 60, maxWidth: 'calc(100vw - 32px)', fontFamily: "'Manrope', sans-serif" }}>
        {aviso && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10, background: '#11643A', color: '#fff',
            borderRadius: 12, padding: '12px 8px 12px 16px', boxShadow: '0 8px 24px rgba(16,24,40,.18)', fontSize: 14, fontWeight: 700,
          }}>
            <span>{aviso}</span>
            <button
              type="button"
              className="estoque-btn estoque-btn-light"
              aria-label="Fechar aviso"
              onClick={() => setAviso(null)}
              style={{ width: 44, height: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: 8 }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </>
  )
}

// ─── situação inline para hemocomponentes ─────────────────────────────────

const HEMO_SIT_DOT: Record<Situacao, string> = {
  emergencia: '#D92D20',
  critico: '#EA580C',
  alerta: '#FBBF24',
  ideal: '#22C55E',
  outro: '#9CA3AF',
}

// ─── card ──────────────────────────────────────────────────────────────────

function EstoqueCard({ item, onConvocar }: { item: EstoqueItem; onConvocar: () => void }) {
  const [aberto, setAberto] = useState(false)
  const headerId = useId()
  const sit = parseSituacao(item.situacao)
  const convocavel = isSituacaoConvocavel(item.situacao)
  const cfg = SITUACAO_CONFIG[sit]
  const grupo = item.grupoabo.trim()
  const negativo = item.fatorrh.trim().includes('-')
  const qtd = fmtNum(item.quantidade)
  const corTipo = corDoTipo(grupo)
  const temDetalhe = item.hemocomponentes && item.hemocomponentes.length > 1

  return (
    <li
      style={{
        background: '#fff',
        borderRadius: 16,
        border: `${sit === 'emergencia' ? 2 : 1}px solid ${sit === 'emergencia' ? '#B42318' : '#E2E8F0'}`,
        padding: sit === 'emergencia' ? 19 : 20,
        boxShadow: '0 1px 2px rgba(16,24,40,.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        minWidth: 0,
      }}
    >
      {/* a) tipo + badge */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{
          minWidth: 58,
          minHeight: 58,
          padding: '4px 8px',
          boxSizing: 'border-box',
          borderRadius: 14,
          background: corTipo.bg,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          lineHeight: 1,
        }}>
          <span style={{ color: corTipo.fg, fontSize: 24, fontWeight: 800 }}>{grupo}</span>
          <span aria-hidden="true" style={{ color: corTipo.fg, fontSize: 24, fontWeight: 800 }}>
            {negativo ? '−' : '+'}
          </span>
          <span className="sr-only">{negativo ? ' negativo' : ' positivo'}</span>
        </div>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          height: 28,
          padding: '0 12px',
          borderRadius: 999,
          background: cfg.bg,
          color: cfg.text,
          fontSize: 13,
          fontWeight: 700,
          whiteSpace: 'nowrap',
        }}>
          {cfg.label}
        </span>
      </div>

      {/* b) gota + quantidade */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <BloodDrop situacao={sit} width={84} height={105} />
        <div style={{ minWidth: 0 }}>
          <span style={{
            display: 'block',
            fontSize: qtd.length > 3 ? 38 : 46,
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: '-0.02em',
            fontVariantNumeric: 'tabular-nums',
            color: COLOR.ink,
          }}>
            {qtd}
          </span>
          <span style={{ display: 'block', marginTop: 4, fontSize: 14, color: '#334155', fontWeight: 600 }}>{item.quantidade === 1 ? 'bolsa' : 'bolsas'}</span>
        </div>
      </div>

      {/* c) cobertura em destaque */}
      {item.cobertura != null && (
        <div style={{
          background: sit === 'emergencia' ? '#FFF1F0' : sit === 'critico' ? '#FFF7F0' : sit === 'alerta' ? '#FEFCE8' : '#F0FDF4',
          border: `1px solid ${sit === 'emergencia' ? '#FBC9C4' : sit === 'critico' ? '#FED7AA' : sit === 'alerta' ? '#FDE68A' : '#BBF7D0'}`,
          borderRadius: 12,
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'baseline',
          gap: 8,
        }}>
          <span style={{
            fontSize: 26,
            fontWeight: 800,
            fontVariantNumeric: 'tabular-nums',
            color: sit === 'emergencia' ? '#B42318' : sit === 'critico' ? '#EA580C' : sit === 'alerta' ? '#A8530A' : '#15803D',
          }}>
            {(Number(item.cobertura) % 1 === 0 ? String(Math.round(Number(item.cobertura))) : Number(item.cobertura).toFixed(1)).replace('.', ',')}
          </span>
          <span style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>{Number(item.cobertura) === 1 ? 'dia' : 'dias'} de cobertura</span>
        </div>
      )}

      {/* d) mínimo / ideal + limiares */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {([['Mínimo', item.minimo], ['Ideal', item.ideal]] as const).map(([rotulo, valor]) => (
          <div key={rotulo} style={{ background: '#F1F5F9', borderRadius: 10, padding: '10px 12px' }}>
            <span style={{ display: 'block', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.05em', color: '#475569', fontWeight: 700 }}>
              {rotulo}
            </span>
            <span style={{ display: 'block', marginTop: 2, fontSize: 20, fontWeight: 800, color: COLOR.ink, fontVariantNumeric: 'tabular-nums' }}>
              {fmtNum(valor)}
            </span>
          </div>
        ))}
        {item.limiarEmergencia != null && Number(item.limiarEmergencia) > 0 && (
          <div style={{ background: '#FFF1F0', borderRadius: 10, padding: '10px 12px' }}>
            <span style={{ display: 'block', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.05em', color: '#B42318', fontWeight: 700 }}>Emergência</span>
            <span style={{ display: 'block', marginTop: 2, fontSize: 20, fontWeight: 800, color: '#B42318', fontVariantNumeric: 'tabular-nums' }}>{fmtNum(item.limiarEmergencia)}</span>
          </div>
        )}
        {item.criticoMin != null && item.criticoMax != null && Number(item.criticoMax) > 0 && (
          <div style={{ background: '#FFF7F0', borderRadius: 10, padding: '10px 12px' }}>
            <span style={{ display: 'block', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.05em', color: '#C2410C', fontWeight: 700 }}>Crítico</span>
            <span style={{ display: 'block', marginTop: 2, fontSize: 20, fontWeight: 800, color: '#C2410C', fontVariantNumeric: 'tabular-nums' }}>{fmtNum(item.criticoMin)}–{fmtNum(item.criticoMax)}</span>
          </div>
        )}
      </div>

      {/* d) breakdown por hemocomponente */}
      {temDetalhe && (
        <div>
          <button
            type="button"
            id={headerId}
            className="estoque-btn"
            aria-expanded={aberto}
            onClick={() => setAberto((v) => !v)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#F3F5F8',
              border: 'none',
              borderRadius: aberto ? '10px 10px 0 0' : 10,
              padding: '8px 11px',
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 700,
              color: '#5B6475',
              textTransform: 'uppercase',
              letterSpacing: '.06em',
              fontFamily: 'inherit',
            }}
          >
            <span>Por hemocomponente</span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              style={{ transition: 'transform .2s', transform: aberto ? 'rotate(180deg)' : 'rotate(0deg)' }}
            />
          </button>
          {aberto && (
            <ul
              role="list"
              aria-labelledby={headerId}
              style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                background: '#F3F5F8',
                borderRadius: '0 0 10px 10px',
                overflow: 'hidden',
              }}
            >
              {item.hemocomponentes.map((h, i) => {
                const hSit = parseSituacao(h.situacao)
                return (
                  <li
                    key={i}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '7px 11px',
                      borderTop: '1px solid #E5E7EB',
                      fontSize: 13,
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: 8, height: 8, borderRadius: '50%',
                          background: HEMO_SIT_DOT[hSit],
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: COLOR.ink, fontWeight: 500 }}
                        title={h.nome}
                      >
                        {h.nome}
                      </span>
                    </span>
                    <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: COLOR.ink, flexShrink: 0 }}>
                      {fmtNum(h.quantidade)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {/* e) convocação de doadores (só crítico/emergência) */}
      {convocavel && (
        <button
          type="button"
          className="estoque-btn estoque-convocar"
          onClick={onConvocar}
          aria-haspopup="dialog"
          aria-label={`Chamar doadores para ${fmtTipo(item.tipoSanguineo)}`}
          style={{
            marginTop: 'auto',
            minHeight: 44,
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            borderRadius: 10,
            fontSize: 14,
            fontWeight: 800,
            fontFamily: 'inherit',
            cursor: 'pointer',
            ...(sit === 'emergencia'
              ? { background: '#B42318', color: '#FFFFFF', border: '1px solid #B42318' }
              : { background: '#FFF7F0', color: '#9A3412', border: '1px solid #FED7AA' }),
          }}
        >
          <Megaphone size={16} aria-hidden="true" />
          Chamar doadores
        </button>
      )}
    </li>
  )
}

// ─── totais por tipo geral (grupo ABO) ────────────────────────────────────
const nBolsas = (n: number) => Math.round(n).toLocaleString('pt-BR')

function TotaisPorGrupo({ itens }: { itens: EstoqueItem[] }) {
  const linhas = useMemo(() => totaisPorGrupo(itens), [itens])
  const geral = linhas.reduce((s, l) => s + l.total, 0)
  return (
    <div style={{ fontFamily: "'Manrope', sans-serif" }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {linhas.map(({ grupo, positivo, negativo, total }) => {
          const cor = GRUPO_ABO_COLORS[grupo]
          return (
            <li
              key={grupo}
              style={{ display: 'flex', alignItems: 'center', gap: 14, border: '1px solid #E2E8F0', borderRadius: 14, padding: '12px 16px', background: '#fff' }}
            >
              <span
                aria-hidden="true"
                style={{ minWidth: 52, height: 52, borderRadius: 12, background: cor.bg, color: cor.fg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800 }}
              >
                {grupo === '?' ? '—' : grupo}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#334155' }}>{grupo === '?' ? 'Outros' : `Tipo ${grupo}`}</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#64748B', fontVariantNumeric: 'tabular-nums' }}>
                  Rh+ {nBolsas(positivo)} · Rh− {nBolsas(negativo)}
                </span>
              </div>
              <span style={{ fontSize: 28, fontWeight: 800, color: '#0F1729', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {nBolsas(total)}
                <span style={{ fontSize: 13, fontWeight: 600, color: '#64748B', marginLeft: 6, letterSpacing: 0 }}>{Math.round(total) === 1 ? 'bolsa' : 'bolsas'}</span>
              </span>
            </li>
          )
        })}
      </ul>
      <p style={{ margin: '14px 4px 0', fontSize: 14, fontWeight: 800, color: '#0F1729', display: 'flex', justifyContent: 'space-between' }}>
        <span>Total geral</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{nBolsas(geral)} bolsas</span>
      </p>
    </div>
  )
}
