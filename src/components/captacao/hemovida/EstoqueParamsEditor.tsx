import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Lock, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError } from '@/lib/apiClient'
import { cn } from '@/lib/utils'
import { estoqueService } from '@/services/estoqueService'
import type { EstoqueParam } from '@/services/estoqueService'
import { errorMessage } from '../captacaoLogic'
import {
  PARAM_COLUMNS, diffLinha, humanizarErroServidor, labelTipo, ordenarParams, toRowValues, validarLinha,
} from './estoqueParamsLogic'
import type { ParamField, RowValues } from './estoqueParamsLogic'

interface Props {
  onSaved?: (param: EstoqueParam) => void
  onDirtyChange?: (dirty: boolean) => void
}

const fmtHora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Edição das faixas de estoque por tipo sanguíneo: cada linha é salva sozinha (PATCH só dos campos alterados). */
export const EstoqueParamsEditor: React.FC<Props> = ({ onSaved, onDirtyChange }) => {
  const [params, setParams] = useState<EstoqueParam[]>([])
  const [values, setValues] = useState<Record<number, RowValues>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Record<number, boolean>>({})
  const [rowError, setRowError] = useState<Record<number, string>>({})
  const [savedAt, setSavedAt] = useState<Record<number, Date>>({})
  const [readOnlyMsg, setReadOnlyMsg] = useState<string | null>(null)
  const [anuncio, setAnuncio] = useState('')

  const carregar = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const lista = ordenarParams(await estoqueService.getParams())
      setParams(lista)
      setValues(Object.fromEntries(lista.map((p) => [p.id_param, toRowValues(p)])))
    } catch (e) {
      setLoadError(errorMessage(e, 'Não foi possível carregar as faixas de estoque.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void carregar() }, [carregar])

  const linhas = useMemo(() => params.map((p) => {
    const v = values[p.id_param] ?? toRowValues(p)
    const erros = validarLinha(v)
    const patch = diffLinha(p, v)
    return { p, v, erros, patch, dirty: Object.keys(patch).length > 0, valida: Object.keys(erros).length === 0 }
  }), [params, values])

  const algumDirty = linhas.some((l) => l.dirty)
  useEffect(() => { onDirtyChange?.(algumDirty) }, [algumDirty, onDirtyChange])

  const limparErro = (id: number) => setRowError((prev) => {
    if (!(id in prev)) return prev
    const next = { ...prev }
    delete next[id]
    return next
  })

  const alterar = (id: number, field: ParamField, valor: string) => {
    setValues((prev) => ({ ...prev, [id]: { ...prev[id], [field]: valor } }))
    limparErro(id)
  }

  const desfazer = (p: EstoqueParam) => {
    setValues((prev) => ({ ...prev, [p.id_param]: toRowValues(p) }))
    limparErro(p.id_param)
  }

  const salvar = async (linha: (typeof linhas)[number]) => {
    const { p, patch, dirty, valida } = linha
    if (!dirty || !valida || saving[p.id_param] || readOnlyMsg) return
    setSaving((s) => ({ ...s, [p.id_param]: true }))
    try {
      const atualizado = await estoqueService.patchParam(p.id_param, patch)
      setParams((prev) => prev.map((x) => (x.id_param === p.id_param ? atualizado : x)))
      setValues((prev) => ({ ...prev, [p.id_param]: toRowValues(atualizado) }))
      setSavedAt((s) => ({ ...s, [p.id_param]: new Date() }))
      setAnuncio(`Faixas de ${labelTipo(p)} salvas`)
      onSaved?.(atualizado)
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setReadOnlyMsg(e.message || 'Você não pode alterar estes parâmetros.')
      } else {
        setRowError((s) => ({ ...s, [p.id_param]: humanizarErroServidor(errorMessage(e, 'Não foi possível salvar.')) }))
      }
    } finally {
      setSaving((s) => ({ ...s, [p.id_param]: false }))
    }
  }

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Carregando faixas de estoque" className="space-y-2">
        {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}
      </div>
    )
  }

  if (loadError) {
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
        <p>{loadError}</p>
        <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void carregar()}>Tentar de novo</Button>
      </div>
    )
  }

  if (params.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
        <p className="font-bold text-slate-800">Nenhuma faixa cadastrada</p>
        <p className="mt-1 text-sm text-slate-600">Os parâmetros por tipo sanguíneo não foram encontrados no Hemovida.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        A ordem precisa ser: Emergência ≤ Crítico mín ≤ Crítico máx ≤ Alerta mín ≤ Alerta máx ≤ Ideal.
        O Mínimo é independente e aceita só números inteiros.
      </p>

      {readOnlyMsg && (
        <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{readOnlyMsg}</span>
        </div>
      )}

      <Table aria-label="Faixas de estoque por tipo sanguíneo">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Tipo</TableHead>
            {PARAM_COLUMNS.map((c) => (
              <TableHead key={c.field} scope="col" className="text-right whitespace-nowrap">{c.label}</TableHead>
            ))}
            <TableHead scope="col" className="text-right"><span className="sr-only">Ações</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((linha) => {
            const { p, v, erros, dirty, valida } = linha
            const id = p.id_param
            const tipo = labelTipo(p)
            const statusId = `estoque-param-status-${id}`
            const mensagens = [...new Set(Object.values(erros))]
            const erroServidor = rowError[id]
            const salvo = savedAt[id]
            const emAndamento = !!saving[id]
            const temStatus = mensagens.length > 0 || !!erroServidor || (!!salvo && !dirty)
            return (
              <React.Fragment key={id}>
                <TableRow className={cn(temStatus && 'border-b-0', dirty && 'bg-amber-50/40')}>
                  <TableHead scope="row" className="font-black text-slate-800 text-base whitespace-nowrap">{tipo}</TableHead>
                  {PARAM_COLUMNS.map((c) => {
                    const alterado = v[c.field].trim() !== '' && Number(v[c.field]) !== p[c.field]
                    const invalido = !!erros[c.field]
                    return (
                      <TableCell key={c.field} className="px-1.5 py-2">
                        <Input
                          type="number"
                          inputMode="decimal"
                          step={c.integer ? 1 : 0.01}
                          min={0}
                          max={c.max}
                          value={v[c.field]}
                          disabled={!!readOnlyMsg || emAndamento}
                          aria-label={`${c.label} de ${tipo}`}
                          aria-invalid={invalido || undefined}
                          aria-describedby={temStatus ? statusId : undefined}
                          onChange={(e) => alterar(id, c.field, e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void salvar(linha) } }}
                          className={cn(
                            'h-10 w-[5.5rem] px-2 text-right tabular-nums',
                            alterado && !invalido && 'border-amber-400 bg-amber-50',
                          )}
                        />
                      </TableCell>
                    )
                  })}
                  <TableCell className="py-2 pl-2">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Desfazer alterações de ${tipo}`}
                        title="Desfazer"
                        disabled={!dirty || emAndamento || !!readOnlyMsg}
                        onClick={() => desfazer(p)}
                      >
                        <RotateCcw />
                      </Button>
                      <Button
                        type="button"
                        aria-label={`Salvar faixas de ${tipo}`}
                        loading={emAndamento}
                        disabled={!dirty || !valida || !!readOnlyMsg}
                        onClick={() => void salvar(linha)}
                      >
                        Salvar
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                {temStatus && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={PARAM_COLUMNS.length + 2} className="pt-0 pb-3">
                      <div id={statusId}>
                        {mensagens.length > 0 ? (
                          <ul className="space-y-0.5 text-xs font-semibold text-red-700">
                            {mensagens.map((m) => <li key={m}>{m}</li>)}
                          </ul>
                        ) : erroServidor ? (
                          <p role="alert" className="text-xs font-semibold text-red-700">{erroServidor}</p>
                        ) : salvo ? (
                          <p className="flex items-center gap-1 text-xs font-semibold text-green-800">
                            <Check className="size-3.5" aria-hidden="true" />
                            Atualizado em {fmtHora(salvo)}
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            )
          })}
        </TableBody>
      </Table>

      <p role="status" aria-live="polite" className="sr-only">{anuncio}</p>
    </div>
  )
}
