import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { MonitorSmartphone, Building2, ChevronRight, Loader2, ArrowLeft, Terminal } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useTVNavigation } from '@/hooks/useTVNavigation';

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
  const firstCardRef = useRef<HTMLButtonElement>(null);

  // Habilita navegação espacial por controle remoto (teclas de seta)
  useTVNavigation();

  async function fetchUnits() {
    try {
      const data = await apiClient<Unit[]>('/api/admin/units', { skipAuthRedirect: true });
      setUnits(data);
    } catch (error) {
      console.error('Error fetching units:', error);
      setUnits([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const savedUnitId = localStorage.getItem('sga_totem_unit_id');
    const savedTotemId = localStorage.getItem('sga_totem_id');
    if (savedUnitId && savedTotemId) {
      navigate(`/totem/${savedUnitId}?totemId=${savedTotemId}`);
    } else {
      fetchUnits();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Foca no primeiro card assim que a lista carrega
  useEffect(() => {
    if (!loading && units.length > 0) {
      setTimeout(() => firstCardRef.current?.focus(), 100);
    }
  }, [loading, units]);

  // Foca no primeiro totem assim que a lista de totens carrega
  useEffect(() => {
    if (!loadingTotems && totems.length > 0) {
      setTimeout(() => {
        const first = document.querySelector<HTMLElement>('.focusable-totem');
        first?.focus();
      }, 100);
    }
  }, [loadingTotems, totems]);

  const fetchTotems = async (unitId: number) => {
    setLoadingTotems(true);
    try {
      const data = await apiClient<Totem[]>(`/api/admin/totems?unitId=${unitId}`, { skipAuthRedirect: true });
      setTotems(data);
    } catch (error) {
      console.error('Error fetching totems:', error);
      setTotems([]);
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
    setTimeout(() => firstCardRef.current?.focus(), 100);
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center">
        {/* Background gradients */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
          <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
          <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
        </div>
        <div className="relative z-10 text-center">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
          <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-y-auto select-none">
      {/* Background gradients */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
        <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
      </div>

      <div className="relative z-10 flex flex-col min-h-full p-6 md:p-12 items-center justify-between">
        <div className="max-w-5xl w-full my-auto py-8">
          {/* Header */}
          <div className="text-center mb-12 animate-in fade-in slide-in-from-top-6 duration-700">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-blue-500/20">
              <MonitorSmartphone className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-4xl md:text-5xl font-black text-slate-900 mb-3 tracking-tighter">
              Configuração do Totem
            </h1>
            <p className="text-slate-500 text-lg md:text-xl font-medium">
              {!selectedUnit ? 'Selecione a unidade para iniciar o terminal' : `Defina o terminal para: ${selectedUnit.name}`}
            </p>
          </div>

          {/* Selection Stage */}
          <div className="relative min-h-[300px]">
            {!selectedUnit ? (
              /* Stage 1: Units */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in zoom-in-95 duration-500">
                {units.length === 0 ? (
                  <div className="col-span-full text-center p-16 border border-dashed border-slate-350 rounded-2xl bg-white/50 backdrop-blur-md">
                    <Building2 className="w-12 h-12 text-slate-350 mx-auto mb-4" />
                    <p className="text-slate-400 text-lg font-bold">Nenhuma unidade disponível</p>
                  </div>
                ) : (
                  units.map((unit, idx) => (
                    <button
                      key={unit.id}
                      ref={idx === 0 ? firstCardRef : undefined}
                      tabIndex={0}
                      className="focusable-totem text-left bg-white/70 backdrop-blur-md border border-slate-200/65 hover:border-blue-500/70 hover:bg-white transition-all cursor-pointer group shadow-sm hover:shadow-lg rounded-2xl overflow-hidden w-full"
                      onClick={() => handleSelectUnit(unit)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectUnit(unit); } }}
                    >
                      <div className="p-6 flex items-center gap-6">
                        <div className="w-16 h-16 rounded-xl bg-slate-100/80 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-focus:bg-blue-600 transition-all duration-300 group-hover:scale-105 shadow-inner">
                          {unit.logo_url ? (
                            <img src={unit.logo_url} alt={unit.name} className="w-10 h-10 object-contain" />
                          ) : (
                            <Building2 className="w-8 h-8 text-slate-400 group-hover:text-white group-focus:text-white" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-xl font-black text-slate-900 truncate uppercase tracking-tight group-hover:text-blue-600 group-focus:text-blue-600 transition-colors">
                            {unit.name}
                          </h3>
                          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">
                            Selecionar Unidade
                          </p>
                        </div>
                        <div className="w-10 h-10 rounded-full bg-slate-100/50 flex items-center justify-center group-hover:bg-blue-50 group-focus:bg-blue-50 transition-colors">
                          <ChevronRight className="w-6 h-6 text-slate-450 group-hover:text-blue-600 group-focus:text-blue-600" />
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            ) : (
              /* Stage 2: Totems */
              <div className="space-y-6 animate-in fade-in slide-in-from-right-12 duration-500">
                <button
                  tabIndex={0}
                  className="focusable-totem inline-flex items-center gap-2 text-slate-500 hover:text-blue-600 mb-2 font-black uppercase tracking-widest text-[10px] px-3 py-2 bg-white/60 hover:bg-white border border-slate-200/50 rounded-xl backdrop-blur-sm shadow-sm transition-all h-auto"
                  onClick={handleBack}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleBack(); } }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Voltar para Unidades
                </button>

                {loadingTotems ? (
                  <div className="flex flex-col items-center justify-center py-16 bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/60 shadow-sm">
                    <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-3" />
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Carregando Terminais...</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {totems.length === 0 ? (
                      <div className="col-span-full text-center p-16 border border-dashed border-slate-350 rounded-2xl bg-white/50 backdrop-blur-md">
                        <Terminal className="w-16 h-16 text-slate-350 mx-auto mb-4" />
                        <h4 className="text-xl font-black text-slate-800 mb-2 uppercase tracking-tight">Sem Terminais Cadastrados</h4>
                        <p className="text-slate-400 text-sm mb-6 max-w-md mx-auto font-medium">
                          Identifique esta máquina no painel administrativo para uma gestão completa.
                        </p>
                        <button
                          tabIndex={0}
                          className="focusable-totem bg-slate-950 hover:bg-blue-600 text-white rounded-xl px-8 py-5 text-sm font-black transition-all shadow-md hover:shadow-blue-500/10"
                          onClick={() => navigate(`/totem/${selectedUnit.id}`)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/totem/${selectedUnit.id}`); } }}
                        >
                          Continuar sem Terminal
                        </button>
                      </div>
                    ) : (
                      totems.map((totem) => (
                        <button
                          key={totem.id}
                          tabIndex={0}
                          className="focusable-totem text-center bg-white/70 backdrop-blur-md border border-slate-200/60 hover:border-blue-600 hover:bg-white transition-all cursor-pointer group shadow-sm hover:shadow-lg rounded-2xl overflow-hidden w-full"
                          onClick={() => handleSelectTotem(totem)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectTotem(totem); } }}
                        >
                          <div className="p-8 text-center flex flex-col items-center">
                            <div className="w-16 h-16 rounded-xl bg-slate-100/80 flex items-center justify-center mb-4 group-hover:bg-blue-600 group-focus:bg-blue-600 transition-all duration-300 group-hover:rotate-3 shadow-inner">
                              <Terminal className="w-8 h-8 text-blue-600 group-hover:text-white group-focus:text-white" />
                            </div>
                            <h3 className="text-lg font-black text-slate-900 mb-1 uppercase tracking-tight truncate max-w-full">{totem.name}</h3>
                            <div className="bg-slate-150/80 text-slate-500 text-[9px] font-black tracking-widest px-2.5 py-1 rounded-lg group-hover:bg-blue-50 group-focus:bg-blue-50 group-hover:text-blue-600 group-focus:text-blue-600 transition-colors">
                              ID: {totem.id.toString().padStart(3, '0')}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="w-full pt-6 border-t border-slate-200/60 flex flex-col md:flex-row items-center justify-between gap-4 mt-8">
          <p className="text-slate-450 text-[10px] font-black uppercase tracking-[0.2em]">
            SGA - Sistema de Gestão de Atendimento
          </p>
          <div className="flex items-center gap-3">
             <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
             <p className="text-slate-450 text-[10px] font-black uppercase tracking-[0.2em]">Servidor Conectado</p>
          </div>
        </div>
      </div>
    </div>
  );
}
