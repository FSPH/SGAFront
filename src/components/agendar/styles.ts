import { cn } from "@/lib/utils";
import { fieldCls } from "@/components/captacao/fieldStyles";

/** Estilos da página pública (identidade do protótipo: azul, botões em pílula, slate-600+ para contraste AA). A cor e os cantos do agendamento incorporado vêm das variáveis CSS --pub-color e --pub-radius. */
export const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

/** Campo com alvo de toque de 44px e 16px no mobile (evita o zoom automático do iOS). */
export const inputCls = cn(fieldCls, "min-h-[44px] sm:min-h-[44px] text-base sm:text-sm");

export const labelCls = "block text-sm font-bold text-slate-700 mb-1";

export const primaryBtn = cn(
  "inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-[var(--pub-color,#2563EB)] text-white text-sm font-bold rounded-[var(--pub-radius,999px)] shadow-sm",
  "hover:brightness-95 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none",
  focusRing,
);

export const secondaryBtn = cn(
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white text-slate-700 text-sm font-bold rounded-[var(--pub-radius,999px)] border border-slate-300",
  "hover:bg-slate-50 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none",
  focusRing,
);

export const dangerBtn = cn(
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white text-red-700 text-sm font-bold rounded-[var(--pub-radius,999px)] border border-red-300",
  "hover:bg-red-50 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none",
  focusRing,
);

export const cardCls = "bg-white rounded-[var(--pub-card-radius,16px)] border border-border";
