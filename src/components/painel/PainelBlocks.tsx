import { Link } from "react-router";
import { Section } from "@/components/ui/section";
import { StatCard } from "@/components/ui/stat-card";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { cn } from "@/lib/utils";
import { CAPTACAO_ATTENDANCE_PATH } from "@/utils/routePermissions";
import type { LiveDashboard } from "@/services/liveService";

const min = (n: number) => `${n} min`;

export function PainelKpis({ k }: { k: LiveDashboard["kpis"] }) {
  return (
    <section aria-label="Indicadores agora" className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
      <StatCard label="Aguardando" value={k.waiting} note={`${k.waitingPriority} prioritários`} />
      <StatCard label="Em atendimento" value={k.inService} note={`${k.calledNow} chamadas agora`} />
      <StatCard label="Espera média agora" value={min(k.avgWaitMin)} note={k.targetMin ? `meta: ${k.targetMin} min` : "sem meta definida"} />
      <StatCard
        label="Maior espera"
        value={k.maxWait ? min(k.maxWait.minutes) : "—"}
        note={k.maxWait ? `${k.maxWait.ticketNumber} · ${k.maxWait.serviceName}` : "ninguém aguardando"}
        alert={k.maxWait?.aboveTarget}
      />
      <StatCard label="Finalizadas hoje" value={k.finished} note={k.finishedPct === null ? "sem encerradas" : `${k.finishedPct}% concluídas`} />
      <StatCard label="Ausentes hoje" value={k.absent} note={`${k.absentLastHour} na última hora`} />
    </section>
  );
}

const waitColor = (level: "ok" | "perto" | "acima") => (level === "acima" ? "text-red-700" : level === "perto" ? "text-amber-800" : "text-foreground");
const COLS = "grid grid-cols-[1.6fr_.9fr_.9fr_.9fr_.9fr_.8fr] items-center gap-2";

export function PainelFila({ stages }: { stages: LiveDashboard["stages"] }) {
  return (
    <Section title="Fila agora, por etapa">
      <div role="table" aria-label="Fila agora, por etapa" className="flex flex-col">
        <div role="row" className={cn(COLS, "px-1 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500")}>
          <span role="columnheader">Etapa</span>
          <span role="columnheader">Aguardando</span>
          <span role="columnheader">Atendendo</span>
          <span role="columnheader">Espera média</span>
          <span role="columnheader">Maior espera</span>
          <span role="columnheader">Salas</span>
        </div>
        {stages.length === 0 && <p className="border-t border-slate-100 px-1 py-3 text-sm text-muted-foreground">Nenhuma etapa com movimento hoje.</p>}
        {stages.map((s) => (
          <div role="row" key={s.serviceId} className={cn(COLS, "border-t border-slate-100 px-1 py-2.5 text-[13.5px]")}>
            <span role="cell" className="flex items-center gap-2 font-bold">
              <StatusDot tone={s.level} />
              {s.name}
            </span>
            <strong role="cell" className="text-base">{s.waiting}</strong>
            <span role="cell">{s.inService}</span>
            <span role="cell">{min(s.avgWaitMin)}</span>
            <span role="cell" className={cn("font-bold", waitColor(s.level))}>{min(s.maxWaitMin)}</span>
            <span role="cell" className="text-muted-foreground">{s.roomsOpen} de {s.roomsTotal}</span>
          </div>
        ))}
      </div>
      <span className="text-xs text-muted-foreground">Vermelho: espera acima da meta do serviço. Âmbar: perto da meta.</span>
    </Section>
  );
}

const ALERT_STYLE = {
  crit: ["bg-red-50", "bg-destructive"],
  aviso: ["bg-amber-50", "bg-warning"],
  info: ["bg-background", "bg-primary"],
} as const;
const ALERT_TO = { fila: "/operator", salas: "/admin", agendados: CAPTACAO_ATTENDANCE_PATH } as const;

export function PainelAlertas({ alerts }: { alerts: LiveDashboard["alerts"] }) {
  return (
    <Section title="Atenção agora" aria-label="Atenção agora" className="gap-2">
      {alerts.length === 0 && <p className="text-sm text-muted-foreground">Nada fora do normal agora.</p>}
      {alerts.map((a, i) => (
        <Link key={i} to={ALERT_TO[a.target]} className={cn("flex items-start gap-2.5 rounded-[10px] px-3 py-2.5", ALERT_STYLE[a.kind][0])}>
          <span aria-hidden="true" className={cn("w-1 flex-none self-stretch rounded", ALERT_STYLE[a.kind][1])} />
          <span className="flex flex-1 flex-col gap-px">
            <strong className="text-[13px] text-foreground">{a.title}</strong>
            <span className="text-xs text-muted-foreground">{a.text}</span>
          </span>
        </Link>
      ))}
    </Section>
  );
}

const ROOM_TONE: Record<LiveDashboard["rooms"][number]["state"], StatusTone> = { at: "ok", livre: "livre", pausa: "pausa", fech: "fech" };

export function PainelSalas({ rooms }: { rooms: LiveDashboard["rooms"] }) {
  const count = (s: string) => rooms.filter((r) => r.state === s).length;
  const open = count("at");
  return (
    <Section title="Salas e guichês agora" aside={<span className="text-[12.5px] text-muted-foreground">{open} abertas · {count("livre")} livres · {count("pausa")} em pausa</span>}>
      {rooms.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma sala cadastrada.</p>}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {rooms.map((r) => (
          <div key={r.id} className={cn("flex flex-col gap-1 rounded-[10px] border border-border p-2.5", r.state === "fech" ? "bg-slate-50" : "bg-card")}>
            <span className="flex items-center justify-between gap-1.5">
              <strong className="text-[13px]">{r.name}</strong>
              <StatusDot tone={ROOM_TONE[r.state]} />
            </span>
            <span className="truncate text-xs text-slate-700">{r.line}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function PainelRitmo({ rhythm }: { rhythm: LiveDashboard["rhythm"] }) {
  const pct = rhythm.withinTargetPct;
  const max = Math.max(1, ...rhythm.series.map((p) => p.emitted));
  const line = (key: "emitted" | "finished") =>
    rhythm.series
      .map((p, i) => `${rhythm.series.length > 1 ? (i / (rhythm.series.length - 1)) * 240 : 240},${66 - (p[key] / max) * 62}`)
      .join(" ");
  return (
    <section className="flex items-center gap-4 rounded-[14px] border border-border bg-card px-[18px] py-4">
      <div
        role="img"
        aria-label={pct === null ? "Sem senhas avaliadas contra a meta" : `${pct}% das senhas chamadas dentro da meta`}
        className="flex size-28 flex-none items-center justify-center rounded-full"
        style={{ background: `conic-gradient(hsl(var(--primary)) 0 ${pct ?? 0}%, #E2E8F0 ${pct ?? 0}% 100%)` }}
      >
        <span className="flex size-[84px] flex-col items-center justify-center rounded-full bg-card">
          <strong className="text-2xl leading-none">{pct === null ? "—" : `${pct}%`}</strong>
          <span className="text-[10.5px] font-bold text-muted-foreground">na meta</span>
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="text-[15px] font-extrabold">Ritmo do dia</h2>
        <svg viewBox="0 0 240 70" role="img" aria-label="Senhas emitidas e finalizadas acumuladas no dia" className="h-[70px] w-full">
          <polyline points={line("emitted")} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={line("finished")} fill="none" stroke="hsl(var(--success))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="flex gap-3 text-xs font-bold">
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-[3px] w-3.5 bg-primary" />Emitidas {rhythm.emitted}</span>
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-[3px] w-3.5 bg-success" />Finalizadas {rhythm.finished}</span>
        </div>
      </div>
    </section>
  );
}

/** Atendimentos concluídos hoje por sala/guichê, com tempo médio (chamada até a conclusão). */
export function PainelAtendimentosPorSala({ rooms }: { rooms: LiveDashboard["rooms"] }) {
  const total = rooms.reduce((n, r) => n + r.attended, 0);
  const rows = [...rooms].sort((a, b) => b.attended - a.attended || a.name.localeCompare(b.name, "pt-BR"));
  const top = Math.max(1, ...rows.map((r) => r.attended));
  return (
    <Section title="Atendimentos realizados por sala" aside={<span className="text-[12.5px] text-muted-foreground">{total} concluídos hoje</span>}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma sala cadastrada.</p>
      ) : (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted-foreground">
              <th scope="col" className="py-2 pr-2">Sala</th>
              <th scope="col" className="py-2 pr-2">Atendimentos</th>
              <th scope="col" className="py-2 text-right">Tempo médio</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <th scope="row" className="py-2 pr-2 text-left font-bold">{r.name}</th>
                <td className="py-2 pr-2">
                  <span className="flex items-center gap-2">
                    <strong className="w-6 tabular-nums">{r.attended}</strong>
                    <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(r.attended / top) * 100}%` }} />
                    </span>
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums text-slate-700">{r.avgServiceMin === null ? "—" : min(r.avgServiceMin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}
