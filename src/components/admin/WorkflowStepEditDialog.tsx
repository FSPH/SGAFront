import { useState } from 'react';
import { Check, MapPin } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { Room } from '@/shared/types';
import { StepValues, toggleId, validateStep } from './workflowStepLogic';

interface Props {
  title: string;
  initial: StepValues;
  rooms: Room[];
  saving?: boolean;
  onSave: (values: StepValues) => void | Promise<void>;
  onClose: () => void;
}

/**
 * Edita UMA etapa (nome, opcional, salas) sem recriar o fluxo. Renderize condicionalmente (ou com `key`): o estado
 * nasce de `initial` a cada abertura.
 */
export default function WorkflowStepEditDialog({ title, initial, rooms, saving, onSave, onClose }: Props) {
  const [values, setValues] = useState<StepValues>(initial);
  const error = validateStep(values);

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 border-b bg-white shrink-0">
          <DialogTitle className="font-black text-slate-800">{title}</DialogTitle>
          <DialogDescription>Altere o nome, se é opcional e quais guichês ou salas atendem esta etapa.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="step-name" className="text-xs font-black text-slate-600 uppercase tracking-wider">Nome da etapa</Label>
            <Input id="step-name" value={values.name} maxLength={100} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} className="h-11 rounded-xl bg-slate-50 font-semibold" />
          </div>
          <div className="flex items-center justify-between p-4 rounded-2xl border-2 bg-slate-50 border-slate-100">
            <Label htmlFor="step-optional" className="text-sm font-black text-slate-700">Etapa opcional</Label>
            <Switch id="step-optional" checked={values.is_optional} onCheckedChange={(c) => setValues((v) => ({ ...v, is_optional: c }))} className="data-[state=checked]:bg-amber-500" />
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-black text-slate-600 uppercase tracking-wider">
              Locais atribuídos ({values.room_ids.length})
            </Label>
            <div className="max-h-64 overflow-y-auto space-y-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200" role="group" aria-label="Locais atribuídos">
              {rooms.map((room) => {
                const selected = room.id !== undefined && values.room_ids.includes(room.id);
                return (
                  <button
                    type="button"
                    key={room.id}
                    role="checkbox"
                    aria-checked={selected}
                    onClick={() => room.id !== undefined && setValues((v) => ({ ...v, room_ids: toggleId(v.room_ids, room.id as number) }))}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all border ${selected ? 'bg-indigo-50 border-indigo-300' : 'bg-white border-slate-100 hover:border-slate-300'}`}
                  >
                    <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${selected ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
                      {selected && <Check className="w-3 h-3 text-white" />}
                    </span>
                    <span className="font-bold text-slate-800 text-sm flex-1 truncate">{room.name}</span>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">({room.room_type})</span>
                  </button>
                );
              })}
              {rooms.length === 0 && (
                <div className="py-8 text-center flex flex-col items-center gap-2">
                  <MapPin className="w-8 h-8 text-slate-200" />
                  <p className="text-slate-400 font-bold text-xs">Nenhuma sala vinculada ao serviço deste fluxo</p>
                </div>
              )}
            </div>
          </div>
          {error && <p role="alert" className="text-xs font-bold text-red-500">{error}</p>}
        </div>
        <DialogFooter className="p-6 border-t bg-white shrink-0">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={() => onSave({ ...values, name: values.name.trim() })} disabled={!!error || saving}>
            {saving ? 'Salvando…' : 'Salvar etapa'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
