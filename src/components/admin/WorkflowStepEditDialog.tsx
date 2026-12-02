import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Room } from '@/shared/types';
import WorkflowStepFields from './WorkflowStepFields';
import { StepValues, validateStep } from './workflowStepLogic';

interface Props {
  title: string;
  initial: StepValues;
  rooms: Room[];
  saving?: boolean;
  onSave: (values: StepValues) => void | Promise<void>;
  onClose: () => void;
}

/**
 * Edição rápida de UMA etapa de um fluxo já salvo (nome, opcional, salas), direto do cartão, sem recriar o fluxo.
 * Renderize condicionalmente: o estado nasce de `initial` a cada abertura.
 */
export default function WorkflowStepEditDialog({ title, initial, rooms, saving, onSave, onClose }: Props) {
  const [values, setValues] = useState<StepValues>(initial);
  const error = validateStep(values);

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 border-b bg-white shrink-0">
          <DialogTitle className="font-black text-slate-800">{title}</DialogTitle>
          <DialogDescription>Altere o nome, se a etapa pode ser pulada e onde ela é atendida.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
          <WorkflowStepFields values={values} onChange={setValues} rooms={rooms} hasService />
          {error && <p role="alert" className="mt-4 text-xs font-bold text-red-500">{error}</p>}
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
