import React, { useMemo, useRef, useState } from "react";
import { Check, Droplets, MapPin, Plus, Printer, Ticket, User } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorCls, hintCls, smallLabelCls } from "@/components/captacao/fieldStyles";
import { ChoiceGroup } from "@/components/recepcao/ChoiceGroup";
import { WalkInTicketPreview, type TicketStage } from "@/components/recepcao/WalkInTicketPreview";
import { useIssueTicket } from "@/hooks/useIssueTicket";
import { cn } from "@/lib/utils";
import type { PriorityType, Service, Unit } from "@/services/adminService";
import { prioritiesForService } from "@/utils/priorityTypes";
import { PRINT_FAILURE_MESSAGE, priorityLabel, printIssuedTicket, type PrintableTicket } from "@/utils/ticketPrint";

export const MIN_NAME_LENGTH = 3;
const NORMAL = "normal";
const focusCls = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600";

/** Entrada suave de cada etapa revelada (desligada com prefers-reduced-motion). */
const revealCls = "animate-[walkin-reveal_200ms_ease-out] motion-reduce:animate-none";

/** Iniciais (primeira e última palavra) para o avatar do campo de nome. */
const initials = (name: string): string => {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};

const STEPS = ["Doador", "Serviço", "Senha"] as const;

/** Progresso em 3 passos: concluído conforme o preenchimento; o primeiro pendente é o ativo. */
const Steps: React.FC<{ done: [boolean, boolean, boolean] }> = ({ done }) => {
  const active = done.findIndex((d) => !d);
  return (
    <ol aria-label="Progresso" className="flex items-center gap-2">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === active ? "step" : undefined} className="flex flex-1 items-center gap-2 last:flex-none">
          <span className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-black transition-colors duration-200 motion-reduce:transition-none",
            done[i] ? "border-emerald-700 bg-emerald-700 text-white" : i === active ? "border-primary bg-primary text-primary-foreground" : "border-slate-300 bg-white text-slate-600",
          )}>
            {done[i] ? <Check className="w-4 h-4" aria-hidden="true" /> : i + 1}
          </span>
          <span className={cn("text-sm font-bold", i === active || done[i] ? "text-slate-800" : "text-slate-600")}>
            {label}{done[i] && <span className="sr-only"> (concluído)</span>}
          </span>
          {i < STEPS.length - 1 && <span aria-hidden="true" className={cn("h-0.5 flex-1 rounded transition-colors duration-200 motion-reduce:transition-none", done[i] ? "bg-emerald-700" : "bg-slate-300")} />}
        </li>
      ))}
    </ol>
  );
};

interface WalkInTicketPanelProps {
  units: Unit[];
  services: Service[];
  priorityTypes: PriorityType[];
}

/**
 * Senha avulsa: doador sem agendamento, em etapas (unidade, nome, serviço, tipo de atendimento).
 * A unidade nunca vem pré-selecionada e vale só enquanto a tela está aberta (não persiste).
 * Se o nome volta a ficar inválido, as etapas seguintes se escondem mas as escolhas são mantidas (voltam ao corrigir o nome).
 */
export const WalkInTicketPanel: React.FC<WalkInTicketPanelProps> = ({ units, services, priorityTypes }) => {
  const [chosenUnit, setChosenUnit] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [priority, setPriority] = useState("");
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const { issue, generating, error, ticket, clearTicket } = useIssueTicket();

  const unitId = units.some((u) => String(u.id) === chosenUnit) ? chosenUnit : "";
  const unit = units.find((u) => String(u.id) === unitId) ?? null;
  const unitServices = useMemo(
    () => (unitId ? services.filter((s) => s.unit_id == null || s.unit_id === Number(unitId)) : []),
    [services, unitId],
  );
  // Um serviço só na unidade já vem selecionado.
  const effectiveServiceId = serviceId || (unitServices.length === 1 ? String(unitServices[0].id) : "");
  const service = unitServices.find((s) => String(s.id) === effectiveServiceId) ?? null;
  const priorities = service ? prioritiesForService(priorityTypes, service) : [];
  const normalAllowed = service?.allow_normal !== false;
  const chosen = priority || (normalAllowed ? NORMAL : "");
  const effectivePriority = chosen === NORMAL ? (normalAllowed ? NORMAL : "") : priorities.some((p) => p.code === chosen) ? chosen : "";

  const trimmed = name.trim();
  const nameValid = trimmed.length >= MIN_NAME_LENGTH;
  const nameError = nameValid ? null : `Informe o nome do doador (mínimo ${MIN_NAME_LENGTH} caracteres).`;
  const noOption = !!service && !normalAllowed && priorities.length === 0;
  const showService = !!unit && nameValid;
  const showPriority = showService && !!service;
  const ready = showPriority && !!effectivePriority;
  const locked = generating || ticket != null;
  const stage: TicketStage = ticket ? (printing ? "printing" : "printed") : generating ? "printing" : "preview";

  const chooseUnit = (v: string) => {
    setChosenUnit(v);
    setServiceId("");
    setPriority("");
    setTimeout(() => nameRef.current?.focus(), 0);
  };

  const changeUnit = () => {
    setChosenUnit("");
    setServiceId("");
    setPriority("");
    setName("");
    setTouched(false);
  };

  const changeService = (v: string) => { setServiceId(v); setPriority(""); };

  const print = async (t: PrintableTicket) => {
    setPrinting(true);
    setPrintError(null);
    const result = await printIssuedTicket(t, trimmed);
    if (!result.success) setPrintError(result.error ?? PRINT_FAILURE_MESSAGE);
    setPrinting(false);
  };

  const generate = async () => {
    setTouched(true);
    if (locked || !service || service.id === undefined || !unitId || !effectivePriority || nameError) return;
    const isPriority = effectivePriority !== NORMAL;
    const issued = await issue({
      service_id: service.id,
      unit_id: Number(unitId),
      is_priority: isPriority,
      priority_type: isPriority ? effectivePriority : undefined,
      customer_name: trimmed,
    }, service.name);
    if (issued) await print(issued);
  };

  const newTicket = () => {
    clearTicket();
    setPrintError(null);
    setName("");
    setServiceId("");
    setPriority("");
    setTouched(false);
    setTimeout(() => nameRef.current?.focus(), 0);
  };

  const showNameError = touched && !!nameError;
  const nameHelp = !trimmed ? "Informe o nome completo do doador." : nameValid ? "Nome confirmado." : `Digite pelo menos ${MIN_NAME_LENGTH} caracteres.`;
  const support = stage === "printed" ? "Para outro doador, use Nova senha."
    : locked ? "Aguarde a impressão."
    : ready ? "Tudo certo. A senha será impressa ao gerar."
    : !unit ? "Escolha a unidade para começar."
    : !nameValid ? "Informe o nome do doador para continuar."
    : !service ? "Escolha o serviço."
    : "Selecione o tipo de atendimento.";
  const previewPriority = ticket
    ? priorityLabel(ticket)
    : effectivePriority && effectivePriority !== NORMAL ? priorityLabel({ isPriority: true, priorityType: effectivePriority }) : null;
  const sectionCls = "rounded-2xl border border-slate-200/50 bg-white/70 backdrop-blur-md p-4 sm:p-6 shadow-sm";

  return (
    <section aria-label="Senha avulsa" className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <form onSubmit={(e) => { e.preventDefault(); void generate(); }} noValidate className={cn(sectionCls, "space-y-5")}>
        <div>
          <h2 className="text-lg font-black text-slate-800">Nova senha avulsa</h2>
          <p className="text-sm text-slate-700">Para doadores sem agendamento. A senha é impressa automaticamente ao gerar.</p>
        </div>

        <Steps done={[!!unit && nameValid, ready, stage === "printed"]} />

        {unit ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-3 py-2">
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <MapPin className="w-4 h-4 shrink-0 text-slate-600" role="img" aria-label="Local" />
              <span className="font-bold text-slate-600">Unidade</span>
              <span className="font-black text-slate-800 break-words">{unit.name}</span>
            </p>
            <Button type="button" variant="outline" className="min-h-[44px]" disabled={locked} onClick={changeUnit}>Trocar unidade</Button>
          </div>
        ) : (
          <div>
            <span id="walkin-unit-label" className={smallLabelCls}>Unidade</span>
            <div role="group" aria-labelledby="walkin-unit-label" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {units.map((u) => (
                <button key={u.id} type="button" aria-pressed={false} onClick={() => chooseUnit(String(u.id))}
                  className={cn(
                    "flex min-h-[56px] items-center gap-3 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm font-bold text-slate-800 transition-all duration-200 motion-reduce:transition-none",
                    "hover:-translate-y-0.5 hover:bg-slate-50 motion-reduce:hover:translate-y-0", focusCls,
                  )}>
                  <MapPin aria-hidden="true" className="w-5 h-5 shrink-0 text-slate-600" />
                  {u.name}
                </button>
              ))}
            </div>
            {units.length === 0 && <p className={hintCls}>Nenhuma unidade disponível.</p>}
          </div>
        )}

        {unit && (
        <div className={revealCls}>
          <label htmlFor="walkin-name" className={smallLabelCls}>Nome do doador (obrigatório)</label>
          <div className="relative">
            <Avatar className="absolute left-3 top-1/2 -translate-y-1/2 size-9">
              <AvatarFallback className={cn("text-xs font-black transition-colors duration-200 motion-reduce:transition-none", trimmed ? "bg-primary text-primary-foreground" : "bg-slate-100 text-slate-600")}>
                {trimmed ? initials(trimmed) : <User className="w-4 h-4" role="img" aria-label="Doador" />}
              </AvatarFallback>
            </Avatar>
            <Input id="walkin-name" ref={nameRef} type="text" value={name} maxLength={120} autoComplete="off" disabled={locked}
              className={cn("h-14 rounded-xl border-slate-300 bg-white pl-14 pr-12 text-base md:text-base font-bold text-slate-800", focusCls)}
              aria-required="true" aria-invalid={showNameError} aria-describedby={showNameError ? "walkin-name-error" : "walkin-name-help"}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void generate(); } }} />
            {nameValid && (
              <span role="img" aria-label="Nome válido" className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-700">
                <Check className="w-5 h-5" aria-hidden="true" />
              </span>
            )}
          </div>
          {showNameError
            ? <p id="walkin-name-error" role="alert" className={errorCls}>{nameError}</p>
            : <p id="walkin-name-help" className={cn(hintCls, nameValid && "text-emerald-800 font-bold")}>{nameHelp}</p>}
        </div>
        )}

        {showService && (
        <div className={revealCls}>
          <span id="walkin-service-label" className={smallLabelCls}>Serviço</span>
          <div role="group" aria-labelledby="walkin-service-label" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {unitServices.map((s) => {
              const selected = String(s.id) === effectiveServiceId;
              return (
                <button key={s.id} type="button" aria-pressed={selected} disabled={locked}
                  onClick={() => changeService(String(s.id))}
                  className={cn(
                    "flex min-h-[56px] items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm font-bold text-slate-800 transition-all duration-200 motion-reduce:transition-none",
                    "hover:-translate-y-0.5 hover:bg-slate-50 motion-reduce:hover:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0",
                    focusCls,
                    selected ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-slate-300 bg-white",
                  )}>
                  <Droplets aria-hidden="true" className={cn("w-5 h-5 shrink-0", selected ? "fill-primary text-primary" : "text-slate-600")} />
                  {s.name}
                </button>
              );
            })}
          </div>
          {unitId && unitServices.length === 0 && <p className={hintCls}>Nenhum serviço ativo nesta unidade.</p>}
        </div>
        )}

        {showPriority && (
          <div className={revealCls}>
            <ChoiceGroup id="walkin-priority" label="Tipo de atendimento" value={effectivePriority} onChange={setPriority} disabled={locked}
              options={[...(normalAllowed ? [{ value: NORMAL, label: "Normal" }] : []), ...priorities.map((p) => ({ value: p.code, label: `${p.emoji} ${p.name}`.trim() }))]} />
            {noOption && <p role="alert" className={errorCls}>Este serviço não tem tipo de atendimento disponível.</p>}
          </div>
        )}

        {error && <p role="alert" className="text-sm font-bold text-red-700">{error}</p>}

        <div className="space-y-2">
          <Button type="submit" className="h-auto min-h-[56px] w-full rounded-xl text-base font-black transition-colors duration-200 motion-reduce:transition-none"
            disabled={!ready || locked} aria-busy={generating}>
            <Ticket aria-hidden="true" /> {generating ? "Gerando…" : error ? "Tentar novamente" : "Gerar senha"}
          </Button>
          <p aria-live="polite" className="text-sm text-slate-700">{support}</p>
        </div>
      </form>

      <aside aria-label="Prévia da senha" className={cn(sectionCls, "space-y-4")}>
        <WalkInTicketPreview stage={stage} unitName={unit?.name ?? "Unidade"} ticketNumber={ticket?.ticketNumber ?? null}
          donorName={trimmed} serviceName={ticket?.serviceName ?? (showService ? service?.name : undefined) ?? ""} priority={previewPriority} />
        <div aria-live="polite">
          {ticket && !printing && !printError && <p className="text-sm font-bold text-emerald-800">Senha {ticket.ticketNumber} impressa. Entregue ao doador.</p>}
          {ticket && printError && <p role="alert" className="text-sm font-bold text-red-700">{printError} A senha {ticket.ticketNumber} foi gerada: use Imprimir de novo ou anote o número.</p>}
        </div>
        {ticket && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" className="min-h-[44px] flex-1" disabled={printing} onClick={() => void print(ticket)}>
              <Printer aria-hidden="true" /> Imprimir de novo
            </Button>
            <Button type="button" className="min-h-[44px] flex-1" disabled={printing} onClick={newTicket}>
              <Plus aria-hidden="true" /> Nova senha
            </Button>
          </div>
        )}
      </aside>
    </section>
  );
};
