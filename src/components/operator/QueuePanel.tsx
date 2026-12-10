import { useState } from "react";
import { Megaphone } from "lucide-react";
import { PriorityBadge, type PriorityBadgeTicket } from "@/components/PriorityBadge";
import { cn } from "@/lib/utils";
import { countHistory, describeHistory, filterHistory, waitMinutes, type HistoryFilter, type HistoryItem } from "./operatorView";

export interface QueueItemVM extends PriorityBadgeTicket {
  id: number;
  ticket_number: string;
  service_name?: string | null;
  customer_name?: string | null;
  color?: string | null;
  createdAt?: string;
  status?: string;
}

interface QueuePanelProps {
  queue: QueueItemVM[];
  /** Id da próxima senha pela regra de chamada (as demais são "fora da ordem"). */
  nextId: number | null;
  history: HistoryItem[];
  /** Relógio atual já corrigido pelo offset do servidor. */
  nowMs: number;
  loading: boolean;
  /** Aviso após uma chamada fora da ordem. */
  notice: string;
  onCallNext: () => void;
  onCallOutOfOrder: (id: number) => void;
  onRecall: (id: number) => void;
}

const SUMMARY: { key: HistoryFilter; label: string; hint: string; cls: string }[] = [
  { key: "todos", label: "Total", hint: "Todos os atendimentos de hoje", cls: "text-foreground border-border bg-slate-50" },
  { key: "ok", label: "Avançaram", hint: "Encaminhados para a próxima etapa", cls: "text-green-800 border-green-200 bg-green-50" },
  { key: "aus", label: "Ausentes", hint: "Não apareceram ao chamado", cls: "text-red-700 border-red-200 bg-red-50" },
  { key: "fin", label: "Finalizados", hint: "Encerrados aqui, com motivo", cls: "text-slate-600 border-border bg-slate-50" },
];

const chip = (color?: string | null) => ({ color: color ?? "#2563EB", borderColor: color ?? "#2563EB" });

/** Painel lateral: fila de espera (com chamada fora da ordem) e histórico recente (com resumo e busca). */
export function QueuePanel({ queue, nextId, history, nowMs, loading, notice, onCallNext, onCallOutOfOrder, onRecall }: QueuePanelProps) {
  const [tab, setTab] = useState<"fila" | "hist">("fila");
  const [filter, setFilter] = useState<HistoryFilter>("todos");
  const [query, setQuery] = useState("");
  const shownHistory = filterHistory(history, filter, query);

  return (
    <aside className="flex w-full flex-none flex-col overflow-hidden rounded-2xl border border-border bg-card lg:w-[340px]">
      <div role="tablist" aria-label="Listas" className="flex gap-1 border-b border-slate-100 p-1.5">
        {([["fila", `Fila de espera (${queue.length})`], ["hist", "Histórico recente"]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("h-[38px] flex-1 rounded-[10px] text-[13px] font-bold", tab === k ? "bg-accent text-secondary-foreground" : "text-slate-600")}>
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-[200px] flex-1 overflow-y-auto px-3.5 pb-3.5 pt-1.5 lg:max-h-[calc(100vh-320px)]">
        {tab === "fila" && (
          <>
            {notice && <span role="status" className="mb-1 mt-2 block rounded-[10px] border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-800">{notice}</span>}
            <span className="mb-0.5 mt-2 flex items-center gap-1.5 text-[11.5px] leading-snug text-muted-foreground">
              Na ordem de chamada: prioridades primeiro, conforme a alternância da etapa. Use <Megaphone className="size-3.5 flex-none" aria-label="o ícone de megafone" /> para chamar alguém fora da ordem.
            </span>
            {queue.length === 0 && <p className="py-[18px] text-center text-[12.5px] text-muted-foreground">Fila vazia.</p>}
            {queue.map((t) => (
              <div key={t.id} className="flex items-center gap-2.5 border-b border-slate-100 py-[11px]">
                <span className="min-w-16 rounded-lg border-[1.5px] px-2 py-1.5 text-center text-[12.5px] font-extrabold" style={chip(t.color)}>{t.ticket_number}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  {t.customer_name && <strong className="truncate text-[13.5px]">{t.customer_name}</strong>}
                  <span className="text-xs text-muted-foreground">{[t.service_name, `${waitMinutes(t.createdAt, nowMs)} min`].filter(Boolean).join(" · ")}</span>
                  <PriorityBadge ticket={t} size="sm" className="self-start" />
                </span>
                {t.id !== nextId && t.status !== "absent" && (
                  <button type="button" onClick={() => onCallOutOfOrder(t.id)} disabled={loading} aria-label={`Chamar ${t.ticket_number} agora, fora da ordem`} title="Chamar agora, fora da ordem"
                    className="flex size-[34px] flex-none items-center justify-center rounded-full border border-amber-300 bg-amber-50 disabled:opacity-50">
                    <Megaphone className="size-4 text-amber-800" aria-hidden="true" />
                  </button>
                )}
                {t.status === "absent" && (
                  <button type="button" onClick={() => onRecall(t.id)} disabled={loading} className="h-[30px] rounded-full border border-input bg-white px-2.5 text-xs font-bold">Rechamar</button>
                )}
              </div>
            ))}
          </>
        )}

        {tab === "hist" && (
          <>
            <div className="mb-1 mt-2.5 flex flex-col gap-2">
              <div role="group" aria-label="Resumo do histórico" className="grid grid-cols-4 gap-1.5">
                {SUMMARY.map((s) => {
                  const on = filter === s.key;
                  return (
                    <button key={s.key} type="button" aria-pressed={on} title={s.hint} onClick={() => setFilter(s.key)}
                      className={cn("flex min-w-0 flex-col items-center gap-px rounded-[10px] px-1 py-1.5", s.cls, on ? "border-2" : "border")}>
                      <strong className="text-lg">{countHistory(history, s.key)}</strong>
                      <span className="max-w-full truncate text-[11px] font-bold">{s.label}</span>
                    </button>
                  );
                })}
              </div>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar no histórico" placeholder="Buscar por senha ou nome"
                className="h-9 w-full rounded-full border border-input bg-white px-3.5 text-[13px]" />
              <span className="text-[11.5px] text-muted-foreground">Seus atendimentos de hoje nesta sala. Clique num indicador para filtrar.</span>
            </div>
            {shownHistory.length === 0 && <p className="py-[18px] text-center text-[12.5px] text-muted-foreground">Nenhum atendimento encontrado com esse filtro.</p>}
            {shownHistory.map((h) => {
              const d = describeHistory(h);
              return (
                <div key={`${h.id}-${h.ticket_number}`} className="flex items-center gap-2.5 border-b border-slate-100 py-[11px]">
                  <span className="min-w-16 rounded-lg border-[1.5px] px-2 py-1.5 text-center text-[12.5px] font-extrabold" style={chip(d.kind === "aus" ? "#B42318" : d.kind === "fin" ? "#64748B" : "#16A34A")}>{h.ticket_number}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {h.customer_name && <strong className="truncate text-[13.5px]">{h.customer_name}</strong>}
                    <span className="text-xs text-muted-foreground">{d.info}</span>
                  </span>
                  {h.status === "absent" && (
                    <button type="button" onClick={() => onRecall(h.id)} disabled={loading} className="h-[30px] rounded-full border border-input bg-white px-2.5 text-xs font-bold">Rechamar</button>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      <div className="border-t border-slate-100 p-3.5">
        <button type="button" onClick={onCallNext} disabled={loading || queue.length === 0}
          className="h-[46px] w-full rounded-full border border-primary bg-accent text-sm font-extrabold text-secondary-foreground transition-colors hover:bg-accent/70 disabled:cursor-not-allowed disabled:opacity-50">
          Chamar próximo
        </button>
      </div>
    </aside>
  );
}
