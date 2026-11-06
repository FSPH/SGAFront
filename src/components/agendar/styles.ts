import { cn } from "@/lib/utils";
import { fieldCls } from "@/components/captacao/fieldStyles";

/** Estilos da página pública (mesmos tokens da Captação: emerald/teal, slate-600+ para contraste AA). */
export const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

/** Campo com alvo de toque de 44px e 16px no mobile (evita o zoom automático do iOS). */
export const inputCls = cn(fieldCls, "min-h-[44px] sm:min-h-[44px] text-base sm:text-sm");

export const labelCls = "block text-sm font-bold text-slate-700 mb-1";

export const primaryBtn = cn(
  "inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-gradient-to-r from-emerald-700 to-teal-700 text-white text-sm font-black rounded-xl shadow-sm",
  "hover:-translate-y-0.5 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none",
  focusRing,
);

export const secondaryBtn = cn(
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white text-slate-700 text-sm font-bold rounded-xl border border-slate-300",
  "hover:bg-slate-50 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none",
  focusRing,
);

export const dangerBtn = cn(
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white text-red-700 text-sm font-bold rounded-xl border border-red-300",
  "hover:bg-red-50 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none",
  focusRing,
);

export const cardCls = "bg-white/80 backdrop-blur-md rounded-2xl border border-slate-200/70 shadow-sm";
