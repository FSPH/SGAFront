import React from "react";
import { WEEKDAYS_SHORT, formatHour, formatNumber } from "@/lib/format";

interface HeatmapProps {
  cells: { dow: number; hour: number; count: number }[];
  max: number;
  /** Rótulo da métrica (ex.: "senhas emitidas"), usado no aria-label/tooltip nativo. */
  metricLabel: string;
  hours?: number[];
}

/** Grade dia da semana x hora. Intensidade por opacidade de --chart-1 + número na célula (não depende só de cor). */
export const Heatmap: React.FC<HeatmapProps> = ({ cells, max, metricLabel, hours = Array.from({ length: 24 }, (_, i) => i) }) => {
  const map = new Map<string, number>();
  for (const c of cells) map.set(`${c.dow}-${c.hour}`, c.count);

  return (
    <div className="overflow-x-auto custom-scrollbar" data-testid="heatmap">
      <table className="border-separate border-spacing-1 text-[11px]" aria-label={`Mapa de calor de ${metricLabel} por dia da semana e hora`}>
        <thead>
          <tr>
            <th scope="col" className="sr-only">Dia</th>
            {hours.map((h) => (
              <th key={h} scope="col" className="font-bold text-slate-600 min-w-[2.25rem] text-center">{formatHour(h)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WEEKDAYS_SHORT.map((label, dow) => (
            <tr key={dow}>
              <th scope="row" className="pr-2 text-right font-bold text-slate-600">{label}</th>
              {hours.map((h) => {
                const count = map.get(`${dow}-${h}`) ?? 0;
                const ratio = max > 0 ? count / max : 0;
                const strong = ratio > 0.55;
                return (
                  <td
                    key={h}
                    title={`${label} ${formatHour(h)}: ${formatNumber(count)} ${metricLabel}`}
                    data-count={count}
                    className="h-9 min-w-[2.25rem] rounded-md text-center tabular-nums border border-slate-200/70"
                    style={{
                      backgroundColor: count > 0 ? `hsl(var(--chart-1) / ${(0.12 + ratio * 0.88).toFixed(2)})` : "transparent",
                      color: strong ? "#fff" : "#334155",
                    }}
                  >
                    {count > 0 ? formatNumber(count) : <span className="text-slate-400">·</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
