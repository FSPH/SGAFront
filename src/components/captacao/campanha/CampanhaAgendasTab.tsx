import React, { useEffect, useState } from "react";
import { Link2, Link2Off, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { captacaoService } from "@/services/captacaoService";
import { AGENDA_STATUSES, type Agenda, type AgendaStatus } from "@/shared/captacao";
import type { CampaignAgendaRef, CampaignDetail } from "@/shared/captacaoCampanha";
import { AgendaStatusBadge } from "../AgendaStatusBadge";

interface Props {
  campanha: CampaignDetail;
  /** Campanha encerrada/cancelada: não gera nem recebe agendas. */
  closed: boolean;
  busy: boolean;
  onGenerate: () => void;
  onLink: () => void;
  onOpen: (agenda: CampaignAgendaRef) => void;
  onUnlink: (agenda: CampaignAgendaRef) => void;
}

const pill = "h-9 rounded-full px-3.5 text-[13px] font-bold";
const headCls = "text-[11px] font-extrabold uppercase tracking-wider text-slate-500";

/** "N por horário" (+ "M por dia" quando há teto diário). */
const capacityLabel = (a: Pick<Agenda, "slotCapacity" | "dailyCapacity">): string =>
  `${a.slotCapacity} por horário${a.dailyCapacity != null ? ` · ${a.dailyCapacity} por dia` : ""}`;

/**
 * Aba "Agendas vinculadas": tabela com situação e capacidade (vem da lista de agendas da unidade/serviço; "—" se indisponível).
 * A contagem de agendados por agenda não faz parte do detalhe da campanha: fica "—" até o back devolvê-la.
 */
export const CampanhaAgendasTab: React.FC<Props> = ({ campanha, closed, busy, onGenerate, onLink, onOpen, onUnlink }) => {
  const [capacity, setCapacity] = useState<Record<number, string>>({});
  const { unitId, serviceId, id: campanhaId, agendas } = campanha;

  useEffect(() => {
    if (agendas.length === 0) return;
    let alive = true;
    captacaoService.listAgendas({ unitId, serviceId })
      .then((rows) => {
        if (alive) setCapacity(Object.fromEntries(rows.filter((r) => r.campanhaId === campanhaId).map((r) => [r.id, capacityLabel(r)])));
      })
      .catch(() => { if (alive) setCapacity({}); });
    return () => { alive = false; };
  }, [unitId, serviceId, campanhaId, agendas]);

  return (
    <section aria-labelledby="campanha-agendas-h" className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card px-[18px] py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="campanha-agendas-h" className="text-[15px] font-extrabold">Agendas desta campanha</h3>
          <p className="text-xs text-slate-600">As agendas herdam o período e o status da campanha: só oferecem vagas com a campanha ativa e dentro das datas.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className={pill} disabled={closed || busy} onClick={onLink}
            title={closed ? "Campanhas encerradas ou canceladas não recebem agendas" : undefined}>
            <Link2 aria-hidden="true" /> Vincular agenda existente
          </Button>
          <Button type="button" className={pill} disabled={closed} onClick={onGenerate}
            title={closed ? "Campanhas encerradas ou canceladas não geram agendas" : undefined}>
            <Plus aria-hidden="true" /> Gerar agenda
          </Button>
        </div>
      </div>
      {closed && <p className="text-sm text-slate-700">Campanhas encerradas ou canceladas não geram nem recebem agendas.</p>}
      {agendas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
          {closed
            ? "Esta campanha foi encerrada sem agendas vinculadas."
            : <>Nenhuma agenda vinculada ainda. Use <strong>Gerar agenda</strong> para criar uma já preenchida com os dados da campanha ou <strong>Vincular agenda existente</strong> para trazer uma agenda comum.</>}
        </div>
      ) : (
        <Table aria-label="Agendas vinculadas">
          <TableHeader>
            <TableRow>
              <TableHead className={headCls}>Agenda</TableHead>
              <TableHead className={headCls}>Situação</TableHead>
              <TableHead className={headCls}>Capacidade</TableHead>
              <TableHead className={headCls}>Agendados</TableHead>
              <TableHead className={`${headCls} text-right`}>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {agendas.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <p className="font-extrabold text-slate-800 break-words">{a.name}</p>
                  <p className="font-mono text-xs text-slate-600">/{a.slug}</p>
                </TableCell>
                <TableCell>{(AGENDA_STATUSES as readonly string[]).includes(a.status) ? <AgendaStatusBadge status={a.status as AgendaStatus} /> : a.status}</TableCell>
                <TableCell className="text-slate-700">{capacity[a.id] ?? "—"}</TableCell>
                <TableCell className="text-slate-700"><span aria-hidden="true">—</span><span className="sr-only">indisponível</span></TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button type="button" size="sm" className={pill} aria-label={`Abrir agenda ${a.name}`} onClick={() => onOpen(a)}>Abrir</Button>
                    <Button type="button" size="sm" variant="outline" className={`${pill} hover:text-red-700`} disabled={busy}
                      aria-label={`Desvincular agenda ${a.name}`} onClick={() => onUnlink(a)}>
                      <Link2Off aria-hidden="true" /> Desvincular
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
};
