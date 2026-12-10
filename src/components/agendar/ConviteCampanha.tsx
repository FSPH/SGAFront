import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Info, KeyRound, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import type { PublicAgendaListItem } from "@/shared/captacao";
import type { PublicInviteCampaign, PublicInviteResponse } from "@/shared/captacaoConvite";
import { AgendarFluxo } from "./AgendarFluxo";
import { ConviteIndisponivel, ConviteShell } from "./ConviteShell";
import { formatInviteAges, formatInviteDeadline, formatInvitePeriod } from "./conviteLogic";
import { cardCls, primaryBtn, secondaryBtn } from "./styles";

type LoadState = { kind: "loading" } | { kind: "error" } | { kind: "done"; data: PublicInviteResponse };

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    <dt className="text-[11px] font-black uppercase tracking-wider text-slate-500">{label}</dt>
    <dd className="mt-1 text-sm font-bold text-slate-800">{value}</dd>
  </div>
);

const About: React.FC<{ campaign: PublicInviteCampaign }> = ({ campaign }) => {
  const deadline = formatInviteDeadline(campaign.inscricaoAte);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-labelledby="convite-sobre" className={`${cardCls} p-5 sm:p-6 space-y-4`}>
        <p id="convite-sobre" className="text-xs font-black uppercase tracking-wider text-slate-500">Sobre a campanha</p>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-3 py-1 text-xs font-bold text-white">
            <KeyRound className="w-3 h-3" aria-hidden="true" /> Convite exclusivo
          </span>
          <span className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700">{campaign.tipoAcao}</span>
        </div>
        <h1 className="text-[30px] leading-tight font-extrabold text-slate-900 break-words">{campaign.nome}</h1>
        {campaign.textoPublico && <p className="whitespace-pre-line text-sm text-slate-700">{campaign.textoPublico}</p>}
        <dl className="grid gap-3 sm:grid-cols-3">
          <Stat label="Atendimentos" value={formatInvitePeriod(campaign.periodo.startsOn, campaign.periodo.endsOn)} />
          <Stat label="Inscrições" value={deadline ? `Até ${deadline}` : "Durante todo o período"} />
          <Stat label="Idade" value={formatInviteAges(campaign.faixaEtaria)} />
        </dl>
      </section>
      <aside aria-labelledby="convite-antes" className={`${cardCls} p-5 space-y-3 self-start`}>
        <h2 id="convite-antes" className="text-base font-extrabold text-slate-900">Antes de ir</h2>
        <p className="whitespace-pre-line text-sm text-slate-700">{campaign.orientacoes ?? "Leve um documento com foto no dia do atendimento."}</p>
        <p role="note" className="flex items-start gap-2 rounded-xl border border-blue-200 bg-[#F5F8FF] p-3 text-xs text-slate-700">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-blue-700" aria-hidden="true" />
          Esta página só abre pelo link de convite e não aparece na lista pública de agendamento.
        </p>
      </aside>
    </div>
  );
};

const LocalPicker: React.FC<{ agendas: PublicAgendaListItem[]; onPick: (slug: string) => void }> = ({ agendas, onPick }) => (
  <section aria-labelledby="convite-local" className="space-y-3">
    <h2 id="convite-local" className="text-xl font-extrabold text-slate-900">Escolha o local</h2>
    {agendas.length === 0 ? (
      <p role="status" className={`${cardCls} p-5 text-sm text-slate-600`}>Não há horários abertos nesta campanha no momento. Volte em breve.</p>
    ) : (
      <ul className="grid gap-3 sm:grid-cols-2">
        {agendas.map((a) => (
          <li key={a.slug} className={`${cardCls} p-4 flex flex-col gap-3`}>
            <div className="min-w-0 space-y-1">
              <p className="font-black text-slate-800 break-words">{a.name}</p>
              {(a.unit || a.service) && (
                <p className="flex items-start gap-1.5 text-xs font-bold text-slate-600">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                  {[a.unit?.name, a.service?.name].filter(Boolean).join(" · ")}
                </p>
              )}
              {a.description && <p className="text-sm text-slate-600 line-clamp-3">{a.description}</p>}
            </div>
            <button type="button" className={`${primaryBtn} w-full sm:w-auto sm:self-end`} aria-label={`Escolher o local: ${a.name}`} onClick={() => onPick(a.slug)}>
              Agendar aqui <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    )}
  </section>
);

/**
 * Página do convite de campanha FECHADA: apresenta a campanha e leva ao mesmo fluxo público de agendamento (`AgendarFluxo`),
 * passando o token a todas as chamadas. O token só existe em memória (prop); erros mostram texto fixo, nunca a URL.
 */
export const ConviteCampanha: React.FC<{ slug: string; token: string }> = ({ slug, token }) => {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [agendaSlug, setAgendaSlug] = useState<string | null>(null);

  const load = useCallback(() => {
    setState({ kind: "loading" });
    let cancelled = false;
    captacaoPublicService.getInvite(slug, token)
      .then((data) => { if (!cancelled) setState({ kind: "done", data }); })
      .catch(() => { if (!cancelled) setState({ kind: "error" }); });
    return () => { cancelled = true; };
  }, [slug, token]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => load(), [load]);

  if (state.kind === "loading") {
    return (
      <ConviteShell>
        <div aria-busy="true" className="space-y-3">
          <span className="sr-only" role="status">Carregando campanha…</span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </ConviteShell>
    );
  }
  if (state.kind === "error") {
    return (
      <ConviteShell>
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 space-y-3">
          <p className="flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />Não foi possível carregar a campanha. Tente novamente em instantes.</p>
          <button type="button" className={secondaryBtn} onClick={() => { void load(); }}>Tentar novamente</button>
        </div>
      </ConviteShell>
    );
  }
  const { data } = state;
  if (data.state !== "OK") return <ConviteIndisponivel kind={data.state} />;

  const { campaign, agendas } = data;
  return (
    <ConviteShell partnerName={campaign.parceiro?.nome} docTitle={campaign.nome}>
      <About campaign={campaign} />
      {agendaSlug === null ? (
        <LocalPicker agendas={agendas} onPick={setAgendaSlug} />
      ) : (
        <section aria-label="Agendamento" className="space-y-3 max-w-3xl">
          <button type="button" className={`${secondaryBtn} print:hidden`} onClick={() => setAgendaSlug(null)}>Escolher outro local</button>
          <AgendarFluxo key={agendaSlug} slug={agendaSlug} inviteToken={token} />
        </section>
      )}
    </ConviteShell>
  );
};
