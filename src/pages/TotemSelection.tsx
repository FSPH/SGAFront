import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { MonitorSmartphone, ArrowLeft, Terminal, Building2, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/apiClient';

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

export default function TotemSelection() {
  const navigate = useNavigate();
  const [totems, setTotems] = useState<Totem[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [totemsData, unitsData, servicesData] = await Promise.all([
          apiClient<Totem[]>('/api/admin/totems', { skipAuthRedirect: true }),
          apiClient<Unit[]>('/api/admin/units', { skipAuthRedirect: true }),
          apiClient<Service[]>('/api/admin/services', { skipAuthRedirect: true })
        ]);
        setTotems(totemsData);
        setUnits(unitsData);
        setServices(servicesData);
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleOpenTotem = (unitId: number, totemId: number) => {
    localStorage.setItem('sga_totem_unit_id', unitId.toString());
    localStorage.setItem('sga_totem_id', totemId.toString());
    navigate(`/totem/${unitId}?totemId=${totemId}`);
  };

  const getUnitName = (unitId: number) => {
    return units.find(u => u.id === unitId)?.name || 'Unidade Desconhecida';
  };

  const getServiceName = (serviceId: number) => {
    return services.find(s => s.id === serviceId)?.name || `Serviço ${serviceId}`;
  };

  const getServiceColor = (serviceId: number) => {
    return services.find(s => s.id === serviceId)?.color || '#94a3b8';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-sky-50 p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Header Section */}
        <div className="flex flex-col gap-4">
          <Button 
            variant="ghost" 
            onClick={() => navigate('/')}
            className="w-fit text-slate-600 hover:text-sky-700 hover:bg-sky-50"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar ao Início
          </Button>

          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg">
              <Terminal className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-slate-800 tracking-tight">Totens de Autoatendimento</h1>
              <p className="text-slate-500 font-medium">Selecione um totem para iniciar a operação</p>
            </div>
          </div>
        </div>

        {/* Totems Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {totems.map((totem) => (
            <Card 
              key={totem.id} 
              className="border-0 shadow-lg shadow-slate-200/50 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 bg-white overflow-hidden flex flex-col"
            >
              {/* Card Header (Colored) */}
              <CardHeader className="bg-gradient-to-br from-sky-500 to-blue-600 text-white p-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 opacity-10">
                  <Terminal className="w-32 h-32 transform translate-x-8 -translate-y-8" />
                </div>
                
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                      <Terminal className="w-6 h-6 text-white" />
                    </div>
                    <Badge className="bg-white/20 text-white border-0 backdrop-blur-sm px-3 py-1 text-xs font-black tracking-widest">
                      ID: {totem.id}
                    </Badge>
                  </div>
                  
                  <CardTitle className="text-xl font-bold tracking-tight">
                    {totem.name}
                  </CardTitle>
                </div>
              </CardHeader>

              {/* Card Body */}
              <CardContent className="p-6 flex flex-col flex-1 gap-6">
                
                {/* Unit Info */}
                <div className="flex items-center gap-3 text-sm pb-4 border-b border-slate-100">
                  <div className="p-2 bg-slate-50 rounded-lg">
                    <Building2 className="w-4 h-4 text-slate-400" />
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs font-medium">Unidade de Operação:</p>
                    <p className="font-bold text-slate-700">{getUnitName(totem.unit_id)}</p>
                  </div>
                </div>

                {/* Services Info */}
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-500 mb-3">Serviços Vinculados:</p>
                  <div className="flex flex-wrap gap-2">
                    {totem.services && totem.services.length > 0 ? (
                      totem.services.map(serviceId => (
                        <Badge 
                          key={serviceId}
                          style={{ backgroundColor: getServiceColor(serviceId) }}
                          className="text-white px-2.5 py-1 text-xs shadow-sm border-0"
                        >
                          {getServiceName(serviceId)}
                        </Badge>
                      ))
                    ) : (
                      <Badge variant="secondary" className="bg-slate-100 text-slate-500 px-2.5 py-1 text-xs">
                        Todos os serviços da unidade
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Action Button */}
                <Button 
                  className="w-full bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-bold h-12 shadow-md shadow-sky-500/20 mt-auto group"
                  onClick={() => handleOpenTotem(totem.unit_id, totem.id)}
                >
                  <ExternalLink className="w-5 h-5 mr-2 group-hover:scale-110 transition-transform" />
                  Abrir Totem
                </Button>

              </CardContent>
            </Card>
          ))}
        </div>

        {totems.length === 0 && (
          <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-slate-300">
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Terminal className="w-10 h-10 text-slate-400" />
            </div>
            <h3 className="text-2xl font-bold text-slate-800 tracking-tight mb-2">Nenhum Totem Encontrado</h3>
            <p className="text-slate-500 font-medium">Os totens cadastrados no sistema aparecerão aqui.</p>
          </div>
        )}

        {/* Info Card */}
        <Card className="border border-sky-100 bg-sky-50/50 shadow-sm">
          <CardContent className="p-6 flex items-start gap-4">
            <div className="p-3 bg-white rounded-xl shadow-sm text-sky-600 shrink-0">
              <MonitorSmartphone className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-sky-900 mb-2">Como usar os totens</h4>
              <ul className="text-sm text-sky-700/80 space-y-1 font-medium list-disc list-inside">
                <li>Clique em "Abrir Totem" para iniciar o autoatendimento</li>
                <li>Recomendado abrir em tela cheia (F11) nos equipamentos dedicados</li>
                <li>Configure os serviços e unidades no Painel de Gestão (aba Totens)</li>
              </ul>
            </div>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
