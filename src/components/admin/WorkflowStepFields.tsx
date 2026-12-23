import { Check, MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { Room } from '@/shared/types';
import { StepValues, toggleId } from './workflowStepLogic';

interface Props {
  values: StepValues;
  onChange: (values: StepValues) => void;
  /** Salas oferecidas (as do serviço do fluxo + as já marcadas). */
  rooms: Room[];
  /** Sem serviço escolhido não há salas para listar: a mensagem vazia explica o que fazer. */
  hasService: boolean;
  autoFocus?: boolean;
}

/** Campos de UMA etapa (nome, opcional, salas): usado no editor da própria linha e no diálogo de edição rápida. */
export default function WorkflowStepFields({ values, onChange, rooms, hasService, autoFocus }: Props) {
  const ids = rooms.map((r) => r.id).filter((id): id is number => id !== undefined);
  const allSelected = ids.length > 0 && ids.every((id) => values.room_ids.includes(id));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="step-name" className="text-xs font-bold text-slate-600">Nome da etapa</Label>
          <Input
            id="step-name"
            autoFocus={autoFocus}
            value={values.name}
            maxLength={100}
            placeholder="Ex.: Triagem, Coleta, Cadastro inicial"
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            className="h-11 rounded-xl bg-white font-semibold"
          />
        </div>
        <div className="flex w-fit items-center gap-3 h-11 px-4 rounded-xl border border-slate-200 bg-white">
          <Switch id="step-optional" checked={values.is_optional} onCheckedChange={(c) => onChange({ ...values, is_optional: c })} className="data-[state=checked]:bg-amber-500" />
          <Label htmlFor="step-optional" className="text-sm font-bold text-slate-700 cursor-pointer">Pode ser pulada</Label>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-bold text-slate-600">
            Onde esta etapa é atendida <span className="text-slate-400 font-semibold">({values.room_ids.length} selecionado{values.room_ids.length === 1 ? '' : 's'})</span>
          </Label>
          {ids.length > 1 && (
            <button
              type="button"
              onClick={() => onChange({ ...values, room_ids: allSelected ? values.room_ids.filter((id) => !ids.includes(id)) : [...new Set([...values.room_ids, ...ids])] })}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
            >
              {allSelected ? 'Limpar seleção' : 'Selecionar todas'}
            </button>
          )}
        </div>
        {rooms.length > 0 ? (
          <div className="grid grid-cols-1 gap-2" role="group" aria-label="Locais de atendimento da etapa">
            {rooms.map((room) => {
              const selected = room.id !== undefined && values.room_ids.includes(room.id);
              return (
                <button
                  type="button"
                  key={room.id}
                  role="checkbox"
                  aria-checked={selected}
                  onClick={() => room.id !== undefined && onChange({ ...values, room_ids: toggleId(values.room_ids, room.id) })}
                  className={`flex items-center gap-3 p-3 rounded-xl text-left transition-all border ${selected ? 'bg-indigo-50 border-indigo-400 ring-1 ring-indigo-200' : 'bg-white border-slate-200 hover:border-slate-400'}`}
                >
                  <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${selected ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
                    {selected && <Check className="w-3 h-3 text-white" />}
                  </span>
                  <span title={room.name} className="font-bold text-slate-800 text-sm flex-1 min-w-0 truncate">{room.name}</span>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{room.room_type}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="py-6 text-center flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-white">
            <MapPin className="w-7 h-7 text-slate-300" />
            <p className="text-slate-500 font-semibold text-xs max-w-xs">
              {hasService
                ? 'Nenhum guichê ou sala está vinculado a este serviço. Vincule em Serviços > Gerenciar salas e volte aqui.'
                : 'Escolha o serviço do fluxo (passo 1) para listar os guichês e salas.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
