import React, { useState } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Building2, Plus, Trash2, CheckCircle, XCircle, Pencil } from 'lucide-react';
import { Unit, adminService } from '@/services/adminService';
import { UnitSchema } from '@/shared/types';
import { formatCNPJ, formatPhone } from '@/shared/validationUtils';
import { useAlert } from '@/hooks/useAlert';
import { isInUse } from '@/lib/inUseError';
import { z } from 'zod';

interface AdminUnitsProps {
  units: Unit[];
  onRefresh: () => void;
}

export const AdminUnits: React.FC<AdminUnitsProps> = ({ units, onRefresh }) => {
  const [openDialog, setOpenDialog] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [formData, setFormData] = useState<Partial<Unit>>({
    name: '', cnpj: '', address: '', phone: '', description: '', logo_url: ''
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { confirm, showAlert, alertModal } = useAlert();

  const handleOpenCreate = () => {
    setEditingUnit(null);
    setFormData({ name: '', cnpj: '', address: '', phone: '', description: '', logo_url: '' });
    setErrors({});
    setOpenDialog(true);
  };

  const handleOpenEdit = (unit: Unit) => {
    if (editingUnit?.id === unit.id) { setOpenDialog(true); return; }
    setEditingUnit(unit);
    setFormData(unit);
    setOpenDialog(true);
  };

  const handleSubmit = async () => {
    try {
      setErrors({});
      UnitSchema.parse({ ...formData, id: editingUnit?.id || 0 });
      if (editingUnit && editingUnit.id !== undefined) {
        await adminService.updateUnit(editingUnit.id, formData);
      } else {
        await adminService.createUnit(formData);
      }
      setOpenDialog(false);
      onRefresh();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        error.errors.forEach((err) => { if (err.path[0]) newErrors[err.path[0].toString()] = err.message; });
        setErrors(newErrors);
      } else {
        console.error('Error saving unit:', error);
      }
    }
  };

  const handleDelete = (id: number) => {
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir esta unidade? Esta ação não pode ser desfeita.', async () => {
      try { await adminService.deleteUnit(id); onRefresh(); }
      catch (error) {
        // 409 IN_USE: tem histórico/vínculos (o banco barra a exclusão); a mensagem do servidor orienta a desativar.
        console.error('Error deleting unit:', error);
        showAlert({
          title: 'Não foi possível excluir',
          description: isInUse(error) ? error.message : 'Erro ao excluir unidade.',
          type: 'error',
        });
      }
    });
  };

  const handleToggleActive = async (id: number) => {
    try { await adminService.toggleUnit(id); onRefresh(); }
    catch (error) { console.error('Error toggling unit:', error); }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Unidades de Atendimento</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">{units.length} unidade{units.length !== 1 ? 's' : ''} cadastrada{units.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-blue-200 hover:-translate-y-0.5 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" />
          Nova Unidade
        </button>
      </div>

      {units.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-sky-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-sky-100 flex items-center justify-center mb-4">
            <Building2 className="w-10 h-10 text-sky-600" />
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhuma Unidade Configurada</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Cadastre sua primeira unidade de atendimento para começar</p>
          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-500 to-blue-600 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Criar Primeira Unidade
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {units.map((unit) => (
            <div key={unit.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                {/* Avatar + Info */}
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-sky-100 border border-sky-200/60 flex items-center justify-center shrink-0 overflow-hidden">
                    {unit.logo_url
                      ? <img src={unit.logo_url} alt={unit.name} className="w-8 h-8 sm:w-10 sm:h-10 object-contain" />
                      : <Building2 className="w-5 h-5 sm:w-6 sm:h-6 text-sky-600" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h4 className="font-black text-slate-800 text-sm sm:text-base leading-none truncate">{unit.name}</h4>
                      {unit.is_active === 1
                        ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
                            <CheckCircle className="w-3 h-3" /> Ativo
                          </span>
                        : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-black uppercase tracking-wider border border-slate-200">
                            <XCircle className="w-3 h-3" /> Inativo
                          </span>
                      }
                    </div>
                    {unit.description && <p className="text-xs text-slate-500 font-medium mb-1 truncate">{unit.description}</p>}
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
                      {unit.cnpj && <span className="text-[10px] text-slate-400 font-medium">CNPJ: {unit.cnpj}</span>}
                      {unit.phone && <span className="text-[10px] text-slate-400 font-medium">Tel: {unit.phone}</span>}
                      {unit.address && <span className="text-[10px] text-slate-400 font-medium truncate max-w-full">{unit.address}</span>}
                    </div>
                  </div>
                </div>
              </div>
              {/* Actions */}
              <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100/80 flex-wrap">
                <button
                  onClick={() => unit.id !== undefined && handleToggleActive(unit.id)}
                  className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all"
                >
                  {unit.is_active === 1 ? 'Desativar' : 'Ativar'}
                </button>
                <button
                  onClick={() => handleOpenEdit(unit)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => unit.id !== undefined && handleDelete(unit.id)}
                  aria-label={`Excluir ${unit.name}`}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="w-[94vw] sm:w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <DialogHeader>
            <DialogTitle className="font-black text-slate-800">{editingUnit ? 'Editar Unidade' : 'Criar Nova Unidade'}</DialogTitle>
            <DialogDescription>Adicione ou atualize as informações da unidade.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome da Unidade *</Label>
              <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Matriz Centro" className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.name ? 'border-red-400' : ''}`} />
              {errors.name && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.name}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">CNPJ</Label>
              <Input value={formData.cnpj || ''} onChange={(e) => setFormData({ ...formData, cnpj: formatCNPJ(e.target.value) })} placeholder="00.000.000/0000-00" maxLength={18} className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.cnpj ? 'border-red-400' : ''}`} />
              {errors.cnpj && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.cnpj}</p>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Telefone</Label>
                <Input value={formData.phone || ''} onChange={(e) => setFormData({ ...formData, phone: formatPhone(e.target.value) })} placeholder="(00) 00000-0000" maxLength={15} className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.phone ? 'border-red-400' : ''}`} />
                {errors.phone && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.phone}</p>}
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Logo (URL)</Label>
                <Input value={formData.logo_url || ''} onChange={(e) => setFormData({ ...formData, logo_url: e.target.value })} placeholder="https://exemplo.com/logo.png" className="h-11 rounded-xl border-slate-200 bg-slate-50" />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Endereço</Label>
              <Input value={formData.address || ''} onChange={(e) => setFormData({ ...formData, address: e.target.value })} placeholder="Rua, número, bairro..." className="h-11 rounded-xl border-slate-200 bg-slate-50" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Descrição</Label>
              <Input value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Breve descrição" className="h-11 rounded-xl border-slate-200 bg-slate-50" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim()} className="bg-gradient-to-r from-sky-500 to-blue-600 text-white font-black">
              {editingUnit ? 'Atualizar Unidade' : 'Criar Unidade'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
