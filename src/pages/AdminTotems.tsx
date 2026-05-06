import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Copy, ExternalLink, MonitorSmartphone, Check, Plus, Trash2, Terminal } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAlert } from '@/hooks/useAlert';

interface Unit {
  id: number;
  name: string;
  logo_url: string | null;
  description: string | null;
  cnpj: string | null;
  address: string | null;
  phone: string | null;
}

interface Service {
  id: number;
  name: string;
  unit_id: number;
  color: string;
}

interface Totem {
  id: number;
  name: string;
  unit_id: number;
}

export default function AdminTotems() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [totems, setTotems] = useState<Totem[]>([]);
  const [newTotemNames, setNewTotemNames] = useState<Record<number, string>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const { confirm, alertModal } = useAlert();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [unitsData, servicesData, totemsData] = await Promise.all([
        apiClient<Unit[]>('/api/admin/units'),
        apiClient<Service[]>('/api/admin/services'),
        apiClient<Totem[]>('/api/admin/totems')
      ]);
      setUnits(unitsData);
      setServices(servicesData);
      setTotems(totemsData);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddTotem = async (unitId: number) => {
    const name = newTotemNames[unitId];
    if (!name?.trim()) return;

    try {
      await fetch('/api/admin/totems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit_id: unitId, name })
      });
      setNewTotemNames(prev => ({ ...prev, [unitId]: '' }));
      fetchData();
    } catch (error) {
      console.error('Error adding totem:', error);
    }
  };

  const handleDeleteTotem = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir este totem?',
      async () => {
        try {
          await fetch(`/api/admin/totems/${id}`, { method: 'DELETE' });
          fetchData();
        } catch (error) {
          console.error('Error deleting totem:', error);
        }
      }
    );
  };

  const getUnitServices = (unitId: number) => services.filter(s => s.unit_id === unitId);
  const getUnitTotems = (unitId: number) => totems.filter(t => t.unit_id === unitId);

  const getTotemUrl = (unitId: number) => `${window.location.origin}/totem/${unitId}`;

  const copyToClipboard = async (unitId: number) => {
    const url = getTotemUrl(unitId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(unitId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      console.error('Error copying to clipboard:', error);
    }
  };

  const openTotem = (unitId: number) => {
    window.open(getTotemUrl(unitId), '_blank');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">Gestão de Totems</h1>
          <p className="text-gray-600">
            Gerencie as unidades e identifique os totems físicos de cada local.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : units.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12">
              <MonitorSmartphone className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600 text-lg mb-2">Nenhuma unidade cadastrada</p>
              <p className="text-gray-500">Cadastre unidades para gerar totems específicos</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {units.map((unit) => {
              const unitServices = getUnitServices(unit.id);
              const unitTotems = getUnitTotems(unit.id);

              return (
                <Card key={unit.id} className="border-2 shadow-lg hover:shadow-xl transition-all flex flex-col">
                  <CardHeader className="bg-gradient-to-r from-blue-600 to-purple-600 text-white py-5 px-6 rounded-t-xl">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-xl mb-1 flex items-center gap-3">
                          {unit.logo_url && (
                            <img src={unit.logo_url} alt={unit.name} className="h-10 w-auto object-contain bg-white/20 p-1 rounded" />
                          )}
                          {unit.name}
                        </CardTitle>
                        <CardDescription className="text-white/80 text-sm">
                          {unit.cnpj || 'Unidade Operacional'}
                        </CardDescription>
                      </div>
                      <MonitorSmartphone className="w-8 h-8 opacity-50 ml-4" />
                    </div>
                  </CardHeader>

                  <CardContent className="pt-6 flex-1 flex flex-col space-y-6">
                    {/* Totems Management */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                      <h4 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
                        <Terminal className="w-4 h-4" /> Terminais (Totems)
                      </h4>
                      
                      <div className="space-y-2 mb-4">
                        {unitTotems.map(totem => (
                          <div key={totem.id} className="flex items-center justify-between bg-white p-2 px-3 rounded-lg border shadow-sm group">
                            <span className="text-sm font-medium text-slate-700">{totem.name}</span>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => handleDeleteTotem(totem.id)}
                              className="h-8 w-8 p-0 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                        {unitTotems.length === 0 && (
                          <p className="text-xs text-slate-400 italic text-center py-2">Nenhum totem identificado</p>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <Input 
                          placeholder="Ex: Totem Entrada" 
                          value={newTotemNames[unit.id] || ''}
                          onChange={(e) => setNewTotemNames(prev => ({ ...prev, [unit.id]: e.target.value }))}
                          className="h-9 text-sm"
                        />
                        <Button size="sm" onClick={() => handleAddTotem(unit.id)} className="shrink-0 bg-slate-800 hover:bg-slate-900">
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Services */}
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Serviços Ativos</h4>
                      {unitServices.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {unitServices.map((service) => (
                            <Badge
                              key={service.id}
                              style={{ backgroundColor: service.color }}
                              className="text-white px-2 py-1"
                            >
                              {service.name}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">Nenhum serviço vinculado</p>
                      )}
                    </div>

                    {/* Link & Quick Actions */}
                    <div className="pt-4 border-t mt-auto">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="flex-1 bg-slate-100 p-2 px-3 rounded-lg border flex items-center justify-between">
                          <code className="text-xs text-slate-600 truncate">{getTotemUrl(unit.id)}</code>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => copyToClipboard(unit.id)}
                            className="h-8 w-8 p-0"
                          >
                            {copiedId === unit.id ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-slate-400" />}
                          </Button>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => openTotem(unit.id)}
                          className="shrink-0 border-blue-200 text-blue-600 hover:bg-blue-50"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      {alertModal}
    </div>
  );
}
