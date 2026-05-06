import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2 } from 'lucide-react';
import { PriorityType, adminService } from '@/services/adminService';
import { useAlert } from '@/hooks/useAlert';

interface AdminPrioritiesProps {
  priorities: PriorityType[];
  onRefresh: () => void;
}

export const AdminPriorities: React.FC<AdminPrioritiesProps> = ({ priorities, onRefresh }) => {
  const [openDialog, setOpenDialog] = useState(false);
  const [editingPriority, setEditingPriority] = useState<PriorityType | null>(null);
  const [formData, setFormData] = useState<Partial<PriorityType>>({
    name: '', description: '', emoji: '', code: '', display_order: 0, priority_level: 1
  });  const { confirm, alertModal } = useAlert();

  const handleOpenCreate = () => {
    setEditingPriority(null);
    setFormData({ name: '', description: '', emoji: '', code: '', display_order: priorities.length, priority_level: 1 });
    setOpenDialog(true);
  };

  const handleOpenEdit = (p: PriorityType) => {
    if (editingPriority?.id === p.id) {
      setOpenDialog(true);
      return;
    }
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
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir esta prioridade? Isso pode afetar a triagem de novos pacientes.',
      async () => {
        try {
          await adminService.deletePriorityType(id);
          onRefresh();
        } catch (error) {
          console.error('Error deleting priority:', error);
        }
      }
    );
  };

  const handleToggle = async (id: number) => {
    try {
      await adminService.togglePriorityType(id);
      onRefresh();
    } catch (error) {
      console.error('Error toggling priority:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-xl font-bold">Níveis de Prioridade</h3>
        <Button onClick={handleOpenCreate} className="bg-orange-600 hover:bg-orange-700 text-white">
          <Plus className="w-4 h-4 mr-2" />
          Nova Prioridade
        </Button>
      </div>

      {priorities.length === 0 ? (
        <Card className="border-2 border-dashed">
          <CardContent className="pt-12 pb-12 text-center">
            <div className="mb-6">
              <div className="w-24 h-24 mx-auto rounded-full bg-orange-100 flex items-center justify-center mb-4">
                <Plus className="w-12 h-12 text-orange-600" />
              </div>
              <h3 className="text-2xl font-bold mb-2">Nenhuma Prioridade Configurada</h3>
              <p className="text-gray-600 mb-6">Configure os níveis de prioridade (ex: Idoso, Gestante, Normal) para triagem</p>
              <Button onClick={handleOpenCreate} className="bg-orange-600 hover:bg-orange-700 text-white">
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeira Prioridade
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {priorities.map((p) => (
            <Card key={p.id} className="border-2">
              <CardContent className="pt-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-4">
                    <div className="text-3xl bg-slate-100 w-12 h-12 flex items-center justify-center rounded-xl border border-slate-200">
                      {p.emoji || '✨'}
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg flex items-center gap-2 mb-1">
                        {p.name}
                        <Badge variant="outline" className="text-xs">Código: {p.code}</Badge>
                      </h4>
                      <p className="text-sm text-gray-600 mb-2">{p.description}</p>
                      <div className="flex gap-2">
                        {p.is_active === 1 ? (
                          <Badge className="bg-green-500 hover:bg-green-600 text-white border-0">Ativo</Badge>
                        ) : (
                          <Badge variant="outline">Inativo</Badge>
                        )}
                        <Badge variant="secondary">Nível: {p.priority_level}</Badge>
                        <Badge variant="outline">Ordem: {p.display_order}</Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => p.id && handleToggle(p.id)}>
                      {p.is_active === 1 ? 'Desativar' : 'Ativar'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleOpenEdit(p)}>Editar</Button>
                    <Button variant="outline" size="sm" onClick={() => p.id && handleDelete(p.id)} className="text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingPriority ? 'Editar Prioridade' : 'Nova Prioridade'}</DialogTitle>
            <DialogDescription>Configure as regras de atendimento prioritário.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-4 gap-4">
              <div className="space-y-2 col-span-3">
                <Label>Nome *</Label>
                <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Idoso" />
              </div>
              <div className="space-y-2 col-span-1 text-center">
                <Label>Emoji</Label>
                <Input value={formData.emoji || ''} onChange={(e) => setFormData({ ...formData, emoji: e.target.value })} className="text-center text-xl" maxLength={2} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Código Único (Cuidado!)</Label>
                <Input value={formData.code || ''} onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })} placeholder="Ex: IDOSO" />
              </div>
              <div className="space-y-2">
                <Label>Nível de Prioridade</Label>
                <Input type="number" value={formData.priority_level} onChange={(e) => setFormData({ ...formData, priority_level: parseInt(e.target.value) || 1 })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Breve descrição legal" />
            </div>
            <div className="space-y-2">
              <Label>Ordem de Exibição</Label>
              <Input type="number" value={formData.display_order} onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value) || 0 })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim() || !formData.code?.trim()} className="bg-orange-600 text-white">
              {editingPriority ? 'Atualizar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
