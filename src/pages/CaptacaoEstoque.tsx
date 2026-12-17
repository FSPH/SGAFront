import { useState, useEffect, useCallback, useMemo } from 'react'
import { CaptacaoShell } from '@/components/captacao/CaptacaoShell'
import { estoqueService } from '@/services/estoqueService'
import type { EstoqueItem } from '@/services/estoqueService'
import { RefreshCw, AlertTriangle } from 'lucide-react'

// ─── situação ──────────────────────────────────────────────────────────────

type Situacao = 'emergencia' | 'critico' | 'alerta' | 'ideal' | 'outro'

const SITUACAO_CONFIG: Record<Situacao, { label: string; bg: string; text: string; border: string }> = {
  emergencia: { label: 'Emergência', bg: '#FDECEA', text: '#9B1C13', border: '#B42318' },
  critico:    { label: 'Crítico',    bg: '#FDECEA', text: '#9B1C13', border: '#E4E6EB' },
  alerta:     { label: 'Alerta',     bg: '#FEF3D6', text: '#8A4B00', border: '#E4E6EB' },
  ideal:      { label: 'Ideal',      bg: '#DDF4E4', text: '#11643A', border: '#E4E6EB' },
  outro:      { label: 'Outro',      bg: '#F4F5F7', text: '#374151', border: '#E4E6EB' },
}

const SITUACAO_ORDER: Situacao[] = ['emergencia', 'critico', 'alerta', 'ideal', 'outro']

function parseSituacao(s: string | null): Situacao {
  const v = (s ?? '').toLowerCase()
  if (v.includes('emerg'))               return 'emergencia'
  if (v.includes('criti') || v === '0')  return 'critico'
  if (v.includes('alert') || v.includes('baixo')) return 'alerta'
  if (v.includes('ideal') || v.includes('adequ') || v.includes('ok') || v.includes('norm')) return 'ideal'
  return 'outro'
}

// ─── ordenação ─────────────────────────────────────────────────────────────

const TIPO_ORDER = ['O-','O+','A-','A+','B-','B+','AB-','AB+']

function sortItens(itens: EstoqueItem[]): EstoqueItem[] {
  return [...itens].sort((a, b) => {
    const sa = SITUACAO_ORDER.indexOf(parseSituacao(a.situacao))
    const sb = SITUACAO_ORDER.indexOf(parseSituacao(b.situacao))
    if (sa !== sb) return sa - sb
    const ia = TIPO_ORDER.indexOf(a.tipoSanguineo)
    const ib = TIPO_ORDER.indexOf(b.tipoSanguineo)
    if (ia === -1 && ib === -1) return a.tipoSanguineo.localeCompare(b.tipoSanguineo)
    if (ia === -1) return 1
    if (ib === -1) return -1
    return ia - ib
  })
}

// ─── formatação ────────────────────────────────────────────────────────────

function fmtNum(v: number | null): string {
  if (v == null) return '—'
  const n = Number(v)
  if (isNaN(n)) return '—'
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '')
}

// ─── componente ────────────────────────────────────────────────────────────

export default function CaptacaoEstoquePage() {
  const [itens, setItens] = useState<EstoqueItem[]>([])
  const [total, setTotal] = useState(0)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [filtro, setFiltro] = useState<Situacao | null>(null)

  const criticos = useMemo(
    () => itens.filter((i) => { const s = parseSituacao(i.situacao); return s === 'emergencia' || s === 'critico' }),
    [itens]
  )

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

  const atualizadoFmt = atualizadoEm
    ? new Date(atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : null

  const itensFiltrados = filtro ? itens.filter((i) => parseSituacao(i.situacao) === filtro) : itens

  // contagens por situação
  const contagens = SITUACAO_ORDER.reduce<Record<Situacao, number>>((acc, s) => {
    acc[s] = itens.filter((i) => parseSituacao(i.situacao) === s).length
    return acc
  }, { emergencia: 0, critico: 0, alerta: 0, ideal: 0, outro: 0 })

  const CONTADORES: { key: Situacao; label: string; countBg: string; countText: string }[] = [
    { key: 'emergencia', label: 'Emergência', countBg: '#B42318', countText: '#fff' },
    { key: 'critico',    label: 'Crítico',    countBg: '#9B1C13', countText: '#fff' },
    { key: 'alerta',     label: 'Alerta',     countBg: '#8A4B00', countText: '#fff' },
    { key: 'ideal',      label: 'Ideal',      countBg: '#11643A', countText: '#fff' },
  ]

  const headerActions = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {atualizadoFmt && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#4B5563', fontWeight: 500 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22C55E', display: 'inline-block', flexShrink: 0 }} />
          Atualizado às {atualizadoFmt}
        </span>
      )}
      <button
        onClick={() => load(true)}
        disabled={refreshing || loading}
        style={{
          height: 44,
          padding: '0 18px',
          border: '1px solid #D5D9E0',
          borderRadius: 12,
          background: '#fff',
          cursor: (refreshing || loading) ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 14,
          fontWeight: 600,
          color: '#1F2430',
          fontFamily: 'inherit',
          opacity: (refreshing || loading) ? 0.6 : 1,
          outline: 'none',
        }}
        onFocus={(e) => { e.currentTarget.style.outline = '3px solid #1F2430'; e.currentTarget.style.outlineOffset = '2px' }}
        onBlur={(e) => { e.currentTarget.style.outline = 'none' }}
      >
        <RefreshCw size={15} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
        Atualizar
      </button>
    </div>
  )

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap');
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }
      `}</style>

      <CaptacaoShell
        title="Estoque sanguíneo"
        subtitle="Hemocomponentes disponíveis (Hemovida / fsph_cms)"
        actions={headerActions}
      >
        <div style={{ fontFamily: "'Manrope', sans-serif" }}>

          {/* ── banner de alerta ── */}
          {!loading && !error && criticos.length > 0 && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                background: criticos.some(i => parseSituacao(i.situacao) === 'emergencia') ? '#B42318' : '#7F1D1D',
                borderRadius: 14,
                padding: '14px 20px',
                marginBottom: 24,
                color: '#fff',
                fontFamily: "'Manrope', sans-serif",
              }}
            >
              <AlertTriangle size={20} style={{ flexShrink: 0 }} aria-hidden="true" />
              <div style={{ flex: 1 }}>
                <strong style={{ fontSize: 14, fontWeight: 800 }}>
                  {criticos.length === 1
                    ? `Estoque ${criticos[0].tipoSanguineo} está ${SITUACAO_CONFIG[parseSituacao(criticos[0].situacao) as Situacao]?.label ?? 'crítico'}`
                    : `${criticos.length} tipos sanguíneos em nível crítico ou emergência`}
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: 12, opacity: 0.85 }}>
                  {criticos.map(i => `${i.tipoSanguineo} (${Number(i.quantidade)})`).join(' · ')}
                </p>
              </div>
              <button
                onClick={() => setFiltro(
                  criticos.some(i => parseSituacao(i.situacao) === 'emergencia') ? 'emergencia' : 'critico'
                )}
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  border: '1px solid rgba(255,255,255,0.4)',
                  borderRadius: 8,
                  padding: '6px 12px',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 700,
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
            <div style={{ background: '#FDECEA', border: '1px solid #B42318', borderRadius: 12, padding: '14px 18px', marginBottom: 24, color: '#9B1C13', fontSize: 14, fontWeight: 500 }}>
              {error}
            </div>
          )}

          {/* ── skeleton ── */}
          {loading && !error && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 16 }}>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} style={{ height: 200, borderRadius: 18, background: '#E9EBF0', animation: 'pulse 1.5s ease-in-out infinite' }} />
              ))}
            </div>
          )}

          {!loading && !error && (
            <>
              {/* ── summary strip ── */}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 28 }}>
                {/* total */}
                <div style={{
                  background: '#1F2430',
                  borderRadius: 16,
                  padding: '14px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  minWidth: 120,
                }}>
                  <span style={{ fontSize: 52, fontWeight: 800, color: '#fff', lineHeight: 1, letterSpacing: '-0.03em' }}>
                    {Math.round(total)}
                  </span>
                  <span style={{ fontSize: 12, color: '#9CA3AF', fontWeight: 500, marginTop: 4 }}>unidades no total</span>
                </div>

                {/* contadores de situação */}
                {CONTADORES.map(({ key, label, countBg, countText }) => {
                  const isActive = filtro === key
                  return (
                    <button
                      key={key}
                      aria-pressed={isActive}
                      onClick={() => setFiltro(isActive ? null : key)}
                      style={{
                        background: '#fff',
                        border: isActive ? '2px solid #1F2430' : '1px solid #E4E6EB',
                        borderRadius: 16,
                        padding: '14px 20px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        minWidth: 110,
                        outline: 'none',
                        transition: 'border-color 0.15s, box-shadow 0.15s',
                      }}
                      onFocus={(e) => { e.currentTarget.style.outline = '3px solid #1F2430'; e.currentTarget.style.outlineOffset = '2px' }}
                      onBlur={(e) => { e.currentTarget.style.outline = 'none' }}
                    >
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: countBg,
                        color: countText,
                        borderRadius: 8,
                        padding: '2px 8px',
                        fontSize: 22,
                        fontWeight: 800,
                        lineHeight: 1.3,
                        minWidth: 32,
                      }}>
                        {contagens[key]}
                      </span>
                      <span style={{ fontSize: 12, color: '#6B7280', fontWeight: 600, marginTop: 6 }}>{label}</span>
                    </button>
                  )
                })}
              </div>

              {/* ── cards ── */}
              {itensFiltrados.length === 0 ? (
                <p style={{ fontSize: 14, color: '#6B7280' }}>Nenhum item para o filtro selecionado.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 16 }}>
                  {itensFiltrados.map((item) => {
                    const sit = parseSituacao(item.situacao)
                    const cfg = SITUACAO_CONFIG[sit]
                    const grupo = item.grupoabo.trim()
                    const rh = item.fatorrh.trim().includes('-') ? '−' : '+'

                    return (
                      <div
                        key={item.tipoSanguineo}
                        style={{
                          background: '#fff',
                          border: `1px solid ${sit === 'emergencia' ? '#B42318' : '#E4E6EB'}`,
                          borderRadius: 18,
                          padding: 20,
                          boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 0,
                        }}
                      >
                        {/* topo: bloco tipo + badge */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
                          <div style={{
                            width: 64, height: 56,
                            background: '#1F2430',
                            borderRadius: 14,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 1,
                            padding: '0 10px',
                          }}>
                            <span style={{ color: '#fff', fontWeight: 800, fontSize: grupo.length > 1 ? 17 : 22, lineHeight: 1 }}>{grupo}</span>
                            <span style={{
                              color: rh === '+' ? '#4ADE80' : '#F87171',
                              fontWeight: 900,
                              fontSize: 22,
                              lineHeight: 1,
                              marginTop: -2,
                            }}>{rh}</span>
                          </div>
                          <span style={{
                            background: cfg.bg,
                            color: cfg.text,
                            borderRadius: 20,
                            padding: '4px 10px',
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: '0.01em',
                          }}>
                            {cfg.label}
                          </span>
                        </div>

                        {/* quantidade */}
                        <div style={{ marginBottom: 16 }}>
                          <span style={{ fontSize: 48, fontWeight: 800, letterSpacing: '-0.03em', color: '#1F2430', lineHeight: 1 }}>
                            {fmtNum(item.quantidade)}
                          </span>
                          <p style={{ margin: '4px 0 0', fontSize: 12, color: '#9CA3AF', fontWeight: 500 }}>hemocomponentes</p>
                        </div>

                        {/* mínimo / ideal */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          <div style={{ background: '#F4F5F7', borderRadius: 10, padding: '8px 12px' }}>
                            <p style={{ margin: 0, fontSize: 10, color: '#9CA3AF', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Mínimo</p>
                            <p style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 700, color: '#1F2430' }}>{fmtNum(item.minimo)}</p>
                          </div>
                          <div style={{ background: '#F4F5F7', borderRadius: 10, padding: '8px 12px' }}>
                            <p style={{ margin: 0, fontSize: 10, color: '#9CA3AF', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ideal</p>
                            <p style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 700, color: '#1F2430' }}>{fmtNum(item.ideal)}</p>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </CaptacaoShell>
    </>
  )
}
