import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2, Pencil, CheckCircle, XCircle } from 'lucide-react';
import { PriorityType, adminService } from '@/services/adminService';
import { useAlert } from '@/hooks/useAlert';
import { isSystemPriority } from '@/utils/priorityTypes';

interface AdminPrioritiesProps {
  priorities: PriorityType[];
  onRefresh: () => void;
}

export const AdminPriorities: React.FC<AdminPrioritiesProps> = ({ priorities, onRefresh }) => {
  const [openDialog, setOpenDialog] = useState(false);
  const [editingPriority, setEditingPriority] = useState<PriorityType | null>(null);
  const [formData, setFormData] = useState<Partial<PriorityType>>({
    name: '', description: '', emoji: '', code: '', display_order: 0, priority_level: 1
  });
  const { confirm, alertModal } = useAlert();

  const handleOpenCreate = () => {
    setEditingPriority(null);
    setFormData({ name: '', description: '', emoji: '', code: '', display_order: priorities.length, priority_level: 1 });
    setOpenDialog(true);
  };

  const handleOpenEdit = (p: PriorityType) => {
    if (editingPriority?.id === p.id) { setOpenDialog(true); return; }
    setEditingPriority(p);
    setFormData(p);
    setOpenDialog(true);
  };

  const handleSubmit = async () => {
    try {
      if (editingPriority && editingPriority.id) {
        await adminService.updatePriorityType(editingPriority.id, formData);
      } else {
        await adminService.createPriorityType(formData);
      }
      setOpenDialog(false);
      onRefresh();
    } catch (error) {
      console.error('Error saving priority:', error);
    }
  };

  const handleDelete = (id: number) => {
    if (isSystemPriority(priorities.find((p) => p.id === id)?.code)) return;
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir esta prioridade? Isso pode afetar a triagem de novos pacientes.', async () => {
      try { await adminService.deletePriorityType(id); onRefresh(); }
      catch (error) { console.error('Error deleting priority:', error); }
    });
  };

  const handleToggle = async (id: number) => {
    if (isSystemPriority(priorities.find((p) => p.id === id)?.code)) return;
    try { await adminService.togglePriorityType(id); onRefresh(); }
    catch (error) { console.error('Error toggling priority:', error); }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Níveis de Prioridade</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">{priorities.length} prioridade{priorities.length !== 1 ? 's' : ''} configurada{priorities.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-orange-200 hover:-translate-y-0.5 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" />
          Nova Prioridade
        </button>
      </div>

      {priorities.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-amber-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-amber-100 flex items-center justify-center mb-4 text-4xl">
            ⭐
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhuma Prioridade Configurada</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Configure os níveis de prioridade (ex: Idoso, Gestante, Normal) para triagem</p>
          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Criar Primeira Prioridade
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {priorities.map((p) => (
            <div key={p.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                {/* Icon + Info */}
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="text-2xl sm:text-3xl bg-amber-50 border border-amber-200/60 w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center rounded-xl shrink-0">
                    {p.emoji || '✨'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <h4 className="font-black text-slate-800 text-sm sm:text-base leading-none truncate">{p.name}</h4>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-black uppercase tracking-wider border border-slate-200">
                        Cód: {p.code}
                      </span>
                      {isSystemPriority(p.code) && (
                        <span title="Tipo do sistema: usado nas senhas do check-in de agendamentos" className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-[10px] font-black uppercase tracking-wider border border-indigo-200">
                          Sistema
                        </span>
                      )}
                    </div>
                    {p.description && <p className="text-xs text-slate-500 font-medium mb-2 leading-relaxed">{p.description}</p>}
                    <div className="flex flex-wrap gap-1.5">
                      {p.is_active === 1
                        ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
                            <CheckCircle className="w-3 h-3" /> Ativo
                          </span>
                        : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-black uppercase tracking-wider border border-slate-200">
                            <XCircle className="w-3 h-3" /> Inativo
                          </span>
                      }
                      <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 text-[10px] font-black border border-amber-200">
                        Nível {p.priority_level}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-bold border border-slate-200">
                        Ordem {p.display_order}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              {/* Actions */}
              <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100/80 flex-wrap">
                {!isSystemPriority(p.code) && (
                  <button onClick={() => p.id && handleToggle(p.id)} className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all">
                    {p.is_active === 1 ? 'Desativar' : 'Ativar'}
                  </button>
                )}
                <button onClick={() => handleOpenEdit(p)} aria-label={`Editar ${p.name}`} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {!isSystemPriority(p.code) && (
                  <button onClick={() => p.id && handleDelete(p.id)} aria-label={`Excluir ${p.name}`} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 transition-all">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="w-[94vw] sm:w-full sm:max-w-md max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <DialogHeader>
            <DialogTitle className="font-black text-slate-800">{editingPriority ? 'Editar Prioridade' : 'Nova Prioridade'}</DialogTitle>
            <DialogDescription>Configure as regras de atendimento prioritário.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-4 gap-4">
              <div className="space-y-2 col-span-3">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome *</Label>
                <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Idoso" className="h-11 rounded-xl border-slate-200 bg-slate-50" />
              </div>
              <div className="space-y-2 col-span-1">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Emoji</Label>
                <Input value={formData.emoji || ''} onChange={(e) => setFormData({ ...formData, emoji: e.target.value })} className="h-11 rounded-xl border-slate-200 bg-slate-50 text-center text-xl" maxLength={2} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="priority-code" className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Código Único</Label>
                <Input id="priority-code" disabled={!!editingPriority && isSystemPriority(editingPriority.code)} value={formData.code || ''} onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })} placeholder="Ex: IDOSO" className="h-11 rounded-xl border-slate-200 bg-slate-50 font-mono font-bold uppercase tracking-widest" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nível de Prioridade</Label>
                <Input type="number" value={formData.priority_level} onChange={(e) => setFormData({ ...formData, priority_level: parseInt(e.target.value) || 1 })} className="h-11 rounded-xl border-slate-200 bg-slate-50 font-bold" />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Descrição</Label>
              <Input value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Breve descrição legal" className="h-11 rounded-xl border-slate-200 bg-slate-50" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Ordem de Exibição</Label>
              <Input type="number" value={formData.display_order} onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value) || 0 })} className="h-11 rounded-xl border-slate-200 bg-slate-50 font-bold" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim() || !formData.code?.trim()} className="bg-gradient-to-r from-amber-500 to-orange-500 text-white font-black">
              {editingPriority ? 'Atualizar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
