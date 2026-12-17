import { useEffect, useId, useState } from 'react'

export type BloodDropSituacao = 'emergencia' | 'critico' | 'alerta' | 'ideal' | 'outro'

const DROP_PATH = 'M40 4C40 4 10 40 10 64C10 81.7 23.4 96 40 96C56.6 96 70 81.7 70 64C70 40 40 4 40 4Z'
const WAVE_PATH = 'M-40 5q10-6 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0V120H-40Z'

/** translateY do grupo de líquido: quanto maior, mais vazia a gota. */
const NIVEL_Y: Record<BloodDropSituacao, number> = {
  emergencia: 80,
  critico: 66,
  alerta: 46,
  ideal: 24,
  outro: 46,
}

const CONTORNO: Record<BloodDropSituacao, string> = {
  emergencia: '#B42318',
  critico: '#E3A09A',
  alerta: '#E6C07B',
  ideal: '#8CCFA6',
  outro: '#C4C9D2',
}

const ROTULO: Record<BloodDropSituacao, string> = {
  emergencia: 'Emergência',
  critico: 'Crítico',
  alerta: 'Alerta',
  ideal: 'Ideal',
  outro: 'Outro',
}

/** Estilos globais das gotas; escopados pela classe `.blood-drop` para não vazar para a página. */
const BLOOD_DROP_CSS = `
@keyframes blood-drop-wave { from { transform: translateX(0); } to { transform: translateX(40px); } }
@keyframes blood-drop-pulse {
  0%, 100% { filter: drop-shadow(0 0 0px rgba(217,45,32,.6)); }
  50% { filter: drop-shadow(0 0 8px rgba(217,45,32,.6)); }
}
.blood-drop .bd-wave-back { animation: blood-drop-wave 5.2s linear infinite reverse; }
.blood-drop .bd-wave-front { animation: blood-drop-wave 3.2s linear infinite; }
.blood-drop.bd-pulse { animation: blood-drop-pulse 1.8s ease-in-out infinite; overflow: visible; }
.blood-drop .bd-liquid { transition: transform 1.4s cubic-bezier(.2,.8,.2,1); }
@media (prefers-reduced-motion: reduce) {
  .blood-drop, .blood-drop * { animation: none !important; transition: none !important; }
}
`

interface BloodDropProps {
  situacao: BloodDropSituacao
  width?: number
  height?: number
  /** false = gota estática (legenda): sem ondas, sem subida e sem pulso. */
  animated?: boolean
  /** true = puramente decorativa (o texto ao lado já informa a situação). */
  decorative?: boolean
}

export function BloodDrop({ situacao, width = 80, height = 100, animated = true, decorative = false }: BloodDropProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const clipId = `bd-clip-${uid}`
  const gradId = `bd-grad-${uid}`

  // Ao montar, o líquido começa no fundo (Y=100) e sobe até o nível.
  const [risen, setRisen] = useState(!animated)
  useEffect(() => {
    if (!animated) return
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setRisen(true))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [animated])

  const y = risen ? NIVEL_Y[situacao] : 100
  const pulse = animated && situacao === 'emergencia'
  const a11y = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img', 'aria-label': `Nível do estoque: ${ROTULO[situacao]}` }

  return (
    <>
      {animated && <style>{BLOOD_DROP_CSS}</style>}
      <svg
        viewBox="0 0 80 100"
        width={width}
        height={height}
        className={`blood-drop${pulse ? ' bd-pulse' : ''}`}
        style={{ flexShrink: 0, display: 'block' }}
        focusable="false"
        {...a11y}
      >
        <defs>
          <clipPath id={clipId}>
            <path d={DROP_PATH} />
          </clipPath>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EF4B52" />
            <stop offset="100%" stopColor="#A4161A" />
          </linearGradient>
        </defs>

        <path d={DROP_PATH} fill="#F1F3F7" />

        <g clipPath={`url(#${clipId})`}>
          <g className="bd-liquid" style={{ transform: `translateY(${y}px)` }}>
            <path className={animated ? 'bd-wave-back' : undefined} d={WAVE_PATH} fill="#EF4B52" opacity={0.5} />
            <path className={animated ? 'bd-wave-front' : undefined} d={WAVE_PATH} fill={`url(#${gradId})`} />
          </g>
        </g>

        <path d={DROP_PATH} fill="none" stroke={CONTORNO[situacao]} strokeWidth={3} />
        <path d="M22 60C22 52 26 45 31 38" fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" opacity={0.75} />
      </svg>
    </>
  )
}
