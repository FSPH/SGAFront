import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Terminal, ExternalLink, ArrowLeft, MonitorSmartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";

import { apiClient } from "@/lib/apiClient";
import { useWebSocket } from "@/hooks/useWebSocket";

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

export default function TotemsList() {
  const navigate = useNavigate();
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [totems, setTotems] = useState<Totem[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlineTotems, setOnlineTotems] = useState<Record<number, number>>({});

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

   
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchData(); }, []);

  const getUnitName = (unitId: number) => units.find(u => u.id === unitId)?.name || 'Unidade Desconhecida';
  const getTotemServices = (totem: Totem) =>
    totem.services && totem.services.length > 0
      ? totem.services.map(sid => services.find(s => s.id === sid)).filter(Boolean) as Service[]
      : [];
  const getTotemUrl = (totem: Totem) => `${window.location.origin}/#/totem/${totem.unit_id}?totemId=${totem.id}`;

  const openTotem = (totem: Totem) => {
    const url = getTotemUrl(totem);
    const isWebView =
      (window as Window & { ReactNativeWebView?: unknown }).ReactNativeWebView ||
      window.location.search.includes("webview=true");

    if (isWebView) {
      window.location.assign(url + '&webview=true');
    } else {
      window.open(url, "_blank");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-sky-50">
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <Button
            variant="ghost"
            onClick={() => navigate("/")}
            className="mb-4 hover:bg-white/50"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar ao Início
          </Button>

          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg">
              <Terminal className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-bold text-gray-800">
                Totens de Autoatendimento
              </h1>
              <p className="text-lg text-gray-600">
                Selecione um totem para visualizar
              </p>
            </div>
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
              <h3 className="text-2xl font-bold text-gray-800 mb-2">
                Nenhum totem criado
              </h3>
              <p className="text-gray-600 mb-6 max-w-md mx-auto">
                Crie totens de autoatendimento no Painel de Gestão para começar
              </p>
              <Button
                onClick={() => navigate("/admin")}
                className="bg-sky-600 hover:bg-sky-700"
              >
                Ir para Gestão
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
                  <CardHeader className="bg-gradient-to-r from-sky-500 to-blue-600 text-white py-5 px-6 rounded-t-xl">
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

                    <Button
                      onClick={() => openTotem(totem)}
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

        {/* Info Card */}
        {totems.length > 0 && (
          <Card className="mt-8 border-2 bg-gradient-to-br from-sky-50 to-blue-50">
            <CardContent className="pt-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <MonitorSmartphone className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-gray-800 mb-2">
                    Como usar os totens
                  </h3>
                  <ul className="space-y-2 text-gray-700">
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>
                        Clique em "Abrir Totem" para visualizar em nova aba
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>
                        Use em telas ou TVs dedicadas para autoatendimento
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>
                        Gerencie totens no Painel de Gestão (aba Totens)
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
