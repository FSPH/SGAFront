import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { estoqueParamsService, ESTOQUE_PARAM_FIELDS } from '@/services/estoqueParamsService'
import type { EstoqueParamDto, EstoqueParamField, EstoqueParamUpdate } from '@/services/estoqueParamsService'

// ─── configuração ──────────────────────────────────────────────────────────

const LABEL: Record<EstoqueParamField, string> = {
  estoque_min: 'Mín',
  estoque_emergencia: 'Emergência',
  estoque_critico_min: 'Crítico mín',
  estoque_critico_max: 'Crítico máx',
  estoque_alerta_min: 'Alerta mín',
  estoque_alerta_max: 'Alerta máx',
  estoque_ideal: 'Ideal',
}

/** Ordem obrigatória das faixas (espelha `validateParamOrder` do backend). `estoque_min` fica fora da cadeia. */
const ORDER: readonly EstoqueParamField[] = [
  'estoque_emergencia',
  'estoque_critico_min',
  'estoque_critico_max',
  'estoque_alerta_min',
  'estoque_alerta_max',
  'estoque_ideal',
]

/** Ordem de exibição das linhas: A, AB, B, O e, em cada grupo, positivo antes do negativo. */
const GRUPO_ORDER = ['A', 'AB', 'B', 'O']

type Draft = Record<EstoqueParamField, string>

function isNegativo(fatorrh: string): boolean {
  const v = fatorrh.trim().toUpperCase()
  return v.includes('-') || v === 'N' || v.startsWith('NEG')
}

function tipoLabel(p: EstoqueParamDto): string {
  return `${p.grupoabo.trim()}${isNegativo(p.fatorrh) ? '−' : '+'}`
}

function sortParams(list: EstoqueParamDto[]): EstoqueParamDto[] {
  const idx = (g: string) => {
    const i = GRUPO_ORDER.indexOf(g.trim().toUpperCase())
    return i === -1 ? GRUPO_ORDER.length : i
  }
  return [...list].sort(
    (a, b) => idx(a.grupoabo) - idx(b.grupoabo) || Number(isNegativo(a.fatorrh)) - Number(isNegativo(b.fatorrh)),
  )
}

function toDraft(p: EstoqueParamDto): Draft {
  return Object.fromEntries(ESTOQUE_PARAM_FIELDS.map((f) => [f, String(p[f] ?? '')])) as Draft
}

function parse(v: string): number | null {
  if (v.trim() === '') return null
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

interface RowValidation {
  invalid: Set<EstoqueParamField>
  messages: string[]
}

function validateRow(d: Draft): RowValidation {
  const invalid = new Set<EstoqueParamField>()
  const messages: string[] = []
  for (const f of ESTOQUE_PARAM_FIELDS) {
    if (parse(d[f]) === null) {
      invalid.add(f)
      messages.push(`${LABEL[f]}: informe um número maior ou igual a 0`)
    }
  }
  for (let i = 1; i < ORDER.length; i++) {
    const prev = ORDER[i - 1]
    const cur = ORDER[i]
    const a = parse(d[prev])
    const b = parse(d[cur])
    if (a !== null && b !== null && a > b) {
      invalid.add(prev)
      invalid.add(cur)
      messages.push(`${LABEL[prev]} (${a}) deve ser menor ou igual a ${LABEL[cur]} (${b})`)
    }
  }
  return { invalid, messages }
}

/** Campos alterados em relação ao valor salvo (só os válidos entram no PATCH). */
function diffRow(base: EstoqueParamDto, d: Draft): EstoqueParamUpdate {
  const out: EstoqueParamUpdate = {}
  for (const f of ESTOQUE_PARAM_FIELDS) {
    const n = parse(d[f])
    if (n !== null && n !== Number(base[f])) out[f] = n
  }
  return out
}

// ─── componente ────────────────────────────────────────────────────────────

interface EstoqueParamsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Chamado após salvar com sucesso pelo menos uma linha (a página refaz o fetch do estoque). */
  onSaved: () => void
}

export function EstoqueParamsModal({ open, onOpenChange, onSaved }: EstoqueParamsModalProps) {
  const [params, setParams] = useState<EstoqueParamDto[]>([])
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})
  // começa em true para não piscar o estado vazio antes do primeiro fetch
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  /** Alguma linha foi salva nesta abertura (mesmo que outras tenham falhado). */
  const [savedSome, setSavedSome] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const list = sortParams(await estoqueParamsService.getParams())
      setParams(list)
      setDrafts(Object.fromEntries(list.map((p) => [p.id_param, toDraft(p)])))
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Erro ao carregar os parâmetros')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const validations = useMemo(
    () => Object.fromEntries(params.map((p) => [p.id_param, validateRow(drafts[p.id_param] ?? toDraft(p))])) as Record<number, RowValidation>,
    [params, drafts],
  )

  const dirtyIds = useMemo(
    () => params.filter((p) => drafts[p.id_param] && ESTOQUE_PARAM_FIELDS.some((f) => drafts[p.id_param][f] !== String(p[f]))).map((p) => p.id_param),
    [params, drafts],
  )

  const invalidCount = useMemo(
    () => params.filter((p) => validations[p.id_param]?.messages.length).length,
    [params, validations],
  )

  const canSave = dirtyIds.length > 0 && invalidCount === 0 && !saving && !loading

  const setField = (id: number, f: EstoqueParamField, v: string) => {
    setConfirmDiscard(false)
    setSaveError(null)
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], [f]: v } }))
  }

  const finish = (saved: boolean) => {
    // zera o estado da sessão de edição para a próxima abertura começar limpa
    setSaveError(null)
    setConfirmDiscard(false)
    setSavedSome(false)
    setLoading(true)
    if (saved) onSaved()
    onOpenChange(false)
  }

  const requestClose = () => {
    if (saving) return
    if (dirtyIds.length > 0 && !confirmDiscard) {
      setConfirmDiscard(true)
      return
    }
    finish(savedSome)
  }

  const handleSave = async () => {
    if (!canSave) return
    setSaving(true)
    setSaveError(null)
    const falhas: string[] = []
    let algumOk = savedSome
    const atualizados = new Map<number, EstoqueParamDto>()

    for (const id of dirtyIds) {
      const base = params.find((p) => p.id_param === id)
      if (!base) continue
      const body = diffRow(base, drafts[id])
      if (Object.keys(body).length === 0) continue
      try {
        const res = await estoqueParamsService.patchParam(id, body)
        atualizados.set(id, res)
        algumOk = true
      } catch (e) {
        falhas.push(`${tipoLabel(base)}: ${e instanceof Error ? e.message : 'erro ao salvar'}`)
      }
    }

    // Linhas salvas viram a nova base; as que falharam mantêm o rascunho para nova tentativa.
    if (atualizados.size > 0) {
      setParams((prev) => prev.map((p) => atualizados.get(p.id_param) ?? p))
      setDrafts((prev) => {
        const next = { ...prev }
        for (const [id, dto] of atualizados) next[id] = toDraft(dto)
        return next
      })
    }
    setSavedSome(algumOk)
    setSaving(false)

    if (falhas.length === 0) {
      finish(true)
    } else {
      setSaveError(
        `${falhas.length === 1 ? 'Não foi possível salvar 1 tipo' : `Não foi possível salvar ${falhas.length} tipos`}. ${falhas.join(' · ')}`,
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) requestClose() }}>
      <DialogContent
        className="sm:max-w-5xl gap-6"
        onInteractOutside={(e) => { if (saving || dirtyIds.length > 0) e.preventDefault() }}
      >
        <DialogHeader className="pr-10">
          <DialogTitle className="text-lg font-extrabold">Parâmetros de estoque</DialogTitle>
          <DialogDescription>
            Limiares em número de bolsas por tipo sanguíneo. As faixas precisam seguir a ordem:
            Emergência ≤ Crítico mín ≤ Crítico máx ≤ Alerta mín ≤ Alerta máx ≤ Ideal.
          </DialogDescription>
        </DialogHeader>

        {loadError ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-700 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{loadError}</span>
            <Button variant="outline" size="sm" onClick={() => void load()}>Tentar novamente</Button>
          </div>
        ) : loading ? (
          <div aria-busy="true" aria-label="Carregando parâmetros" className="flex flex-col gap-2">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}
          </div>
        ) : params.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-5 py-8 text-center">
            <p className="text-[15px] font-bold">Nenhum parâmetro cadastrado</p>
            <p className="mt-1 text-sm text-muted-foreground">A tabela de parâmetros do Hemovida não retornou linhas.</p>
          </div>
        ) : (
          <form
            id="estoque-params-form"
            onSubmit={(e) => { e.preventDefault(); void handleSave() }}
            noValidate
          >
            <Table containerClassName="rounded-xl border border-slate-200">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col" className="sticky left-0 z-10 bg-background">Tipo</TableHead>
                  {ESTOQUE_PARAM_FIELDS.map((f) => (
                    <TableHead key={f} scope="col" className="text-right">{LABEL[f]}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {params.map((p) => {
                  const v = validations[p.id_param]
                  const draft = drafts[p.id_param]
                  const dirty = dirtyIds.includes(p.id_param)
                  const tipo = tipoLabel(p)
                  const msgId = `estoque-param-msg-${p.id_param}`
                  const hasError = v.messages.length > 0
                  return [
                    <TableRow
                      key={p.id_param}
                      className={hasError ? 'border-b-0 bg-red-50 hover:bg-red-50' : dirty ? 'bg-blue-50 hover:bg-blue-50' : undefined}
                    >
                      <TableHead scope="row" className={`sticky left-0 z-10 text-left normal-case tracking-normal ${hasError ? 'bg-red-50' : dirty ? 'bg-blue-50' : 'bg-background'}`}>
                        <span className="inline-flex min-w-11 items-center justify-center rounded-lg bg-[#E8F0FE] px-2 py-1 text-[15px] font-extrabold text-[#1D4FBF]">
                          {tipo}
                        </span>
                        {dirty && <span className="sr-only"> (alterado)</span>}
                      </TableHead>
                      {ESTOQUE_PARAM_FIELDS.map((f) => {
                        const invalid = v.invalid.has(f)
                        return (
                          <TableCell key={f} className="px-1.5 py-2">
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              value={draft[f]}
                              onChange={(e) => setField(p.id_param, f, e.target.value)}
                              disabled={saving}
                              aria-label={`${LABEL[f]} — ${tipo}`}
                              aria-invalid={invalid || undefined}
                              aria-describedby={hasError ? msgId : undefined}
                              className="h-11 w-24 text-right tabular-nums"
                            />
                          </TableCell>
                        )
                      })}
                    </TableRow>,
                    hasError && (
                      <TableRow key={`${p.id_param}-msg`} className="bg-red-50 hover:bg-red-50">
                        <TableCell colSpan={ESTOQUE_PARAM_FIELDS.length + 1} className="whitespace-normal pt-0 pb-2.5">
                          <p id={msgId} className="flex items-start gap-1.5 text-xs font-semibold text-red-800">
                            <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                            {v.messages.join(' · ')}
                          </p>
                        </TableCell>
                      </TableRow>
                    ),
                  ]
                })}
              </TableBody>
            </Table>
          </form>
        )}

        {saveError && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-700 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{saveError}</span>
          </div>
        )}

        <DialogFooter className="items-center">
          {confirmDiscard ? (
            <>
              <p role="status" className="mr-auto text-sm font-semibold text-amber-800">
                Há alterações não salvas. Descartar?
              </p>
              <Button variant="outline" onClick={() => setConfirmDiscard(false)}>Continuar editando</Button>
              <Button variant="destructive" onClick={() => finish(savedSome)}>Descartar alterações</Button>
            </>
          ) : (
            <>
              <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
                {invalidCount > 0
                  ? `${invalidCount} ${invalidCount === 1 ? 'linha precisa' : 'linhas precisam'} de correção`
                  : dirtyIds.length > 0
                    ? `${dirtyIds.length} ${dirtyIds.length === 1 ? 'tipo alterado' : 'tipos alterados'}`
                    : 'Nenhuma alteração'}
              </p>
              <Button variant="outline" onClick={requestClose} disabled={saving}>Cancelar</Button>
              <Button type="submit" form="estoque-params-form" loading={saving} disabled={!canSave}>
                {saving ? 'Salvando…' : 'Salvar alterações'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
