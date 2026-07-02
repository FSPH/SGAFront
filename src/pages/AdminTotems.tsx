import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Terminal, ExternalLink, Plus, Trash2, Settings, MonitorSmartphone, ArrowLeft } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { apiClient } from '@/lib/apiClient';
import { useAlert } from '@/hooks/useAlert';
import { useWebSocket } from '@/hooks/useWebSocket';

interface Unit {
  id: number;
  name: string;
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
  const navigate = useNavigate();
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [totems, setTotems] = useState<Totem[]>([]);
  const [loading, setLoading] = useState(true);
  const [manageTotem, setManageTotem] = useState<Totem | null>(null);
  const [selectedServices, setSelectedServices] = useState<number[]>([]);
  const { confirm, alertModal, showAlert } = useAlert();
  const [onlineTotems, setOnlineTotems] = useState<Record<number, number>>({});

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createTotemUnitId, setCreateTotemUnitId] = useState<number | null>(null);
  const [createTotemName, setCreateTotemName] = useState('');
  const [createTotemServices, setCreateTotemServices] = useState<number[]>([]);

  useWebSocket((message) => {
    if (message.type === 'totem_heartbeat' && message.totem_id) {
      const tid = Number(message.totem_id);
      if (!isNaN(tid)) {
        setOnlineTotems(prev => ({ ...prev, [tid]: Date.now() }));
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
          if (now - timestamp > 20000) { delete nextState[parseInt(idStr)]; changed = true; }
        });
        return changed ? nextState : prev;
      });
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => { fetchData(); }, []);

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

  const handleOpenCreateTotem = () => {
    setCreateTotemUnitId(units.length > 0 ? units[0].id : null);
    setCreateTotemName('');
    setCreateTotemServices([]);
    setIsCreateModalOpen(true);
  };

  const handleCreateTotem = async () => {
    if (!createTotemUnitId || !createTotemName.trim()) return;
    try {
      await apiClient('/api/admin/totems', {
        method: 'POST',
        body: JSON.stringify({ unit_id: createTotemUnitId, name: createTotemName.trim(), service_ids: createTotemServices })
      });
      setIsCreateModalOpen(false);
      fetchData();
      showAlert({ title: 'Sucesso', description: 'Totem criado com sucesso!', type: 'success' });
    } catch (error) {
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
      showAlert({ title: 'Erro', description: 'Não foi possível salvar os serviços.', type: 'error' });
    }
  };

  const handleDeleteTotem = (id: number) => {
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir este totem?', async () => {
      try {
        await apiClient(`/api/admin/totems/${id}`, { method: 'DELETE' });
        fetchData();
      } catch (error) { console.error('Error deleting totem:', error); }
    });
  };

  const getUnitServices = (unitId: number) => services.filter(s => s.unit_id === unitId);
  const getUnitName = (unitId: number) => units.find(u => u.id === unitId)?.name || 'Unidade Desconhecida';
  const getTotemServices = (totem: Totem) =>
    totem.services && totem.services.length > 0
      ? totem.services.map(sid => services.find(s => s.id === sid)).filter(Boolean) as Service[]
      : [];
  const getTotemUrl = (totem: Totem) => `${window.location.origin}/totem/${totem.unit_id}?totemId=${totem.id}`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-sky-50">
      <div className="container mx-auto px-4 py-8 max-w-7xl">

        {/* Header — idêntico ao DisplayPanelsList */}
        <div className="mb-8">
          <Button
            variant="ghost"
            onClick={() => navigate('/')}
            className="mb-4 hover:bg-white/50"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar ao Início
          </Button>

          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg">
              <Terminal className="w-8 h-8 text-white" />
            </div>
            <div className="flex-1">
              <h1 className="text-4xl font-bold text-gray-800">Totens de Autoatendimento</h1>
              <p className="text-lg text-gray-600">Gerencie os totens de cada unidade</p>
            </div>
            <Button
              onClick={handleOpenCreateTotem}
              className="bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 shadow-lg font-bold"
            >
              <Plus className="w-4 h-4 mr-2" /> Novo Totem
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <div className="w-16 h-16 border-4 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-gray-600">Carregando totens...</p>
            </div>
          </div>
        ) : totems.length === 0 ? (
          <Card className="border-2 border-dashed shadow-lg">
            <CardContent className="pt-16 pb-16 text-center">
              <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-6">
                <Terminal className="w-10 h-10 text-gray-400" />
              </div>
              <h3 className="text-2xl font-bold text-gray-800 mb-2">Nenhum totem criado</h3>
              <p className="text-gray-600 mb-6 max-w-md mx-auto">
                Crie totens de autoatendimento para as suas unidades
              </p>
              <Button onClick={handleOpenCreateTotem} className="bg-sky-600 hover:bg-sky-700">
                Criar Primeiro Totem
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {totems.map((totem) => {
              const isOnline = !!onlineTotems[totem.id];
              const totemServices = getTotemServices(totem);

              return (
                <Card
                  key={totem.id}
                  className="border-2 shadow-lg md:hover:shadow-2xl transition-all duration-300 md:hover:-translate-y-1 bg-white"
                >
                  {/* Card Header — azul, idêntico ao de painéis */}
                  <CardHeader className="bg-gradient-to-br from-sky-500 to-blue-600 text-white py-5 px-6 rounded-t-xl">
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-12 h-12 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Terminal className="w-6 h-6" />
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge className={`text-[10px] font-black border-0 ${isOnline ? 'bg-emerald-400/40 text-white' : 'bg-white/20 text-white border-white/30'}`}>
                          {isOnline ? '● Online' : '○ Offline'}
                        </Badge>
                        <Badge className="bg-white/20 text-white border-white/30">
                          ID: {totem.id}
                        </Badge>
                      </div>
                    </div>
                    <CardTitle className="text-xl">{totem.name}</CardTitle>
                  </CardHeader>

                  {/* Card Body — idêntico ao de painéis */}
                  <CardContent className="pt-6 space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Unidade:</span>
                        <Badge variant="outline">{getUnitName(totem.unit_id)}</Badge>
                      </div>

                      <div className="flex flex-col gap-1 text-sm border-t pt-2 mt-2">
                        <span className="text-gray-600 font-semibold">Serviços Vinculados:</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {totemServices.length > 0 ? (
                            totemServices.map((s) => (
                              <Badge key={s.id} variant="secondary" className="text-[10px]">
                                {s.name}
                              </Badge>
                            ))
                          ) : (
                            <Badge variant="secondary" className="text-[10px] bg-slate-100 text-slate-650">
                              Todos os serviços da unidade
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Botões de ação admin */}
                    <div className="flex gap-2 pt-2 border-t">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 text-slate-600 hover:bg-slate-100"
                        onClick={() => { setManageTotem(totem); setSelectedServices(totem.services || []); }}
                      >
                        <Settings className="w-3.5 h-3.5 mr-1.5" /> Configurar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-600 hover:bg-red-50 px-3"
                        onClick={() => handleDeleteTotem(totem.id)}
                        title="Excluir Totem"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>

                    {/* Botão principal — azul, idêntico ao de painéis */}
                    <Button
                      onClick={() => window.open(getTotemUrl(totem), '_blank')}
                      className="w-full bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 shadow-lg"
                    >
                      <ExternalLink className="w-4 h-4 mr-2" />
                      Abrir Totem
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Info Card — idêntico ao de painéis */}
        {totems.length > 0 && (
          <Card className="mt-8 border-2 bg-gradient-to-br from-sky-50 to-blue-50">
            <CardContent className="pt-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <MonitorSmartphone className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-gray-800 mb-2">Como usar os totens</h3>
                  <ul className="space-y-2 text-gray-700">
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>Clique em "Abrir Totem" para visualizar em nova aba</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>Use em telas ou TVs dedicadas para exibição das chamadas</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>Gerencie painéis no Painel de Gestão (aba Totens)</span>
                    </li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {alertModal}

      {/* Modal de Criação */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Criar Novo Totem</DialogTitle>
            <DialogDescription>Insira o nome, selecione a unidade e os serviços.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <label htmlFor="totem-unit" className="text-xs font-black text-slate-600 uppercase tracking-wider">Unidade *</label>
              <select
                id="totem-unit"
                className="w-full h-11 px-3 py-2 bg-white border border-slate-200 rounded-md text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                value={createTotemUnitId || ''}
                onChange={(e) => { setCreateTotemUnitId(Number(e.target.value)); setCreateTotemServices([]); }}
              >
                <option value="" disabled>Selecione uma unidade</option>
                {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="totem-name" className="text-xs font-black text-slate-600 uppercase tracking-wider">Nome do Totem *</label>
              <Input
                id="totem-name"
                placeholder="Ex: Totem Principal, Entrada Lateral..."
                value={createTotemName}
                onChange={(e) => setCreateTotemName(e.target.value)}
                className="h-11 text-base shadow-sm"
              />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-black text-slate-600 uppercase tracking-wider block">Serviços (Opcional)</span>
              <p className="text-xs text-slate-500">Se nenhum for selecionado, todos os serviços da unidade estarão disponíveis.</p>
              <div className="grid gap-2 max-h-[30vh] overflow-y-auto pr-1">
                {createTotemUnitId !== null && getUnitServices(createTotemUnitId).map(service => (
                  <div key={service.id} className="flex items-center space-x-2 border p-3 rounded-lg hover:bg-slate-50 transition-colors">
                    <input
                      type="checkbox"
                      id={`create-srv-${service.id}`}
                      checked={createTotemServices.includes(service.id)}
                      onChange={(e) => {
                        if (e.target.checked) setCreateTotemServices(prev => [...prev, service.id]);
                        else setCreateTotemServices(prev => prev.filter(id => id !== service.id));
                      }}
                      className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <label htmlFor={`create-srv-${service.id}`} className="flex-1 text-sm font-medium cursor-pointer flex items-center gap-3">
                      <div className="w-4 h-4 rounded-full" style={{ backgroundColor: service.color }}></div>
                      {service.name}
                    </label>
                  </div>
                ))}
                {createTotemUnitId !== null && getUnitServices(createTotemUnitId).length === 0 && (
                  <p className="text-sm text-slate-500 italic text-center py-4">Nenhum serviço cadastrado nesta unidade.</p>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateTotem} disabled={!createTotemName.trim() || !createTotemUnitId}
              className="bg-emerald-600 hover:bg-emerald-700"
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
              Selecione os serviços para <strong>{manageTotem?.name}</strong>. Se nenhum for selecionado, todos os serviços da unidade aparecerão.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 max-h-[50vh] overflow-y-auto">
            {manageTotem && getUnitServices(manageTotem.unit_id).map(service => (
              <div key={service.id} className="flex items-center space-x-2 border p-3 rounded-lg hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  id={`srv-${service.id}`}
                  checked={selectedServices.includes(service.id)}
                  onChange={(e) => {
                    if (e.target.checked) setSelectedServices(prev => [...prev, service.id]);
                    else setSelectedServices(prev => prev.filter(id => id !== service.id));
                  }}
                  className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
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
            <Button onClick={handleSaveTotemServices} className="bg-emerald-600 hover:bg-emerald-700">Salvar Configuração</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
