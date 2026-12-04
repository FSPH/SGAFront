import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { ICON_NAME_RE } from "@/utils/priorityTypes";

interface PriorityIconProps {
  /** Nome do ícone Lucide do tipo (null = usa o emoji). */
  icon?: string | null;
  emoji?: string | null;
  className?: string;
}

/** Ícone do tipo de prioridade: o ícone Lucide escolhido no cadastro; sem ele (ou enquanto carrega), o emoji. Decorativo. */
export function PriorityIcon({ icon, emoji, className = "size-5" }: PriorityIconProps) {
  const fallback = emoji ? <span aria-hidden="true">{emoji}</span> : null;
  if (!icon || !ICON_NAME_RE.test(icon)) return fallback;
  return <DynamicIcon name={icon as IconName} aria-hidden="true" className={className} fallback={() => fallback} />;
}
