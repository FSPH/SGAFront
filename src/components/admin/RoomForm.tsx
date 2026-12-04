import React, { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { ADMIN_ROUTES } from "@/lib/adminRoutes";
import { adminService, type Room, type Unit, type Workflow } from "@/services/adminService";
import { RoomSchema } from "@/shared/types";
import { inputCls, selectCls } from "./crud/fieldClasses";
import { Field, Notice, ToggleRow } from "./crud/fields";
import { ROOM_TYPES, alternationText, parseOperatorLimit, roomAlternation } from "./roomLogic";

interface RoomFormProps {
  /** Sala em edição; `null` = nova. */
  room: Room | null;
  units: Unit[];
  workflows?: Workflow[];
  /** Padrão global de operadores por sala (mostrado como dica quando o campo fica vazio). */
  defaultMaxOperators?: number;
  onSaved: () => void;
  onCancel: () => void;
}

const link = "font-bold text-[#1D4ED8] hover:underline";
const infoBox = "col-span-2 flex flex-col gap-1 rounded-xl bg-background p-3 text-xs font-bold text-slate-700";

/** Formulário do painel lateral de Salas e guichês. Serviços, motivos e a regra de alternância são definidos nas telas deles. */
export const RoomForm: React.FC<RoomFormProps> = ({ room, units, workflows = [], defaultMaxOperators = 1, onSaved, onCancel }) => {
  const [unitId, setUnitId] = useState<number>(room?.unit_id ?? units[0]?.id ?? 0);
  const [name, setName] = useState(room?.name ?? "");
  const [type, setType] = useState(room?.room_type ?? "guiche");
  const [capacity, setCapacity] = useState(String(room?.max_capacity ?? 1));
  const [operators, setOperators] = useState(room?.max_operators_override != null ? String(room.max_operators_override) : "");
  const [canFinalize, setCanFinalize] = useState(room?.can_finalize === 1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const limit = parseOperatorLimit(operators);
    const found: Record<string, string> = {};
    if (limit === undefined) found.max_operators = "Informe um número inteiro de 1 em diante, ou deixe vazio para usar o padrão.";
    const cap = Number(capacity);
    const payload = { unit_id: unitId, name: name.trim(), room_type: type, max_capacity: cap, max_operators: limit ?? null, can_finalize: canFinalize ? 1 : 0 };
    const parsed = RoomSchema.safeParse({ ...payload, id: room?.id });
    if (!parsed.success) for (const i of parsed.error.issues) if (i.path[0] && !found[String(i.path[0])]) found[String(i.path[0])] = i.message;
    if (!Number.isInteger(cap) && !found.max_capacity) found.max_capacity = "Informe um número inteiro.";
    if (!unitId) found.unit_id = "Escolha a unidade.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`room-${first}`)?.focus(); return; }
    setSaving(true);
    try {
      if (room?.id !== undefined) await adminService.updateRoom(room.id, payload);
      else await adminService.createRoom({ ...payload, priority_alternation_count: 0 });
      onSaved();
    } catch (err) {
      setErrors({ form: errorMessage(err, "Não foi possível salvar a sala.") });
    } finally {
      setSaving(false);
    }
  };

  const services = (room?.services ?? []) as { id: number; name: string }[];
  const alternation = room ? roomAlternation(room, workflows) : null;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={room ? "Editar sala" : "Nova sala"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="room-unit_id" label="Unidade *" error={errors.unit_id}>
          {(aria) => (
            <select {...aria} value={unitId} onChange={(e) => setUnitId(Number(e.target.value))} className={selectCls}>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
        </Field>
        <Field id="room-name" label="Nome da sala/guichê *" error={errors.name}>
          {(aria) => <Input {...aria} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Guichê 01, Triagem" autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="room-room_type" label="Tipo" wide>
          {(aria) => (
            <select {...aria} value={type} onChange={(e) => setType(e.target.value)} className={selectCls}>
              {ROOM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          )}
        </Field>
        <Field id="room-max_capacity" label="Máx. de atendimentos simultâneos" wide error={errors.max_capacity} hint="Quantas senhas podem estar em atendimento nesta sala ao mesmo tempo.">
          {(aria) => <Input {...aria} type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} className={inputCls} />}
        </Field>
        <Field id="room-max_operators" label="Máx. de operadores simultâneos na sala" wide error={errors.max_operators}
          hint={`Quantos operadores podem ocupar esta sala ao mesmo tempo (ex.: 2 para coleta). Vazio usa o padrão das Configurações (${defaultMaxOperators}).`}>
          {(aria) => <Input {...aria} type="number" min={1} value={operators} placeholder={`Padrão (${defaultMaxOperators})`} onChange={(e) => setOperators(e.target.value)} className={inputCls} />}
        </Field>
        <ToggleRow label="Finaliza atendimento geral" description="Marca esta sala como o ponto onde o atendimento do serviço é concluído." checked={canFinalize} onChange={setCanFinalize} />

        <div className={infoBox}>
          Alternância de prioridade
          <span className="text-xs font-medium text-slate-600">
            Definida em cada etapa do fluxo, em <Link to={ADMIN_ROUTES.fluxos} className={link}>Fluxos de atendimento</Link>.
            {alternation && <> {alternation.step ? `Esta sala segue a regra da etapa ${alternation.step}:` : "Regra atual desta sala:"} <strong className="text-foreground">{alternationText(alternation.count)}</strong>.</>}
          </span>
        </div>
        <div className={infoBox}>
          Serviços desta sala
          <div className="flex flex-wrap gap-1.5">
            {services.length === 0 ? <span className="text-xs font-semibold text-red-700">Nenhum serviço vinculado</span> : services.map((s) => (
              <span key={s.id} className="flex h-7 items-center rounded-full border border-input bg-white px-2.5 text-xs font-bold text-slate-700">{s.name}</span>
            ))}
          </div>
          <span className="text-xs font-medium text-slate-600">O vínculo é feito em <Link to={ADMIN_ROUTES.servicos} className={link}>Serviços › Gerenciar salas</Link>, escolhendo as salas de cada serviço.</span>
        </div>
        <div className={infoBox}>
          Motivos de finalização
          <span className="text-xs font-medium text-slate-600">Definidos por serviço, em <Link to={ADMIN_ROUTES.servicos} className={link}>Serviços › Editar</Link>. O operador vê os motivos do serviço da senha que está atendendo.</span>
        </div>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};
