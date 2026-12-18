import type { EstoqueParam, ParamPatch } from '@/services/estoqueService'

const fmtTipo = (tipo: string): string => tipo.replace(/-/g, '−')

export type ParamField = keyof ParamPatch

export const PARAM_COLUMNS: ReadonlyArray<{ field: ParamField; label: string; integer: boolean; max: number }> = [
  { field: 'estoque_min',         label: 'Mínimo',      integer: true,  max: 32767 },
  { field: 'estoque_emergencia',  label: 'Emergência',  integer: false, max: 9999.99 },
  { field: 'estoque_critico_min', label: 'Crítico mín', integer: false, max: 9999.99 },
  { field: 'estoque_critico_max', label: 'Crítico máx', integer: false, max: 9999.99 },
  { field: 'estoque_alerta_min',  label: 'Alerta mín',  integer: false, max: 9999.99 },
  { field: 'estoque_alerta_max',  label: 'Alerta máx',  integer: false, max: 9999.99 },
  { field: 'estoque_ideal',       label: 'Ideal',       integer: false, max: 9999.99 },
]

/** Espelho de validateParamOrder do back (SGABack/src/modules/captacao/domain/estoqueParams.ts). */
const ORDER: ReadonlyArray<ParamField> = [
  'estoque_emergencia', 'estoque_critico_min', 'estoque_critico_max',
  'estoque_alerta_min', 'estoque_alerta_max', 'estoque_ideal',
]

export const LABEL: Record<ParamField, string> = Object.fromEntries(
  PARAM_COLUMNS.map((c) => [c.field, c.label]),
) as Record<ParamField, string>

export type RowValues = Record<ParamField, string>

export function normalizarRh(raw: string): string {
  const v = raw.trim().toLowerCase()
  if (v === 'p' || v === '+' || v.startsWith('pos')) return '+'
  if (v === 'n' || v === '-' || v.startsWith('neg')) return '-'
  return raw.trim()
}

export const tipoDoParam = (p: Pick<EstoqueParam, 'grupoabo' | 'fatorrh'>): string =>
  `${p.grupoabo.trim()}${normalizarRh(p.fatorrh)}`

export const labelTipo = (p: Pick<EstoqueParam, 'grupoabo' | 'fatorrh'>): string => fmtTipo(tipoDoParam(p))

const TIPO_ORDER = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

export function ordenarParams(params: EstoqueParam[]): EstoqueParam[] {
  const idx = (p: EstoqueParam) => {
    const i = TIPO_ORDER.indexOf(tipoDoParam(p).toUpperCase())
    return i === -1 ? TIPO_ORDER.length : i
  }
  return [...params].sort((a, b) => idx(a) - idx(b))
}

export const toRowValues = (p: EstoqueParam): RowValues =>
  Object.fromEntries(PARAM_COLUMNS.map(({ field }) => [field, String(p[field])])) as RowValues

/** Erros por campo (só os campos com problema aparecem). Ordem violada marca os dois lados do par. */
export function validarLinha(v: RowValues): Partial<Record<ParamField, string>> {
  const erros: Partial<Record<ParamField, string>> = {}
  const nums: Partial<Record<ParamField, number>> = {}
  for (const { field, label, integer, max } of PARAM_COLUMNS) {
    const raw = v[field].trim()
    if (raw === '') { erros[field] = `${label}: obrigatório`; continue }
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0) { erros[field] = `${label}: informe um número maior ou igual a 0`; continue }
    if (n > max) { erros[field] = `${label}: máximo ${max.toLocaleString('pt-BR')}`; continue }
    if (integer && !Number.isInteger(n)) { erros[field] = `${label}: use um número inteiro`; continue }
    nums[field] = n
  }
  for (let i = 1; i < ORDER.length; i++) {
    const prev = ORDER[i - 1]
    const cur = ORDER[i]
    const a = nums[prev]
    const b = nums[cur]
    if (a == null || b == null || a <= b) continue
    const msg = `${LABEL[prev]} (${fmtValor(a)}) deve ser menor ou igual a ${LABEL[cur]} (${fmtValor(b)})`
    erros[prev] ??= msg
    erros[cur] ??= msg
  }
  return erros
}

/** Só os campos alterados em relação ao original, já como número. */
export function diffLinha(original: EstoqueParam, v: RowValues): ParamPatch {
  const patch: ParamPatch = {}
  for (const { field } of PARAM_COLUMNS) {
    const n = Number(v[field])
    if (v[field].trim() !== '' && n !== original[field]) patch[field] = n
  }
  return patch
}

export const fmtValor = (n: number): string => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** Troca os nomes de coluna da mensagem do back ("estoque_alerta_min (3) deve...") pelos rótulos da tela. */
export function humanizarErroServidor(msg: string): string {
  return PARAM_COLUMNS.reduce((acc, { field, label }) => acc.split(field).join(label), msg)
}
