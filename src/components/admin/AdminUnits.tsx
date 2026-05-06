import React, { useState } from 'react';
import { Card, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Badge } from '../ui/badge';
import { Building2, Plus, Trash2 } from 'lucide-react';
import { Unit, adminService } from '@/services/adminService';
import { maskCNPJ, maskPhone } from '../../lib/masks';
import { useAlert } from '@/hooks/useAlert';

interface AdminUnitsProps {
  units: Unit[];
  onRefresh: () => void;
}

export const AdminUnits: React.FC<AdminUnitsProps> = ({ units, onRefresh }) => {
  const [openDialog, setOpenDialog] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [formData, setFormData] = useState<Partial<Unit>>({
    name: '', cnpj: '', address: '', phone: '', description: '', logo_url: ''
  });  const { confirm, alertModal } = useAlert();

  const handleOpenCreate = () => {
    setEditingUnit(null);
    setFormData({ name: '', cnpj: '', address: '', phone: '', description: '', logo_url: '' });
    setOpenDialog(true);
  };

  const handleOpenEdit = (unit: Unit) => {
    if (editingUnit?.id === unit.id) {
      setOpenDialog(true);
      return;
    }
    setEditingUnit(unit);
    setFormData(unit);
    setOpenDialog(true);
  };

  const handleSubmit = async () => {
    try {
      if (editingUnit) {
        await adminService.updateUnit(editingUnit.id, formData);
      } else {
        await adminService.createUnit(formData);
      }
      setOpenDialog(false);
      onRefresh();
    } catch (error) {
      console.error('Error saving unit:', error);
    }
  };

  const handleDelete = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir esta unidade? Esta ação não pode ser desfeita.',
      async () => {
        try {
          await adminService.deleteUnit(id);
          onRefresh();
        } catch (error) {
          console.error('Error deleting unit:', error);
        }
      }
    );
  };

  const handleToggleActive = async (id: number) => {
    try {
      await adminService.toggleUnit(id);
      onRefresh();
    } catch (error) {
      console.error('Error toggling unit:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-xl font-bold">Unidades de Atendimento</h3>
        <Button onClick={handleOpenCreate} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" />
          Nova Unidade
        </Button>
      </div>

      {units.length === 0 ? (
        <Card className="border-2 border-dashed">
          <CardContent className="pt-12 pb-12 text-center">
            <div className="mb-6">
              <div className="w-24 h-24 mx-auto rounded-full bg-blue-100 flex items-center justify-center mb-4">
                <Building2 className="w-12 h-12 text-blue-600" />
              </div>
              <h3 className="text-2xl font-bold mb-2">Nenhuma Unidade Configurada</h3>
              <p className="text-gray-600 mb-6">Cadastre sua primeira unidade de atendimento para começar</p>
              <Button onClick={handleOpenCreate} className="bg-blue-600 hover:bg-blue-700">
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeira Unidade
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {units.map((unit) => (
            <Card key={unit.id} className="border-2">
              <CardContent className="pt-6">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-start gap-3 flex-1">
                    <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                      {unit.logo_url ? (
                        <img src={unit.logo_url} alt={unit.name} className="w-10 h-10 object-contain rounded-full" />
                      ) : (
                        <Building2 className="w-6 h-6 text-blue-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-lg truncate">{unit.name}</h3>
                        {unit.is_active === 1 ? (
                          <Badge className="bg-green-500 hover:bg-green-600 text-white border-0">Ativo</Badge>
                        ) : (
                          <Badge variant="outline">Inativo</Badge>
                        )}
                      </div>
                      {unit.description && <p className="text-sm text-gray-600 mb-2">{unit.description}</p>}
                      {unit.cnpj && <p className="text-xs text-gray-500">CNPJ: {unit.cnpj}</p>}
                      {unit.address && <p className="text-xs text-gray-500">{unit.address}</p>}
                      {unit.phone && <p className="text-xs text-gray-500">Tel: {unit.phone}</p>}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button variant="outline" size="sm" onClick={() => handleToggleActive(unit.id)}>
                      {unit.is_active === 1 ? 'Desativar' : 'Ativar'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleOpenEdit(unit)}>Editar</Button>
                    <Button variant="outline" size="sm" onClick={() => handleDelete(unit.id)} className="text-red-600 hover:bg-red-50">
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
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingUnit ? 'Editar Unidade' : 'Criar Nova Unidade'}</DialogTitle>
            <DialogDescription>Adicione ou atualize as informações da unidade.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome da Unidade *</Label>
              <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Matriz Centro" />
            </div>
            <div className="space-y-2">
              <Label>CNPJ</Label>
              <Input value={formData.cnpj || ''} onChange={(e) => setFormData({ ...formData, cnpj: maskCNPJ(e.target.value) })} placeholder="00.000.000/0000-00" maxLength={18} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input value={formData.phone || ''} onChange={(e) => setFormData({ ...formData, phone: maskPhone(e.target.value) })} placeholder="(00) 00000-0000" maxLength={15} />
              </div>
              <div className="space-y-2">
                <Label>Logo (URL)</Label>
                <Input value={formData.logo_url || ''} onChange={(e) => setFormData({ ...formData, logo_url: e.target.value })} placeholder="https://exemplo.com/logo.png" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Endereço</Label>
              <Input value={formData.address || ''} onChange={(e) => setFormData({ ...formData, address: e.target.value })} placeholder="Rua, número, bairro..." />
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Breve descrição" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim()} className="bg-blue-600 hover:bg-blue-700">
              {editingUnit ? 'Atualizar Unidade' : 'Criar Unidade'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
