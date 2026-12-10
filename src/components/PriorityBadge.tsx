import { PriorityIcon } from "@/components/PriorityIcon";
import { priorityLabel } from "@/utils/ticketPrint";

/** Campos de prioridade que Display/Operador recebem do backend. */
export interface PriorityBadgeTicket {
  is_priority?: number | null;
  priority_type?: string | null;
  priority_name?: string | null;
  priority_emoji?: string | null;
  priority_icon?: string | null;
}

interface PriorityBadgeProps {
  ticket: PriorityBadgeTicket;
  /** `lg`: legível a distância (painel de chamada); `sm`: listas compactas. */
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_STYLE: Record<NonNullable<PriorityBadgeProps["size"]>, string> = {
  sm: "text-[10px] px-1.5 py-0.5",
  md: "text-xs px-2 py-0.5",
  lg: "text-[clamp(14px,1.6vw,26px)] px-3 py-1",
};

/**
 * Selo único do tipo de prioridade (emoji + nome). Senha normal: não renderiza nada.
 * O significado vem do texto (não só da cor); o emoji é decorativo.
 */
export function PriorityBadge({ ticket, size = "md", className = "" }: PriorityBadgeProps) {
  const label = priorityLabel({
    isPriority: ticket.is_priority === 1,
    priorityType: ticket.priority_type ?? null,
    priorityName: ticket.priority_name,
  });
  if (!label) return null;
  return (
    <span
      data-testid="priority-badge"
      className={`inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 text-amber-800 font-black uppercase tracking-tight max-w-full ${SIZE_STYLE[size]} ${className}`}
    >
      {(ticket.priority_icon || ticket.priority_emoji) && <PriorityIcon icon={ticket.priority_icon} emoji={ticket.priority_emoji} className="size-[1.1em]" />}
      <span className="truncate">{label}</span>
    </span>
  );
}
