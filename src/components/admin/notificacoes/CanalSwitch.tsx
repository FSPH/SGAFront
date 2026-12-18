import React, { useRef } from "react";
import { Mail, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotifChannel } from "@/shared/notificacoesInternas";

const OPTIONS: { value: NotifChannel; label: string; icon: React.ReactNode }[] = [
  { value: "email", label: "E-mail", icon: <Mail className="size-4" aria-hidden="true" /> },
  { value: "whatsapp", label: "WhatsApp", icon: <MessageCircle className="size-4" aria-hidden="true" /> },
];

interface Props { value: NotifChannel; onChange: (channel: NotifChannel) => void }

/** Seletor de canal (radiogroup com setas do teclado). As abas de cada canal ficam logo abaixo. */
export const CanalSwitch: React.FC<Props> = ({ value, onChange }) => {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const move = (e: React.KeyboardEvent, index: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (delta === 0) return;
    e.preventDefault();
    const next = OPTIONS[(index + delta + OPTIONS.length) % OPTIONS.length];
    onChange(next.value);
    refs.current[next.value]?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Canal de aviso" className="inline-flex w-fit gap-1 rounded-xl bg-slate-100 p-1">
      {OPTIONS.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[o.value] = el; }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => move(e, i)}
            className={cn(
              "inline-flex h-10 min-w-28 items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-bold transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              selected ? "bg-white text-foreground shadow-sm" : "text-slate-600 hover:text-foreground",
            )}
          >
            {o.icon} {o.label}
          </button>
        );
      })}
    </div>
  );
};
