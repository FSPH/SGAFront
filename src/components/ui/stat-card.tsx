import { cn } from "@/lib/utils"

interface StatCardProps {
  label: string
  value: React.ReactNode
  note?: React.ReactNode
  /** Destaque vermelho (ex.: maior espera acima da meta). */
  alert?: boolean
}

/** KPI do protótipo: rótulo, valor grande e nota. */
function StatCard({ label, value, note, alert }: StatCardProps) {
  return (
    <div
      data-slot="stat-card"
      data-alert={alert ? "true" : undefined}
      className={cn("flex flex-col gap-1.5 rounded-[14px] border p-3.5", alert ? "border-red-200 bg-red-50" : "border-border bg-card")}
    >
      <span className="text-[12.5px] font-bold text-muted-foreground">{label}</span>
      <span className={cn("text-[26px] font-extrabold leading-none", alert ? "text-red-700" : "text-foreground")}>{value}</span>
      {note !== undefined && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  )
}

export { StatCard }
