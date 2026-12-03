import type React from 'react';
import { Activity, BellRing, Clock, Pause } from 'lucide-react';

export const STATUS_STYLE: Record<string, { chip: string; icon: React.ElementType }> = {
  waiting: { chip: 'bg-slate-100 text-slate-700 border-slate-200', icon: Clock },
  called: { chip: 'bg-orange-50 text-orange-800 border-orange-200', icon: BellRing },
  in_service: { chip: 'bg-green-50 text-green-800 border-green-200', icon: Activity },
  paused: { chip: 'bg-amber-50 text-amber-800 border-amber-200', icon: Pause },
};

/** Texto do tempo de espera (contraste AA sobre branco: amber-800 / red-700); o destaque não depende só de cor (negrito + ícone + texto sr-only). */
export const WAIT_STYLE: Record<'normal' | 'warn' | 'critical', string> = {
  normal: 'text-slate-600',
  warn: 'text-amber-800 font-bold',
  critical: 'text-red-700 font-bold',
};

export function statusStyle(status: string) {
  return STATUS_STYLE[status] ?? STATUS_STYLE.waiting;
}

/** Cor do ponto e do selo de cada situação (protótipo: cinza, azul, verde, âmbar). */
export const STATUS_DOT: Record<string, { dot: string; chip: string }> = {
  waiting: { dot: 'bg-slate-500', chip: 'bg-slate-100 text-slate-700' },
  called: { dot: 'bg-primary', chip: 'bg-accent text-secondary-foreground' },
  in_service: { dot: 'bg-green-600', chip: 'bg-green-100 text-green-800' },
  paused: { dot: 'bg-amber-600', chip: 'bg-amber-100 text-amber-800' },
};
