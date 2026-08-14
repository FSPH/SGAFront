import { useNavigate } from "react-router";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Monitor, ExternalLink, ArrowLeft, Tv } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/apiClient";

interface DisplayPanel {
  id: number;
  name: string;
  service_id: number | null;
  service_name: string | null;
  logo_url: string | null;
  media_type: string;
  media_url: string;
  services?: { id: number; name: string }[];
  rooms?: { id: number; name: string }[];
}

export default function DisplayPanelsList() {
  const navigate = useNavigate();
  const [panels, setPanels] = useState<DisplayPanel[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchPanels() {
      try {
        const data = await apiClient<DisplayPanel[]>("/api/admin/display-panels", { skipAuthRedirect: true });
        setPanels(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Erro ao carregar painéis:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchPanels();
  }, []);

  const openPanel = (panelId: number) => {
    const isWebView =
      (window as Window & { ReactNativeWebView?: unknown }).ReactNativeWebView ||
      window.location.search.includes("webview=true");

    if (isWebView) {
      // CORREÇÃO CRÍTICA PARA TV SEMP S42:
      // Em vez de usar o 'navigate' do React Router (que faz uma transição de tela via JS sem recarregar a página),
      // nós usamos o 'window.location.href'. Isso força um HARD RELOAD completo na WebView.
      // Esse recarregamento limpa o cache de texturas do chip gráfico e garante que o Hardware Overlay do player
      // de vídeo inicialize em uma camada nativa limpa, eliminando o problema de tela preta intermitente.
      // eslint-disable-next-line react-hooks/immutability
      window.location.href = `/#/display/${panelId}?webview=true`;
    } else {
      window.open(`/#/display/${panelId}`, "_blank");
    }
  };

  const mediaTypeLabels: Record<string, string> = {
    youtube: "YouTube",
    video: "Vídeo",
    image: "Imagem",
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-emerald-50">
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
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg">
              <Monitor className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-bold text-gray-800">
                Painéis de Display
              </h1>
              <p className="text-lg text-gray-600">
                Selecione um painel para visualizar
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-gray-600">Carregando painéis...</p>
            </div>
          </div>
        ) : panels.length === 0 ? (
          <Card className="border-2 border-dashed shadow-lg">
            <CardContent className="pt-16 pb-16 text-center">
              <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-6">
                <Monitor className="w-10 h-10 text-gray-400" />
              </div>
              <h3 className="text-2xl font-bold text-gray-800 mb-2">
                Nenhum painel criado
              </h3>
              <p className="text-gray-600 mb-6 max-w-md mx-auto">
                Crie painéis de exibição no Painel de Gestão para começar
              </p>
              <Button
                onClick={() => navigate("/admin")}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Ir para Gestão
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {panels.map((panel) => (
              <Card
                key={panel.id}
                className="border-2 shadow-lg md:hover:shadow-2xl transition-all duration-300 md:hover:-translate-y-1 bg-white"
              >
                <CardHeader className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white py-5 px-6 rounded-t-xl">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-12 h-12 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Tv className="w-6 h-6" />
                    </div>
                    <Badge className="bg-white/20 text-white border-white/30">
                      ID: {panel.id}
                    </Badge>
                  </div>
                  <CardTitle className="text-xl">{panel.name}</CardTitle>
                </CardHeader>
                <CardContent className="pt-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Tipo de Mídia:</span>
                      <Badge variant="outline">
                        {mediaTypeLabels[panel.media_type] || panel.media_type}
                      </Badge>
                    </div>

                    <div className="flex flex-col gap-1 text-sm border-t pt-2 mt-2">
                      <span className="text-gray-600 font-semibold">
                        Serviços Vinculados:
                      </span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {panel.services && panel.services.length > 0 ? (
                          panel.services.map((s) => (
                            <Badge
                              key={s.id}
                              variant="secondary"
                              className="text-[10px]"
                            >
                              {s.name}
                            </Badge>
                          ))
                        ) : panel.service_name ? (
                          <Badge variant="secondary" className="text-[10px]">
                            {panel.service_name}
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="text-[10px] bg-slate-100 text-slate-650"
                          >
                            Todos os serviços
                          </Badge>
                        )}
                      </div>
                    </div>

                    {panel.rooms && panel.rooms.length > 0 && (
                      <div className="flex flex-col gap-1 text-sm border-t pt-2 mt-2">
                        <span className="text-gray-600 font-semibold">
                          Salas Vinculadas:
                        </span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {panel.rooms.map((r) => (
                            <Badge
                              key={r.id}
                              variant="outline"
                              className="text-[10px] border-emerald-200 text-emerald-700 bg-emerald-50/50"
                            >
                              🚪 {r.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <Button
                    onClick={() => openPanel(panel.id)}
                    className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-lg"
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Abrir Painel
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Info Card */}
        {panels.length > 0 && (
          <Card className="mt-8 border-2 bg-gradient-to-br from-blue-50 to-emerald-50">
            <CardContent className="pt-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Monitor className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-gray-800 mb-2">
                    Como usar os painéis
                  </h3>
                  <ul className="space-y-2 text-gray-700">
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>
                        Clique em "Abrir Painel" para visualizar em nova aba
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>
                        Use em telas ou TVs dedicadas para exibição das chamadas
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                      <span>
                        Gerencie painéis no Painel de Gestão (aba Display)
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
