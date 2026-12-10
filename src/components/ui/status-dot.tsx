import { cn } from "@/lib/utils"

export type StatusTone = "ok" | "perto" | "acima" | "livre" | "pausa" | "fech"

const TONE: Record<StatusTone, string> = {
  ok: "bg-success",
  perto: "bg-warning",
  acima: "bg-destructive",
  livre: "bg-primary",
  pausa: "bg-warning",
  fech: "bg-slate-400",
}

/** Bolinha de status do protótipo (verde/âmbar/vermelho/azul/cinza). Decorativa: o texto ao lado carrega o significado. */
function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return <span aria-hidden="true" data-tone={tone} className={cn("inline-block size-2.5 shrink-0 rounded-full", TONE[tone], className)} />
}

export { StatusDot }
