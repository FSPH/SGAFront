import { useState, useEffect, useCallback } from 'react'
import { CaptacaoShell } from '@/components/captacao/CaptacaoShell'
import { estoqueService } from '@/services/estoqueService'
import type { EstoqueItem } from '@/services/estoqueService'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { RefreshCw } from 'lucide-react'

// Cores por grupo ABO/Rh (mesmo padrão do painel de doadores)
function tipoStyle(tipo: string): string {
  if (!tipo) return 'bg-slate-100 text-slate-700'
  if (tipo.startsWith('O'))  return tipo.includes('-') ? 'bg-red-700 text-white' : 'bg-red-500 text-white'
  if (tipo.startsWith('AB')) return tipo.includes('-') ? 'bg-purple-700 text-white' : 'bg-purple-500 text-white'
  if (tipo.startsWith('A'))  return tipo.includes('-') ? 'bg-blue-700 text-white' : 'bg-blue-500 text-white'
  if (tipo.startsWith('B'))  return tipo.includes('-') ? 'bg-green-700 text-white' : 'bg-green-500 text-white'
  return 'bg-slate-200 text-slate-800'
}

// Nível visual usando situacao da view (ou fallback por quantidade)
function nivelEstoque(situacao: string | null, qtd: number): { label: string; cls: string } {
  const s = (situacao ?? '').toLowerCase()
  if (s.includes('criti') || s.includes('emerg') || qtd === 0)
    return { label: situacao ?? 'Crítico', cls: 'bg-red-100 text-red-800 border border-red-300' }
  if (s.includes('alert') || s.includes('baixo'))
    return { label: situacao ?? 'Baixo', cls: 'bg-orange-100 text-orange-800 border border-orange-300' }
  if (s.includes('regular') || s.includes('aten'))
    return { label: situacao ?? 'Regular', cls: 'bg-yellow-100 text-yellow-800 border border-yellow-300' }
  if (s.includes('adequ') || s.includes('ideal') || s.includes('ok') || s.includes('norm'))
    return { label: situacao ?? 'Adequado', cls: 'bg-green-100 text-green-800 border border-green-300' }
  // fallback por quantidade
  if (qtd === 0) return { label: 'Crítico',  cls: 'bg-red-100 text-red-800 border border-red-300' }
  if (qtd <= 5)  return { label: 'Baixo',    cls: 'bg-orange-100 text-orange-800 border border-orange-300' }
  if (qtd <= 15) return { label: 'Regular',  cls: 'bg-yellow-100 text-yellow-800 border border-yellow-300' }
  return { label: situacao ?? 'Adequado', cls: 'bg-green-100 text-green-800 border border-green-300' }
}

// Ordem de exibição: O, A, B, AB; depois - antes de +
const TIPO_ORDER = ['O-','O+','A-','A+','B-','B+','AB-','AB+']
function sortItens(itens: EstoqueItem[]): EstoqueItem[] {
  return [...itens].sort((a, b) => {
    const ia = TIPO_ORDER.indexOf(a.tipoSanguineo)
    const ib = TIPO_ORDER.indexOf(b.tipoSanguineo)
    if (ia === -1 && ib === -1) return a.tipoSanguineo.localeCompare(b.tipoSanguineo)
    if (ia === -1) return 1
    if (ib === -1) return -1
    return ia - ib
  })
}

export default function CaptacaoEstoquePage() {
  const [itens, setItens] = useState<EstoqueItem[]>([])
  const [total, setTotal] = useState(0)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const res = await estoqueService.getEstoque(force)
      setItens(sortItens(res.itens))
      setTotal(res.total)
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

  return (
    <CaptacaoShell
      title="Estoque sanguíneo"
      subtitle="Hemocomponentes disponíveis (Hemovida / fsph_cms)."
      actions={
        <div className="flex items-center gap-3">
          {atualizadoFmt && (
            <span className="text-xs text-muted-foreground">Atualizado às {atualizadoFmt}</span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => load(true)}
            disabled={refreshing || loading}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          {error}
        </div>
      ) : itens.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum dado de estoque disponível.</p>
      ) : (
        <>
          {/* Total geral */}
          <div className="mb-5 flex items-center gap-2">
            <span className="rounded-full bg-accent px-3 py-1 text-[13px] font-extrabold text-secondary-foreground">
              {total} {total === 1 ? 'unidade' : 'unidades'} no total
            </span>
          </div>

          {/* Cards por tipo sanguíneo */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {itens.map((item) => {
                  const nivel = nivelEstoque(item.situacao, item.quantidade)
              return (
                <div
                  key={item.tipoSanguineo}
                  className="flex flex-col gap-3 rounded-xl border bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold ${tipoStyle(item.tipoSanguineo)}`}
                    >
                      {item.tipoSanguineo}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${nivel.cls}`}>
                      {nivel.label}
                    </span>
                  </div>

                  <div>
                    <p className="text-3xl font-black tabular-nums text-foreground">
                      {item.quantidade}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.quantidade === 1 ? 'hemocomponente' : 'hemocomponentes'}
                    </p>
                  </div>

                  {(item.minimo != null || item.ideal != null) && (
                    <div className="flex gap-3 text-[11px] text-muted-foreground">
                      {item.minimo != null && <span>Mín: <strong>{item.minimo}</strong></span>}
                      {item.ideal != null  && <span>Ideal: <strong>{item.ideal}</strong></span>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </CaptacaoShell>
  )
}
