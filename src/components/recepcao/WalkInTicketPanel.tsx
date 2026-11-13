import React, { useEffect, useMemo, useRef, useState } from "react";
import { Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fieldCls, errorCls, hintCls, smallLabelCls } from "@/components/captacao/fieldStyles";
import { TicketIssuedDialog } from "@/components/captacao/TicketIssuedDialog";
import { useIssueTicket } from "@/hooks/useIssueTicket";
import type { PriorityType, Service, Unit } from "@/services/adminService";
import { prioritiesForService } from "@/utils/priorityTypes";

const UNIT_KEY = "recepcao:unitId";
export const MIN_NAME_LENGTH = 3;
const NORMAL = "normal";
/** Recepção é desktop/tablet com fila: campos com alvo de 44px também a partir de sm. */
const touchFieldCls = fieldCls.replace("sm:min-h-[36px]", "sm:min-h-[44px]");

/** Última unidade escolhida (só o id; nenhum dado pessoal). */
const readUnitId = (): string => { try { return localStorage.getItem(UNIT_KEY) ?? ""; } catch { return ""; } };

interface WalkInTicketPanelProps {
  units: Unit[];
  services: Service[];
  priorityTypes: PriorityType[];
}

/** Senha avulsa: doador sem agendamento. Nome obrigatório (teclado físico), impressão automática ao gerar. */
export const WalkInTicketPanel: React.FC<WalkInTicketPanelProps> = ({ units, services, priorityTypes }) => {
  const [storedUnit, setStoredUnit] = useState(readUnitId);
  const [serviceId, setServiceId] = useState("");
  const [priority, setPriority] = useState("");
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const { issue, generating, error, ticket, clearTicket } = useIssueTicket();

  // Unidade efetiva: a salva (se ainda existir), senão a única disponível, senão nenhuma.
  const unitId = units.some((u) => String(u.id) === storedUnit) ? storedUnit : units.length === 1 ? String(units[0].id) : "";
  const unitServices = useMemo(
    () => (unitId ? services.filter((s) => s.unit_id == null || s.unit_id === Number(unitId)) : []),
    [services, unitId],
  );
  const service = unitServices.find((s) => String(s.id) === serviceId) ?? null;
  const priorities = service ? prioritiesForService(priorityTypes, service) : [];
  const normalAllowed = service?.allow_normal !== false;
  const effectivePriority = priority === NORMAL ? (normalAllowed ? NORMAL : "") : priorities.some((p) => p.code === priority) ? priority : "";

  useEffect(() => { nameRef.current?.focus(); }, []);

  const trimmed = name.trim();
  const nameError = trimmed.length < MIN_NAME_LENGTH ? `Informe o nome do doador (mínimo ${MIN_NAME_LENGTH} caracteres).` : null;
  const noOption = !!service && !normalAllowed && priorities.length === 0;

  const changeUnit = (v: string) => {
    setStoredUnit(v);
    setServiceId("");
    setPriority("");
    try { localStorage.setItem(UNIT_KEY, v); } catch { /* preferência é opcional */ }
  };

  const changeService = (v: string) => {
    setServiceId(v);
    const next = unitServices.find((s) => String(s.id) === v);
    setPriority(next && next.allow_normal !== false ? NORMAL : "");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!service || service.id === undefined || !unitId || !effectivePriority || nameError) return;
    const isPriority = effectivePriority !== NORMAL;
    await issue({
      service_id: service.id,
      unit_id: Number(unitId),
      is_priority: isPriority,
      priority_type: isPriority ? effectivePriority : undefined,
      customer_name: trimmed,
    }, service.name);
  };

  const closeDialog = () => {
    clearTicket();
    setName("");
    setTouched(false);
    setPriority(normalAllowed ? NORMAL : "");
    setTimeout(() => nameRef.current?.focus(), 0);
  };

  return (
    <section aria-label="Senha avulsa" className="max-w-2xl rounded-2xl border border-slate-200/50 bg-white/70 backdrop-blur-md p-4 sm:p-6 shadow-sm">
      <p className="mb-4 text-sm text-slate-700">Para doadores sem agendamento. A senha é impressa automaticamente ao gerar.</p>
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
        <div>
          <label htmlFor="walkin-name" className={smallLabelCls}>Nome do doador (obrigatório)</label>
          <input id="walkin-name" ref={nameRef} type="text" className={touchFieldCls} value={name} maxLength={120} autoComplete="off"
            aria-required="true" aria-invalid={touched && !!nameError} aria-describedby={touched && nameError ? "walkin-name-error" : undefined}
            onChange={(e) => setName(e.target.value)} />
          {touched && nameError && <p id="walkin-name-error" role="alert" className={errorCls}>{nameError}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="walkin-unit" className={smallLabelCls}>Unidade</label>
            <select id="walkin-unit" className={touchFieldCls} value={unitId} onChange={(e) => changeUnit(e.target.value)}>
              <option value="">Selecione a unidade</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="walkin-service" className={smallLabelCls}>Serviço</label>
            <select id="walkin-service" className={touchFieldCls} value={serviceId} disabled={!unitId} onChange={(e) => changeService(e.target.value)}>
              <option value="">Selecione o serviço</option>
              {unitServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {unitId && unitServices.length === 0 && <p className={hintCls}>Nenhum serviço ativo nesta unidade.</p>}
          </div>
        </div>

        {service && (
          <div>
            <label htmlFor="walkin-priority" className={smallLabelCls}>Tipo de atendimento</label>
            <select id="walkin-priority" className={touchFieldCls} value={effectivePriority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">Selecione</option>
              {normalAllowed && <option value={NORMAL}>Normal</option>}
              {priorities.map((p) => <option key={p.code} value={p.code}>{p.emoji} {p.name}</option>)}
            </select>
            {noOption && <p role="alert" className={errorCls}>Este serviço não tem tipo de atendimento disponível.</p>}
          </div>
        )}

        {error && <p role="alert" className="text-sm font-bold text-red-700">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" className="min-h-[44px] w-full sm:w-auto bg-gradient-to-r from-blue-600 to-green-600 text-white font-black rounded-xl"
            disabled={generating || !service || !effectivePriority} aria-busy={generating}>
            <Ticket aria-hidden="true" /> {generating ? "Gerando…" : "Gerar senha"}
          </Button>
          {!generating && (!service || !effectivePriority) && (
            <p className="text-sm text-slate-700">{!unitId ? "Selecione a unidade e o serviço para gerar a senha." : !service ? "Selecione o serviço para gerar a senha." : "Selecione o tipo de atendimento."}</p>
          )}
        </div>
      </form>

      <TicketIssuedDialog ticket={ticket} donorName={trimmed || null} onClose={closeDialog} autoPrint
        description="Senha avulsa gerada. Entregue esta senha ao doador." />
    </section>
  );
};
