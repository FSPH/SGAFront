import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Copy, ExternalLink, MonitorSmartphone, Check, Plus, Trash2, Terminal, Settings } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { apiClient } from '@/lib/apiClient';
import { useAlert } from '@/hooks/useAlert';
import { useWebSocket } from '@/hooks/useWebSocket';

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
  services?: number[];
}

export default function AdminTotems() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [totems, setTotems] = useState<Totem[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [manageTotem, setManageTotem] = useState<Totem | null>(null);
  const [selectedServices, setSelectedServices] = useState<number[]>([]);
  const { confirm, alertModal, showAlert } = useAlert();
  const [onlineTotems, setOnlineTotems] = useState<Record<number, number>>({});

  // States for new totem modal creation
  const [createTotemUnitId, setCreateTotemUnitId] = useState<number | null>(null);
  const [createTotemName, setCreateTotemName] = useState('');
  const [createTotemServices, setCreateTotemServices] = useState<number[]>([]);

  useWebSocket((message) => {
    if (message.type === 'totem_heartbeat' && message.totem_id) {
      const tid = Number(message.totem_id);
      if (!isNaN(tid)) {
        setOnlineTotems(prev => ({
          ...prev,
          [tid]: Date.now()
        }));
      }
    }
  });

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setOnlineTotems(prev => {
        const nextState = { ...prev };
        let changed = false;
        Object.entries(nextState).forEach(([idStr, timestamp]) => {
          if (now - timestamp > 20000) {
            delete nextState[parseInt(idStr)];
            changed = true;
          }
        });
        return changed ? nextState : prev;
      });
    }, 4000);
    return () => clearInterval(interval);
  }, []);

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

  const handleOpenCreateTotem = (unitId: number) => {
    setCreateTotemUnitId(unitId);
    setCreateTotemName('');
    setCreateTotemServices([]);
  };

  const handleCreateTotem = async () => {
    if (!createTotemUnitId || !createTotemName.trim() || createTotemServices.length === 0) return;
    try {
      await apiClient('/api/admin/totems', {
        method: 'POST',
        body: JSON.stringify({
          unit_id: createTotemUnitId,
          name: createTotemName.trim(),
          service_ids: createTotemServices
        })
      });
      setCreateTotemUnitId(null);
      fetchData();
      showAlert({ title: 'Sucesso', description: 'Totem criado com sucesso!', type: 'success' });
    } catch (error) {
      console.error('Error creating totem:', error);
      showAlert({ title: 'Erro', description: 'Não foi possível criar o totem.', type: 'error' });
    }
  };

  const handleSaveTotemServices = async () => {
    if (!manageTotem) return;
    try {
      await apiClient(`/api/admin/totems/${manageTotem.id}/services`, {
        method: 'POST',
        body: JSON.stringify({ service_ids: selectedServices })
      });
      setManageTotem(null);
      fetchData();
      showAlert({ title: 'Sucesso', description: 'Serviços vinculados com sucesso!', type: 'success' });
    } catch (error) {
      console.error(error);
      showAlert({ title: 'Erro', description: 'Não foi possível salvar os serviços.', type: 'error' });
    }
  };

  const handleDeleteTotem = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir este totem?',
      async () => {
        try {
          await apiClient(`/api/admin/totems/${id}`, { method: 'DELETE' });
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Gestão de Totens</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">Gerencie as unidades e configure os totens físicos de cada local.</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      ) : units.length === 0 ? (
        <Card className="border border-slate-200/50 bg-white/70 backdrop-blur-md rounded-2xl shadow-sm">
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
              <Card key={unit.id} className="border border-slate-200/50 bg-white/70 backdrop-blur-md rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-blue-600 to-purple-600 text-white py-5 px-6">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <CardTitle className="text-xl mb-1 flex items-center gap-3">
                        {unit.logo_url && (
                          <img src={unit.logo_url} alt={unit.name} className="h-10 w-auto object-contain bg-white/20 p-1 rounded" />
                        )}
                        {unit.name}
                      </CardTitle>
                      <CardDescription className="text-white/80 text-sm font-semibold">
                        {unit.cnpj || 'Unidade Operacional'}
                      </CardDescription>
                    </div>
                    <MonitorSmartphone className="w-8 h-8 opacity-50 ml-4" />
                  </div>
                </CardHeader>

                <CardContent className="pt-6 flex-1 flex flex-col space-y-6">
                  {/* Totems Management */}
                  <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-200/80">
                    <div className="flex items-center justify-between mb-6">
                      <h4 className="text-base font-black text-slate-800 flex items-center gap-2 uppercase tracking-wide">
                        <Terminal className="w-5 h-5 text-blue-600" /> Terminais (Totems)
                      </h4>
                      <Button 
                        onClick={() => handleOpenCreateTotem(unit.id)} 
                        className="bg-blue-600 hover:bg-blue-700 h-9 px-4 font-bold shadow-sm flex items-center gap-2"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Novo Totem</span>
                      </Button>
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-4">
                      {unitTotems.map(totem => {
                        const isOnline = !!onlineTotems[totem.id];
                        return (
                          <Card key={totem.id} className={`border-2 transition-all bg-white shadow-sm flex flex-col overflow-hidden rounded-xl ${isOnline ? 'border-emerald-300 shadow-emerald-100/40 shadow-lg' : 'hover:border-blue-300'}`}>
                            <CardContent className="p-4 flex flex-col flex-1">
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2 min-w-0 pr-2">
                                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                                    {isOnline && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
                                    <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                                  </span>
                                  <h5 className="font-bold text-slate-800 text-base truncate" title={totem.name}>{totem.name}</h5>
                                </div>
                                <span className="bg-slate-100 text-slate-500 text-[10px] font-black tracking-widest px-2 py-1 rounded-md shrink-0">
                                  ID: {totem.id}
                                </span>
                              </div>
                              
                              <div className="flex items-center gap-2 mb-4">
                                <p className="text-xs text-slate-500 line-clamp-1 flex-1">
                                  {totem.services?.length ? `${totem.services.length} serviços` : 'Todos os serviços'}
                                </p>
                                <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                                  {isOnline ? 'Online' : 'Offline'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 mt-auto pt-4 border-t border-slate-100 w-full">
                                <Button 
                                  variant="outline" 
                                  size="sm"
                                  className="flex-1 bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:text-blue-800 font-semibold min-w-[110px]"
                                  onClick={() => window.open(`/totem/${unit.id}?totemId=${totem.id}`, '_blank')}
                                >
                                  <ExternalLink className="w-4 h-4 mr-1.5 shrink-0" />
                                  <span className="truncate">Abrir Totem</span>
                                </Button>
                                
                                <div className="flex gap-2 shrink-0">
                                  <Button 
                                    variant="outline" 
                                    size="sm" 
                                    className="px-3 border-slate-200 text-slate-600 hover:bg-slate-100 shrink-0"
                                    onClick={() => {
                                      setManageTotem(totem);
                                      setSelectedServices(totem.services || []);
                                    }}
                                    title="Gerenciar Serviços"
                                  >
                                    <Settings className="w-4 h-4" />
                                  </Button>
                                  <Button 
                                    variant="outline" 
                                    size="sm" 
                                    className="px-3 border-red-100 text-red-600 hover:bg-red-50 hover:border-red-200 shrink-0"
                                    onClick={() => handleDeleteTotem(totem.id)}
                                    title="Excluir Totem"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                      {unitTotems.length === 0 && (
                        <div className="col-span-full text-center py-8 border-2 border-dashed border-slate-200 rounded-xl bg-white/50">
                          <MonitorSmartphone className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                          <p className="text-sm text-slate-500 font-medium">Nenhum totem cadastrado nesta unidade.</p>
                          <p className="text-xs text-slate-400 mt-1">Crie um acima para começar.</p>
                        </div>
                      )}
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
      {alertModal}

      {/* Modal de Criação de Totem */}
      <Dialog open={createTotemUnitId !== null} onOpenChange={(open) => !open && setCreateTotemUnitId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Criar Novo Totem</DialogTitle>
            <DialogDescription>
              Insira o nome do totem e selecione os serviços que ele irá atender.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <label htmlFor="totem-name" className="text-xs font-black text-slate-600 uppercase tracking-wider">
                Nome do Totem *
              </label>
              <Input
                id="totem-name"
                placeholder="Ex: Totem Principal, Entrada Lateral..."
                value={createTotemName}
                onChange={(e) => setCreateTotemName(e.target.value)}
                className="h-11 text-base shadow-sm"
              />
            </div>
            
            <div className="space-y-2">
              <span className="text-xs font-black text-slate-600 uppercase tracking-wider block mb-1">
                Serviços do Totem * (Selecione pelo menos 1)
              </span>
              <div className="grid gap-2 max-h-[40vh] overflow-y-auto pr-1">
                {createTotemUnitId !== null && getUnitServices(createTotemUnitId).map(service => (
                  <div key={service.id} className="flex items-center space-x-2 border p-3 rounded-lg hover:bg-slate-50 transition-colors">
                    <input
                      type="checkbox"
                      id={`create-srv-${service.id}`}
                      checked={createTotemServices.includes(service.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setCreateTotemServices(prev => [...prev, service.id]);
                        } else {
                          setCreateTotemServices(prev => prev.filter(id => id !== service.id));
                        }
                      }}
                      className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <label htmlFor={`create-srv-${service.id}`} className="flex-1 text-sm font-medium cursor-pointer flex items-center gap-3">
                      <div className="w-4 h-4 rounded-full" style={{ backgroundColor: service.color }}></div>
                      {service.name}
                    </label>
                  </div>
                ))}
                {createTotemUnitId !== null && getUnitServices(createTotemUnitId).length === 0 && (
                  <p className="text-sm text-slate-500 italic text-center py-4">
                    Nenhum serviço cadastrado nesta unidade. Cadastre serviços primeiro.
                  </p>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateTotemUnitId(null)}>Cancelar</Button>
            <Button 
              onClick={handleCreateTotem} 
              disabled={!createTotemName.trim() || createTotemServices.length === 0}
            >
              Criar Totem
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Gestão de Serviços */}
      <Dialog open={!!manageTotem} onOpenChange={(open) => !open && setManageTotem(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Serviços do Totem</DialogTitle>
            <DialogDescription>
              Selecione os serviços que devem aparecer no totem <strong>{manageTotem?.name}</strong>. Se nenhum for selecionado, todos os serviços da unidade aparecerão por padrão.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 max-h-[60vh] overflow-y-auto">
            {manageTotem && getUnitServices(manageTotem.unit_id).map(service => (
              <div key={service.id} className="flex items-center space-x-2 border p-3 rounded-lg hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  id={`srv-${service.id}`}
                  checked={selectedServices.includes(service.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedServices(prev => [...prev, service.id]);
                    } else {
                      setSelectedServices(prev => prev.filter(id => id !== service.id));
                    }
                  }}
                  className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor={`srv-${service.id}`} className="flex-1 text-sm font-medium cursor-pointer flex items-center gap-3">
                  <div className="w-4 h-4 rounded-full" style={{ backgroundColor: service.color }}></div>
                  {service.name}
                </label>
              </div>
            ))}
            {manageTotem && getUnitServices(manageTotem.unit_id).length === 0 && (
              <p className="text-sm text-slate-500 italic text-center">Nenhum serviço cadastrado nesta unidade.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManageTotem(null)}>Cancelar</Button>
            <Button onClick={handleSaveTotemServices}>Salvar Configuração</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
