import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MonitorSmartphone, Building2, ChevronRight, Loader2, ArrowLeft, Terminal } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface Unit {
  id: number;
  name: string;
  logo_url?: string;
  description?: string;
}

interface Totem {
  id: number;
  name: string;
  unit_id: number;
}

export default function TotemSelection() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [totems, setTotems] = useState<Totem[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingTotems, setLoadingTotems] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const savedUnitId = localStorage.getItem('sga_totem_unit_id');
    const savedTotemId = localStorage.getItem('sga_totem_id');
    if (savedUnitId && savedTotemId) {
      navigate(`/totem/${savedUnitId}?totemId=${savedTotemId}`);
    } else {
      fetchUnits();
    }
  }, []);

  const fetchUnits = async () => {
    try {
      const data = await apiClient<Unit[]>('/api/admin/units');
      setUnits(data);
    } catch (error) {
      console.error('Error fetching units:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTotems = async (unitId: number) => {
    setLoadingTotems(true);
    try {
      const data = await apiClient<Totem[]>(`/api/admin/totems?unitId=${unitId}`);
      setTotems(data);
    } catch (error) {
      console.error('Error fetching totems:', error);
    } finally {
      setLoadingTotems(false);
    }
  };

  const handleSelectUnit = (unit: Unit) => {
    setSelectedUnit(unit);
    fetchTotems(unit.id);
  };

  const handleSelectTotem = (totem: Totem) => {
    localStorage.setItem('sga_totem_unit_id', totem.unit_id.toString());
    localStorage.setItem('sga_totem_id', totem.id.toString());
    navigate(`/totem/${totem.unit_id}?totemId=${totem.id}`);
  };

  const handleBack = () => {
    setSelectedUnit(null);
    setTotems([]);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-blue-100/40 via-slate-50 to-slate-50 p-6 md:p-12 flex items-center justify-center">
      <div className="max-w-5xl w-full">
        {/* Header */}
        <div className="text-center mb-16 animate-in fade-in slide-in-from-top-6 duration-700">
          <div className="w-24 h-24 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[2.5rem] flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-blue-500/30 rotate-3 hover:rotate-0 transition-transform duration-500">
            <MonitorSmartphone className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-5xl font-black text-slate-900 mb-4 tracking-tighter">
            Configuração do Totem
          </h1>
          <p className="text-slate-500 text-xl font-medium">
            {!selectedUnit ? 'Selecione a unidade para iniciar o terminal' : `Defina o terminal para: ${selectedUnit.name}`}
          </p>
        </div>

        {/* Selection Stage */}
        <div className="relative min-h-[400px]">
          {!selectedUnit ? (
            /* Stage 1: Units */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-in fade-in zoom-in-95 duration-500">
              {units.length === 0 ? (
                <div className="col-span-full text-center p-20 border-4 border-dashed border-slate-200 rounded-[3rem] bg-white/50">
                  <Building2 className="w-16 h-16 text-slate-300 mx-auto mb-6" />
                  <p className="text-slate-400 text-xl font-bold">Nenhuma unidade disponível</p>
                </div>
              ) : (
                units.map((unit) => (
                  <Card 
                    key={unit.id} 
                    className="bg-white border-slate-200 hover:border-blue-500 transition-all cursor-pointer group border-2 shadow-sm hover:shadow-2xl hover:shadow-blue-500/10 rounded-[2.5rem] overflow-hidden"
                    onClick={() => handleSelectUnit(unit)}
                  >
                    <CardContent className="p-8 flex items-center gap-8">
                      <div className="w-20 h-20 rounded-3xl bg-slate-50 flex items-center justify-center shrink-0 group-hover:bg-blue-600 transition-all duration-500 group-hover:scale-105 shadow-inner">
                        {unit.logo_url ? (
                          <img src={unit.logo_url} alt={unit.name} className="w-12 h-12 object-contain" />
                        ) : (
                          <Building2 className="w-10 h-10 text-slate-400 group-hover:text-white" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-2xl font-black text-slate-900 truncate uppercase tracking-tight group-hover:text-blue-600 transition-colors">
                          {unit.name}
                        </h3>
                        <p className="text-slate-400 text-sm font-bold uppercase tracking-widest mt-1">
                          Selecionar Unidade
                        </p>
                      </div>
                      <div className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center group-hover:bg-blue-50 transition-colors">
                        <ChevronRight className="w-8 h-8 text-slate-300 group-hover:text-blue-600" />
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          ) : (
            /* Stage 2: Totems */
            <div className="space-y-8 animate-in fade-in slide-in-from-right-12 duration-500">
              <Button 
                variant="ghost" 
                className="text-slate-400 hover:text-blue-600 mb-4 gap-2 font-bold uppercase tracking-widest text-xs p-0 h-auto"
                onClick={handleBack}
              >
                <ArrowLeft className="w-4 h-4" /> Voltar para Unidades
              </Button>

              {loadingTotems ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white rounded-[3rem] border-2 border-slate-100">
                  <Loader2 className="w-16 h-16 text-blue-600 animate-spin mb-4" />
                  <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Carregando Terminais...</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {totems.length === 0 ? (
                    <div className="col-span-full text-center p-20 border-4 border-dashed border-slate-200 rounded-[3rem] bg-white/50">
                      <Terminal className="w-20 h-20 text-slate-200 mx-auto mb-6" />
                      <h4 className="text-2xl font-black text-slate-800 mb-4 uppercase tracking-tighter">Sem Terminais Cadastrados</h4>
                      <p className="text-slate-400 mb-10 max-w-md mx-auto font-medium">
                        Identifique esta máquina no painel administrativo para uma gestão completa.
                      </p>
                      
                      <Button 
                        className="bg-slate-900 hover:bg-blue-600 text-white rounded-2xl px-10 py-7 h-auto text-lg font-black transition-all shadow-xl hover:shadow-blue-500/20"
                        onClick={() => navigate(`/totem/${selectedUnit.id}`)}
                      >
                        Continuar sem Terminal
                      </Button>
                    </div>
                  ) : (
                    totems.map((totem) => (
                      <Card 
                        key={totem.id} 
                        className="bg-white border-slate-200 hover:border-blue-600 transition-all cursor-pointer group border-2 hover:shadow-2xl hover:shadow-blue-500/10 rounded-[2.5rem] overflow-hidden"
                        onClick={() => handleSelectTotem(totem)}
                      >
                        <CardContent className="p-10 text-center">
                          <div className="w-20 h-20 rounded-[2rem] bg-slate-50 flex items-center justify-center mx-auto mb-6 group-hover:bg-blue-600 transition-all duration-500 group-hover:rotate-6">
                            <Terminal className="w-10 h-10 text-blue-600 group-hover:text-white" />
                          </div>
                          <h3 className="text-2xl font-black text-slate-900 mb-1 uppercase tracking-tight">{totem.name}</h3>
                          <div className="bg-slate-100 text-slate-500 text-[10px] font-black tracking-[0.2em] px-3 py-1 rounded-full inline-block group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                            ID: {totem.id.toString().padStart(3, '0')}
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-20 pt-8 border-t border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.3em]">
            SGA - Sistema de Gestão de Atendimento
          </p>
          <div className="flex items-center gap-6">
             <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
             <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.3em]">Servidor Conectado</p>
          </div>
        </div>
      </div>
    </div>
  );
}
