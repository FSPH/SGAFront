import React, { useEffect, useState } from "react";
import { ArrowDown, Check, Ticket, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { cn } from "@/lib/utils";
import { adminService, type Workflow } from "@/services/adminService";
import { DIAGRAM_PERIODS, type DiagramPeriod, type WorkflowDiagram } from "@/shared/workflowDiagram";
import { Segmented } from "./crud/fields";
import { diagramKpis, formatMin, funnelWidths, percent, waitTone } from "./workflowDiagramLogic";

interface Props {
  workflow: Workflow | null;
  onClose: () => void;
  onEdit: (w: Workflow) => void;
}

const TONE = {
  ok: { text: "text-[#16A34A]", line: "bg-[#16A34A]", fill: "#16A34A" },
  warn: { text: "text-[#D97706]", line: "bg-[#D97706]", fill: "#D97706" },
  bad: { text: "text-[#DC2626]", line: "bg-[#DC2626]", fill: "#DC2626" },
  none: { text: "text-slate-500", line: "bg-slate-400", fill: "#94A3B8" },
} as const;

const Arrow: React.FC<{ fill: string }> = ({ fill }) => (
  <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true" className="flex-none"><path d="M0 0l10 6-10 6z" fill={fill} /></svg>
);

/** "Visualizar" do fluxo (use `key` com o id do fluxo para reabrir em "Hoje"): o caminho da senha, da entrada à conclusão, com esperas, saídas e ausentes de cada etapa. */
export const WorkflowDiagramDialog: React.FC<Props> = ({ workflow, onClose, onEdit }) => {
  const [period, setPeriod] = useState<DiagramPeriod>("today");
  const [data, setData] = useState<WorkflowDiagram | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = workflow?.id;

  useEffect(() => {
    if (id === undefined) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null);
    setError(null);
    adminService.getWorkflowDiagram(id, period)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(errorMessage(e, "Não foi possível carregar o diagrama.")); });
    return () => { alive = false; };
  }, [id, period]);

  if (!workflow) return null;
  const widths = data ? funnelWidths(data) : [0, 0, 0, 0];

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent showCloseButton={false} className="flex max-h-[92vh] w-[96vw] flex-col gap-0 rounded-[20px] p-0 sm:max-w-[1160px]">
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-100 px-6 py-5">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <DialogTitle className="text-[19px] font-extrabold">{workflow.name}</DialogTitle>
            <DialogDescription className="text-[13px] text-slate-600">Serviço {workflow.service_name ?? "–"} · o caminho do atendimento, da entrada até a conclusão, com os tempos de espera e as saídas em cada etapa.</DialogDescription>
          </div>
          <Segmented kind="pressed" label="Período" value={period} onChange={setPeriod} options={DIAGRAM_PERIODS} />
          <button type="button" aria-label="Fechar" onClick={onClose} className="flex size-[34px] flex-none items-center justify-center rounded-full bg-background hover:bg-muted"><X className="size-4" aria-hidden="true" /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {error && <p role="alert" className="m-6 rounded-lg bg-[#FFFBEB] px-3 py-2.5 text-sm font-bold text-[#92400E]">{error}</p>}
          {!data && !error && <p role="status" className="m-6 text-sm font-semibold text-slate-500">Carregando o diagrama…</p>}
          {data && (
            <>
              <div className="grid grid-cols-2 gap-3 px-6 pt-4 lg:grid-cols-4">
                {diagramKpis(data).map((k) => (
                  <div key={k.label} className={cn("flex flex-col gap-0.5 rounded-xl border px-3.5 py-3", k.alert ? "border-[#FECACA] bg-[#FEF2F2]" : "border-border bg-slate-50")}>
                    <span className="text-xs font-bold text-slate-600">{k.label}</span>
                    <strong className="text-[22px] leading-tight">{k.value}</strong>
                    <span className="text-xs text-slate-600">{k.note}</span>
                  </div>
                ))}
              </div>
              {data.truncated && <p role="status" className="mx-6 mt-3 rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#92400E]">Este período tem senhas demais: o diagrama mostra só as primeiras 10 mil.</p>}

              <div className="overflow-x-auto px-6 pb-5 pt-7">
                <div className="flex min-w-[1100px] items-center">
                  <div className="flex w-[220px] flex-none flex-col gap-2.5 rounded-[14px] border border-border bg-slate-50 p-3">
                    <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500">Entradas</span>
                    <div className="flex items-start gap-2">
                      <span aria-hidden="true" className="flex size-[30px] flex-none items-center justify-center rounded-full bg-[#EAF1FF]"><Ticket className="size-[15px] text-[#1D4ED8]" /></span>
                      <span className="flex flex-col gap-px"><strong className="text-[13px]">Senhas emitidas</strong><span className="text-xs text-slate-600">Totem e recepção · {data.entries.toLocaleString("pt-BR")}</span></span>
                    </div>
                  </div>
                  {data.steps.map((s) => {
                    const tone = TONE[waitTone(s.waitAvgMin)];
                    return (
                      <React.Fragment key={s.order}>
                        <div className="flex min-w-[110px] flex-1 flex-col items-center gap-1 px-1.5">
                          <span className={cn("whitespace-nowrap text-xs font-extrabold", tone.text)}>{s.waitAvgMin === null ? "sem dados" : `${formatMin(s.waitAvgMin)} de espera`}</span>
                          <div className="flex w-full items-center"><span className={cn("h-[3px] flex-1 rounded-sm", tone.line)} /><Arrow fill={tone.fill} /></div>
                          <span className="whitespace-nowrap text-[11.5px] text-slate-500">{s.waitP90Min === null ? "P90 –" : `P90 ${formatMin(s.waitP90Min)}`}</span>
                        </div>
                        <div className={cn("flex w-[190px] flex-none flex-col gap-1 rounded-xl bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)]", s.bottleneck ? "border-2 border-[#DC2626]" : "border border-input")}>
                          <span className="flex items-center gap-1.5"><span className="flex size-5 flex-none items-center justify-center rounded-full bg-primary text-[11px] font-extrabold text-white">{s.order}</span><strong className="text-[13.5px]">{s.name}</strong></span>
                          <span className="text-[11.5px] text-slate-500">{s.rooms.join(", ") || "Sem local"}</span>
                          <span className="text-xs text-slate-700">Atendimento médio <strong>{formatMin(s.serviceAvgMin)}</strong></span>
                          <span className="text-xs text-slate-700">Na fila <strong>{s.queue}</strong> · Atendendo <strong>{s.serving}</strong></span>
                          {s.bottleneck && <span className="self-start rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-extrabold text-[#991B1B]">Maior espera</span>}
                          <div className="mt-1 flex flex-col gap-0.5 border-t border-dashed border-border pt-2">
                            <span className={cn("flex items-center gap-1 text-xs font-extrabold", s.exited ? "text-[#B91C1C]" : "text-slate-500")}><ArrowDown className="size-3" aria-hidden="true" />Finalizados aqui: {s.exited}</span>
                            <span className="pl-4 text-[11px] text-slate-500">{s.exited ? s.exitReasons.map((r) => `${r.reason} ${r.count}`).join(" · ") : "Nenhuma saída antecipada"}</span>
                            <span className={cn("flex items-center gap-1 text-xs font-extrabold", s.absent ? "text-[#B45309]" : "text-slate-500")}><X className="size-3" aria-hidden="true" />Ausentes ao chamado: {s.absent}</span>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                  <div className="flex min-w-[110px] flex-1 flex-col items-center gap-1 px-1.5"><span className="whitespace-nowrap text-xs font-bold text-slate-600">saída</span><div className="flex w-full items-center"><span className="h-0.5 flex-1 bg-slate-400" /><Arrow fill="#94A3B8" /></div><span className="text-[11.5px]">&nbsp;</span></div>
                  <div className="flex w-[112px] flex-none flex-col items-center gap-1.5 text-center">
                    <span className="flex size-14 items-center justify-center rounded-full border-2 border-[#16A34A] bg-[#DCFCE7]"><Check className="size-[22px] text-[#166534]" aria-hidden="true" /></span>
                    <strong className="text-[13px]">Concluíram o fluxo</strong>
                    <span className="text-xs text-slate-600">{data.concluded.toLocaleString("pt-BR")} ({percent(data.concluded, data.entries)})</span>
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-bold text-slate-700">
                    <span className="flex-1">Do que entrou no fluxo ({data.entries.toLocaleString("pt-BR")})</span>
                    {[["#16A34A", "Concluíram", data.concluded], ["#DC2626", "Finalizados antes do fim", data.exitedBefore], ["#D97706", "Ausentes", data.absent], ["#94A3B8", "Em andamento", data.inProgress]].map(([c, l, n]) => (
                      <span key={l as string} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: c as string }} />{l} {percent(n as number, data.entries)}</span>
                    ))}
                  </div>
                  <div role="img" aria-label={`Das ${data.entries} entradas, ${data.concluded} concluíram, ${data.exitedBefore} foram finalizadas antes do fim, ${data.absent} ausentes e ${data.inProgress} em andamento`} className="flex h-3.5 overflow-hidden rounded-full bg-[#EEF2F7]">
                    {["#16A34A", "#DC2626", "#D97706", "#94A3B8"].map((c, i) => <span key={c} style={{ width: `${widths[i]}%`, background: c }} className="h-full" />)}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-6 py-3.5 text-xs text-slate-600">
          <span className="font-bold">Espera média entre etapas:</span>
          {([["ok", "até 10 min"], ["warn", "de 10 a 20 min"], ["bad", "acima de 20 min"]] as const).map(([t, l]) => <span key={t} className="flex items-center gap-1.5"><span aria-hidden="true" className={cn("h-[3px] w-[18px]", TONE[t].line)} />{l}</span>)}
          <span className="ml-auto">P90: 9 em cada 10 senhas esperaram até esse tempo.</span>
          <Button type="button" variant="outline" onClick={() => onEdit(workflow)} className="h-9 rounded-full border-primary bg-accent px-4 text-[13px] font-bold text-secondary-foreground">Editar fluxo</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
