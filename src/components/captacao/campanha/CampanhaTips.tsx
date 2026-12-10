import React, { useState } from "react";
import { Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TipSet } from "./campanhaTipTexts";

/**
 * Cartão de dicas (protótipo): borda esquerda azul, título e lista "Termo: descrição" em duas colunas. "Ocultar dicas"
 * recolhe o cartão (estado local; sobrevive à troca de conteúdo enquanto o componente continuar montado).
 */
export const CampanhaTips: React.FC<{ tips: TipSet }> = ({ tips }) => {
  const [hidden, setHidden] = useState(false);
  const toggle = (
    <Button type="button" variant="outline" className="h-9 rounded-full px-3.5 text-[13px] font-bold" aria-expanded={!hidden} onClick={() => setHidden((h) => !h)}>
      {hidden ? "Mostrar dicas" : "Ocultar dicas"}
    </Button>
  );
  if (hidden) return <div className="flex justify-end">{toggle}</div>;
  return (
    <aside aria-label="Dicas" className="flex flex-col gap-2.5 rounded-[14px] border border-blue-200 border-l-4 border-l-[#2563EB] bg-blue-50 px-[18px] py-3.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-[14px] font-extrabold text-blue-950"><Lightbulb className="size-4 shrink-0" aria-hidden="true" />{tips.title}</h3>
        {toggle}
      </div>
      <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-[13px] text-blue-950 md:grid-cols-2">
        {tips.tips.map((t) => (
          <li key={t.term}><strong>{t.term}:</strong> {t.text}</li>
        ))}
      </ul>
    </aside>
  );
};
