/** Situação do estoque sanguíneo: rótulos e cores únicos para a página de estoque e a convocação de doadores. */
import type { BloodDropSituacao } from './BloodDrop'

export type Situacao = BloodDropSituacao

/** Badge da situação (contraste AA: texto sobre o fundo do próprio badge). */
export const SITUACAO_CONFIG: Record<Situacao, { label: string; bg: string; text: string }> = {
  emergencia: { label: 'Emergência', bg: '#B42318', text: '#FFFFFF' },
  critico:    { label: 'Crítico',    bg: '#FDECEA', text: '#9B1C13' },
  alerta:     { label: 'Alerta',     bg: '#FEF3D6', text: '#8A4B00' },
  ideal:      { label: 'Ideal',      bg: '#DDF4E4', text: '#11643A' },
  outro:      { label: 'Outro',      bg: '#F3F5F8', text: '#374151' },
}

export function parseSituacao(s: string | null): Situacao {
  const v = (s ?? '').toLowerCase()
  if (v.includes('emerg'))               return 'emergencia'
  if (v.includes('criti') || v === '0')  return 'critico'
  if (v.includes('alert') || v.includes('baixo')) return 'alerta'
  if (v.includes('ideal') || v.includes('adequ') || v.includes('ok') || v.includes('norm')) return 'ideal'
  return 'outro'
}

/** Situações em que a convocação de doadores é oferecida. */
export const isSituacaoConvocavel = (s: string | null): boolean => {
  const sit = parseSituacao(s)
  return sit === 'emergencia' || sit === 'critico'
}

/** "O-" → "O−" (U+2212) para exibição. */
export function fmtTipo(tipo: string): string {
  return tipo.replace(/-/g, '−')
}
