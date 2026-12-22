import React, { useState } from "react";
import { Save, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import { CONVOCACAO_COOLDOWN_MAX_DIAS, CONVOCACAO_MAX_DESTINATARIOS, type BloqueioConvocacaoAuto, type ConvocacaoAuto, type TipoAlvo } from "@/shared/notificacoesInternas";
import { selectCls } from "../crud/fieldClasses";
import { ConfirmDialog } from "../crud/ConfirmDialog";
import { Card, ErrorState, FormField, LoadingRows, btnCls, helpCls, labelCls } from "./shared";
import { useConvocacaoAutomatica } from "./useConvocacaoAutomatica";

/** Por que o job parou (só com a convocação ligada). */
const BLOQUEIO_TEXTO: Record<BloqueioConvocacaoAuto, string> = {
  AGENDA_AUSENTE: "Convocação automática parada: escolha uma agenda ativa para o link de agendamento.",
  AGENDA_INDISPONIVEL:
    "Convocação automática parada: a agenda escolhida não pode receber convocações agora (inativa, fora do período ou com inscrições fechadas). Escolha outra agenda ativa.",
};

/** Agendas do select: as convocáveis agora + a escolhida, se ela deixou de ser (para não sumir do campo sem aviso). */
function opcoesAgenda(saved: ConvocacaoAuto, agendaId: number | null): Array<{ id: number; name: string }> {
  const elegiveis = saved.agendasElegiveis;
  if (agendaId === null || elegiveis.some((a) => a.id === agendaId)) return elegiveis;
  const nome = saved.agenda?.id === agendaId ? saved.agenda.name : "Agenda salva";
  return [{ id: agendaId, name: `${nome} (indisponível)` }, ...elegiveis];
}

/** Opções de "quem chamar" (valor guardado no back). */
const TIPO_ALVO_OPCOES: Array<{ value: TipoAlvo; label: string }> = [
  { value: "EXATO", label: "Só o tipo sanguíneo em falta" },
  { value: "COMPATIVEIS", label: "Todos os tipos compatíveis (o mesmo tipo vai na frente)" },
];

/** Resumo, em português, de como a fila vai funcionar com os parâmetros em edição. */
function resumoFila(c: { tipoAlvo: TipoAlvo; ddd: string; priorizarFrequencia: boolean; priorizarRecencia: boolean; max: string; cooldown: string }): string {
  const quem = c.tipoAlvo === "EXATO" ? "São chamados só os doadores do mesmo tipo do estoque crítico" : "São chamados os doadores de tipos compatíveis, começando pelos do mesmo tipo do estoque crítico";
  const ordem = [
    c.ddd ? `os do DDD ${c.ddd}` : null,
    c.priorizarFrequencia ? "quem mais doou nos últimos 12 meses" : null,
    c.priorizarRecencia ? "quem doou há menos tempo" : null,
  ].filter(Boolean);
  const fila = ordem.length > 0 ? ` A fila começa por ${ordem.join(", depois ")}.` : " A fila segue o total de doações de cada doador.";
  const cooldown = c.cooldown === "" ? "pelo prazo padrão do servidor" : c.cooldown === "0" ? "sem espera (sempre que o estoque ficar crítico)" : `por ${c.cooldown} dia(s)`;
  return `${quem}, todos aptos a doar.${fila} No máximo ${c.max || CONVOCACAO_MAX_DESTINATARIOS} doadores por convocação, 60 mensagens por hora, e o mesmo doador não recebe de novo ${cooldown}.`;
}

/** Chave da convocação automática de doadores (só no canal WhatsApp). */
export const ConvocacaoAutomaticaCard: React.FC = () => {
  const c = useConvocacaoAutomatica();
  const [confirmar, setConfirmar] = useState(false);
  const title = "Convocação automática de doadores";

  if (c.remote.loading && !c.saved) return <Card title={title}><LoadingRows rows={2} /></Card>;
  if (c.remote.error && !c.saved) return <Card title={title}><ErrorState message={c.remote.error} onRetry={c.remote.reload} /></Card>;
  if (!c.saved) return null;

  const semEvolution = !c.saved.whatsappConfigured;
  const salvar = () => (c.ligando ? setConfirmar(true) : void c.save());
  const opcoes = opcoesAgenda(c.saved, c.agendaId);
  const semAgendas = opcoes.length === 0;
  const agendaHint = semAgendas
    ? "Nenhuma agenda ativa para receber convocações. Ative uma agenda na Captação."
    : `Quem responder SIM recebe o link desta agenda.${c.saved.agenda ? ` Agenda salva: ${c.saved.agenda.name}.` : ""}`;

  return (
    <Card title={title} description="Quando um tipo sanguíneo fica crítico, o sistema convida sozinho os doadores aptos a doar, por WhatsApp.">
      <p className={helpCls}>{resumoFila(c)}</p>
      {semEvolution && (
        <p role="alert" className="flex items-start gap-2 text-[13px] font-bold text-amber-800">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>A Evolution não está configurada no servidor: a convocação automática não pode ser ligada.</span>
        </p>
      )}
      {c.saved.enabled && c.saved.bloqueio && (
        <p role="alert" className="flex items-start gap-2 text-[13px] font-bold text-amber-800">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{BLOQUEIO_TEXTO[c.saved.bloqueio]}</span>
        </p>
      )}
      <div className="flex items-center gap-3">
        <Switch id="conv-auto-enabled" checked={c.enabled} disabled={semEvolution && !c.enabled} onCheckedChange={(v) => c.edit({ enabled: v })} />
        <label htmlFor="conv-auto-enabled" className={labelCls}>{c.enabled ? "Ligada" : "Desligada"}</label>
      </div>
      <FormField id="conv-auto-tipo" label="Quem chamar" hint="Vale para a convocação automática. No disparo manual você escolhe na própria tela." className="max-w-md">
        {(aria) => (
          <select {...aria} className={`${selectCls} h-12`} value={c.tipoAlvo} onChange={(e) => c.edit({ tipoAlvo: e.target.value as TipoAlvo })}>
            {TIPO_ALVO_OPCOES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
      </FormField>
      <FormField id="conv-auto-ddd" label="DDD prioritário" hint="2 dígitos (ex.: 79). Vazio = sem prioridade por DDD." error={c.dddError} className="max-w-xs">
        {(aria) => <Input {...aria} className="h-12" inputMode="numeric" maxLength={2} value={c.ddd} onChange={(e) => c.edit({ ddd: e.target.value })} />}
      </FormField>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Switch id="conv-auto-frequencia" checked={c.priorizarFrequencia} onCheckedChange={(v) => c.edit({ priorizarFrequencia: v })} />
          <label htmlFor="conv-auto-frequencia" className={labelCls}>Priorizar quem doa com frequência (doações nos últimos 12 meses)</label>
        </div>
        <div className="flex items-center gap-3">
          <Switch id="conv-auto-recencia" checked={c.priorizarRecencia} onCheckedChange={(v) => c.edit({ priorizarRecencia: v })} />
          <label htmlFor="conv-auto-recencia" className={labelCls}>Priorizar quem doou há menos tempo (histórico recente)</label>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 md:max-w-2xl">
        <FormField id="conv-auto-max" label="Máximo de doadores por convocação" hint={`De 1 a ${CONVOCACAO_MAX_DESTINATARIOS}. Quem passar do limite fica para a próxima.`} error={c.maxError}>
          {(aria) => <Input {...aria} className="h-12" inputMode="numeric" maxLength={3} value={c.max} onChange={(e) => c.edit({ max: e.target.value })} />}
        </FormField>
        <FormField id="conv-auto-cooldown" label="Dias sem receber de novo" hint={`De 0 a ${CONVOCACAO_COOLDOWN_MAX_DIAS}. Vazio = prazo padrão do servidor.`} error={c.cooldownError}>
          {(aria) => <Input {...aria} className="h-12" inputMode="numeric" maxLength={3} placeholder="Padrão" value={c.cooldown} onChange={(e) => c.edit({ cooldown: e.target.value })} />}
        </FormField>
      </div>
      <FormField id="conv-auto-agenda" label="Agenda do link de agendamento" hint={agendaHint} error={c.agendaError} className="max-w-md">
        {(aria) => (
          <select
            {...aria}
            className={`${selectCls} h-12`}
            value={c.agendaId ?? ""}
            disabled={semAgendas}
            onChange={(e) => c.edit({ agendaId: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">{semAgendas ? "Nenhuma agenda disponível" : "Escolha a agenda…"}</option>
            {opcoes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        )}
      </FormField>
      <div className="flex flex-wrap items-center gap-3">
        <Button className={`${btnCls} min-h-12`} onClick={salvar} disabled={c.saving || !c.dirty || !!c.dddError || !!c.agendaError || !!c.maxError || !!c.cooldownError || (semEvolution && c.enabled)}>
          <Save /> {c.saving ? "Salvando..." : "Salvar"}
        </Button>
        <div aria-live="polite">
          {c.feedback && <p role={c.feedback.tone === "error" ? "alert" : "status"} className={c.feedback.tone === "error" ? "text-[13px] font-bold text-red-700" : "text-[13px] font-bold text-green-700"}>{c.feedback.text}</p>}
          {c.saved.updatedAt && !c.feedback && <span className={helpCls}>Última alteração: {formatDateTime(c.saved.updatedAt)}</span>}
        </div>
      </div>
      <ConfirmDialog open={confirmar} tone="primary" title="Ligar a convocação automática?" confirmLabel="Ligar" onClose={() => setConfirmar(false)} onConfirm={() => { setConfirmar(false); void c.save(); }}>
        Os convites começam a ser enviados no próximo ciclo (até ~5 min) se algum tipo já estiver crítico.
      </ConfirmDialog>
    </Card>
  );
};
