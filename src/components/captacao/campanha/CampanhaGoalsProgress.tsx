import React from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { CampaignDetail } from "@/shared/captacaoCampanha";
import { barWidth } from "./campanhaLogic";

type Tone = "priority" | "normal" | "done";

const BAR: Record<Tone, string> = { priority: "[&>div]:bg-red-600", normal: "[&>div]:bg-blue-600", done: "[&>div]:bg-green-600" };
const n = (v: number) => v.toLocaleString("pt-BR");

const SUPPRESSED_LABEL = "menos de 5, ocultado para proteger a privacidade";
/** Contagem oculta pelo back (k-anonimato): "<5" visual, com texto acessível por extenso. */
const Suppressed: React.FC = () => <span aria-label={SUPPRESSED_LABEL} role="img">{"<5"}</span>;

/** Cor da barra: atingida (>= 100%) vence; senão prioritária (vermelho) ou normal (azul). */
const goalTone = (pct: number | null, priority: boolean): Tone => (pct != null && pct >= 100 ? "done" : priority ? "priority" : "normal");

const LEGEND: { tone: Tone; label: string }[] = [
  { tone: "priority", label: "Prioritária" },
  { tone: "normal", label: "Normal" },
  { tone: "done", label: "Atingida" },
];

const Chip: React.FC<{ className: string; children: React.ReactNode }> = ({ className, children }) => (
  <span className={cn("inline-flex h-5 items-center rounded-full px-2 text-[11px] font-extrabold", className)}>{children}</span>
);

/** Célula suprimida: sem barra nem pct (não dá para calcular "Atingida" com valor oculto). Mostra o alvo, se houver. */
const SuppressedRow: React.FC<{ name: string; meta: number | null; priority: boolean }> = ({ name, meta, priority }) => (
  <li className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
    <span className="flex items-center gap-2 font-bold text-slate-800">
      {name}
      {priority && <Chip className="bg-red-50 text-red-700">prioritária</Chip>}
    </span>
    <span className="tabular-nums text-slate-700"><Suppressed />{meta != null ? ` de ${n(meta)}` : " · sem meta definida"}</span>
  </li>
);

const GoalBar: React.FC<{ name: string; realizado: number; meta: number; pct: number | null; priority: boolean }> = ({ name, realizado, meta, pct, priority }) => {
  const tone = goalTone(pct, priority);
  const summary = `${n(realizado)} de ${n(meta)} (${pct ?? 0}%)`;
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="flex items-center gap-2 font-bold text-slate-800">
          {name}
          {priority && <Chip className="bg-red-50 text-red-700">prioritária</Chip>}
        </span>
        <span className="font-extrabold tabular-nums text-slate-800">{summary}</span>
      </div>
      <Progress value={barWidth(pct)} aria-label={`${name}: ${summary}`} className={cn("h-2 bg-slate-100", BAR[tone])} />
    </li>
  );
};

interface Props {
  campanha: CampaignDetail;
  /** "Editar metas": abre Dados > Metas. */
  onEditGoals: () => void;
}

/** Card "Metas da campanha": progresso das metas personalizadas e das situações prioritárias (só agregados, sem dado pessoal). */
export const CampanhaGoalsProgress: React.FC<Props> = ({ campanha, onEditGoals }) => {
  const { goals, goalsProgress: progress, indicators } = campanha;
  const hasSuppressed = progress.metas.some((m) => m.semMeta.suppressed || m.semResposta == null || m.opcoes.some((o) => o.suppressed)) || progress.situacoes.some((s) => s.suppressed);
  const empty = progress.metas.length === 0 && progress.situacoes.length === 0;
  return (
    <section aria-labelledby="campanha-goals-h" className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card px-[18px] py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="campanha-goals-h" className="text-[15px] font-extrabold">Metas da campanha</h3>
          <ul aria-label="Legenda" className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600">
            {LEGEND.map((l) => (
              <li key={l.tone} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", { priority: "bg-red-600", normal: "bg-blue-600", done: "bg-green-600" }[l.tone])} />
                {l.label}
              </li>
            ))}
          </ul>
        </div>
        <Button type="button" variant="outline" className="h-9 rounded-[10px] px-3.5 text-[13px] font-bold" onClick={onEditGoals}>Editar metas</Button>
      </div>

      {empty ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
          Esta campanha ainda não tem metas personalizadas. Use <strong>Editar metas</strong> para acompanhar categorias, como o tipo sanguíneo, e situações prioritárias.
        </p>
      ) : (
        <>
          {progress.metas.length > 0 && (
            <ul aria-label="Metas personalizadas" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {progress.metas.map((m) => {
                const def = goals.metas.find((g) => g.id === m.id);
                const withGoal = m.opcoes.filter((o) => o.meta != null);
                const noGoal = m.opcoes.filter((o) => o.meta == null);
                const answered = m.opcoes.some((o) => o.suppressed) ? null : m.opcoes.reduce((sum, o) => sum + (o.realizado ?? 0), 0);
                return (
                  <li key={m.id} className="flex flex-col gap-2.5 rounded-xl border border-border bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-slate-800">{m.nome}</h4>
                      <Chip className={def?.perguntar ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-700"}>
                        {def?.perguntar ? "Pergunta no agendamento" : "Registro da equipe"}
                      </Chip>
                    </div>
                    {answered != null && m.semResposta != null && (
                      <p className="text-xs text-slate-600">
                        {n(answered)} de {n(indicators.attended)} participantes com resposta{m.semResposta > 0 ? ` · ${n(m.semResposta)} sem resposta` : ""}
                      </p>
                    )}
                    {withGoal.length > 0 && (
                      <ul aria-label={`Progresso de ${m.nome}`} className="flex flex-col gap-2.5">
                        {withGoal.map((o) => (o.suppressed || o.realizado == null
                          ? <SuppressedRow key={o.id} name={o.nome} meta={o.meta} priority={o.prioritaria} />
                          : <GoalBar key={o.id} name={o.nome} realizado={o.realizado} meta={o.meta!} pct={o.pct} priority={o.prioritaria} />))}
                      </ul>
                    )}
                    {noGoal.length > 0 && (
                      <p className="text-xs text-slate-600">
                        Sem meta definida: {noGoal.map((o, i) => (
                          <React.Fragment key={o.id}>{i > 0 && " · "}{o.nome} {o.suppressed || o.realizado == null ? <Suppressed /> : n(o.realizado)}</React.Fragment>
                        ))}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {progress.situacoes.length > 0 && (
            <section aria-label="Situações prioritárias" className="flex flex-col gap-2.5 rounded-xl border border-[#FECACA] bg-red-50/40 p-3.5">
              <h4 className="text-sm font-extrabold text-slate-800">Situações prioritárias ({progress.situacoes.length})</h4>
              <ul className="flex flex-col gap-2.5">
                {progress.situacoes.map((s) => s.suppressed || s.realizado == null ? (
                  <SuppressedRow key={s.id} name={s.nome} meta={s.meta} priority />
                ) : s.meta != null ? (
                  <GoalBar key={s.id} name={s.nome} realizado={s.realizado} meta={s.meta} pct={s.pct} priority />
                ) : (
                  <li key={s.id} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="font-bold text-slate-800">{s.nome}</span>
                    <span className="tabular-nums text-slate-700">{n(s.realizado)} · sem meta definida</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {hasSuppressed && (
            <p className="text-xs text-slate-500">Contagens abaixo de 5 pessoas ficam ocultas para proteger a privacidade dos participantes.</p>
          )}
        </>
      )}
    </section>
  );
};
