import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams } from "react-router";
import { Volume2, Wifi, Users, Clock } from "lucide-react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { DisplayState, TicketType } from "@/shared/types";
import { apiClient } from "@/lib/apiClient";

const setSpokenId = (id: number) =>
  localStorage.setItem("sga_last_spoken_id", id.toString());

const formatYoutubeUrl = (url: string) => {
  if (!url) return "";
  let videoId = "";
  try {
    if (url.includes("shorts/")) {
      videoId = url.split("shorts/")[1].split(/[?&]/)[0];
    } else if (url.includes("watch?v=")) {
      videoId = url.split("watch?v=")[1].split(/[?&]/)[0];
    } else if (url.includes("youtu.be/")) {
      videoId = url.split("youtu.be/")[1].split(/[?&]/)[0];
    } else if (url.includes("embed/")) {
      videoId = url.split("embed/")[1].split(/[?&]/)[0];
    } else {
      const regExp =
        /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
      const match = url.match(regExp);
      if (match && match[2].length === 11) videoId = match[2];
    }
  } catch (error) {
    console.error("Erro ao formatar URL do YouTube:", error);
  }

  if (!videoId) return url;

  let origin = window.location.origin;
  if (!origin || origin === "null" || origin.startsWith("file://")) {
    origin = window.location.protocol + "//" + window.location.host;
  }

  let baseUrl = `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&enablejsapi=1&fs=0&iv_load_policy=3&vq=hd720`;
  if (origin && origin.startsWith("http")) {
    baseUrl += `&origin=${encodeURIComponent(origin)}`;
  }
  return baseUrl;
};

export default function Display() {
  const { panelId } = useParams<{ panelId?: string }>();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // State
  const [data, setData] = useState<DisplayState | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [audioEnabled, setAudioEnabled] = useState(
    window.location.search.includes("webview=true"),
  );
  const [weather, setWeather] = useState<{
    temp: number;
    description: string;
    icon: string;
  } | null>(null);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);

  const isWebView = window.location.search.includes("webview=true");

  // ---------- Audio Ducking Blindado (APK → WebView) ----------
  useEffect(() => {
    function setPlayerVolume(volume: number) {
      const video = document.querySelector("video") as HTMLVideoElement | null;
      if (video) video.volume = volume;

      if (iframeRef.current?.contentWindow) {
        try {
          iframeRef.current.contentWindow.postMessage(
            JSON.stringify({
              event: "command",
              func: "setVolume",
              args: [Math.round(volume * 100)],
            }),
            "https://www.youtube.com",
          );
        } catch (err) {
          console.warn("Iframe do YouTube indisponível para Ducking:", err);
        }
      }
    }

    const onDuckingStart = () => setPlayerVolume(0.05);
    const onDuckingEnd = () => setPlayerVolume(1.0);

    const onMessageReceived = (event: MessageEvent) => {
      if (event.origin === "https://www.youtube.com") return;
      try {
        const payload =
          typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (payload?.type === "ducking_start") onDuckingStart();
        if (payload?.type === "ducking_end") onDuckingEnd();
      } catch {
        // Ignora mensagens não-JSON estruturadas
      }
    };

    window.addEventListener("ducking_start", onDuckingStart);
    window.addEventListener("ducking_end", onDuckingEnd);
    window.addEventListener("message", onMessageReceived);
    return () => {
      window.removeEventListener("ducking_start", onDuckingStart);
      window.removeEventListener("ducking_end", onDuckingEnd);
      window.removeEventListener("message", onMessageReceived);
    };
  }, []);

  // ---------- Clima Otimizado para Fallbacks de Rede ----------
  useEffect(() => {
    async function fetchWithTimeout(
      url: string,
      timeoutMs = 4000,
    ): Promise<Response> {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(id);
        return response;
      } catch (err) {
        clearTimeout(id);
        throw err;
      }
    }

    async function fetchWeatherData(latitude: number, longitude: number) {
      const params = `latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code`;
      let response;
      try {
        response = await fetchWithTimeout(
          `https://api.open-meteo.com/v1/forecast?${params}`,
          4000,
        );
      } catch {
        try {
          response = await fetchWithTimeout(
            `http://api.open-meteo.com/v1/forecast?${params}`,
            4000,
          );
        } catch (httpErr) {
          console.error("Falha crítica na API de Clima Externa:", httpErr);
          return;
        }
      }

      try {
        const weatherJson = await response.json();
        if (weatherJson && weatherJson.current) {
          const temp = Math.round(weatherJson.current.temperature_2m);
          const code = weatherJson.current.weather_code;
          let icon = "☀️";
          let description = "Limpo";

          if (code === 0) {
            icon = "☀️";
            description = "Limpo";
          } else if (code >= 1 && code <= 3) {
            icon = "🌤️";
            description = "Nublado";
          } else if (code === 45 || code === 48) {
            icon = "🌫️";
            description = "Nevoeiro";
          } else if (
            (code >= 51 && code <= 55) ||
            (code >= 61 && code <= 65) ||
            (code >= 80 && code <= 82)
          ) {
            icon = "🌧️";
            description = "Chuva";
          } else if (code >= 71 && code <= 77) {
            icon = "🌨️";
            description = "Neve";
          } else if (code >= 95) {
            icon = "⛈️";
            description = "Tempestade";
          }

          setWeather({ temp, description, icon });
        }
      } catch (err) {
        console.error("Falha de parse do JSON de clima:", err);
      }
    }

    const fetchWeather = () => fetchWeatherData(-10.9472, -37.0731);
    fetchWeather();
    const interval = setInterval(fetchWeather, 900000);
    return () => clearInterval(interval);
  }, []);

  // ---------- Inteligente Fallback Polling ----------
  const fetchState = useCallback(async () => {
    try {
      const url = panelId
        ? `/api/display/${panelId}?t=${Date.now()}`
        : `/api/display?t=${Date.now()}`;
      const json = await apiClient<DisplayState>(url);
      setData(json);
    } catch (err) {
      console.error("Erro de requisição Http no painel:", err);
    } finally {
      setLoading(false);
    }
  }, [panelId]);

  // ---------- WebSocket Barramento ----------
  const { isConnected } = useWebSocket((msg) => {
    if (
      [
        "ticket_called",
        "display_update",
        "ticket_started",
        "ticket_finished",
        "ticket_next_step",
        "ticket_updated",
        "call:new",
        "ticket_created",
        "display_panels_updated",
      ].includes(msg.type)
    ) {
      void fetchState();
    }
  });

  useEffect(() => {
    const bootstrap = window.setTimeout(() => {
      void fetchState();
    }, 0);
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000);
    const pollInterval = setInterval(
      () => {
        void fetchState();
      },
      isConnected ? 40000 : 12000,
    );

    return () => {
      window.clearTimeout(bootstrap);
      clearInterval(clockInterval);
      clearInterval(pollInterval);
    };
  }, [fetchState, isConnected]);

  const recent = useMemo(() => data?.lastCalls || data?.recent || [], [data]);
  const historyKey = `sga_display_history_${panelId || "default"}`;

  const historyItems = useMemo(() => {
    try {
      // Se a resposta recente do backend vier vazia, significa que limpamos as senhas.
      // Devemos limpar o localStorage também para não manter lixo de dias/sessões anteriores na TV.
      if (recent.length === 0) {
        localStorage.removeItem(historyKey);
        return [];
      }

      const saved = localStorage.getItem(historyKey);
      const persisted = saved ? (JSON.parse(saved) as TicketType[]) : [];

      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      // Filtra apenas senhas geradas hoje
      const onlyTodayPersisted = persisted.filter(ticket => {
        if (!ticket.created_at) return false;
        return new Date(ticket.created_at).getTime() >= startOfToday.getTime();
      });

      // Colocamos primeiro os novos ('recent') para que eles sobrescrevam e fiquem antes dos antigos
      const merged = Array.from(
        new Map(
          [...recent, ...(Array.isArray(onlyTodayPersisted) ? onlyTodayPersisted : [])].map(
            (ticket) => [ticket.id, ticket],
          ),
        ).values(),
      );

      // Ordena de forma explícita pelo momento da chamada (mais recente primeiro)
      merged.sort((a, b) => {
        const timeA = a.called_at ? new Date(a.called_at).getTime() : 0;
        const timeB = b.called_at ? new Date(b.called_at).getTime() : 0;
        return timeB - timeA;
      });

      const sliced = merged.slice(0, 4);

      if (sliced.length > 0) {
        localStorage.setItem(historyKey, JSON.stringify(sliced));
      }

      return sliced;
    } catch (error) {
      console.warn("Erro ao processar histórico local do painel:", error);
      return recent.slice(0, 4);
    }
  }, [historyKey, recent]);

  // ---------- Pré-carregamento de Vozes (fix: TTS silencia na 1ª chamada) ----------
  const cachedVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    function loadVoices() {
      const voices = window.speechSynthesis?.getVoices() ?? [];
      if (voices.length > 0) cachedVoicesRef.current = voices;
    }
    loadVoices();
    window.speechSynthesis?.addEventListener("voiceschanged", loadVoices);
    return () =>
      window.speechSynthesis?.removeEventListener("voiceschanged", loadVoices);
  }, []);

  function speak(ticket: TicketType) {
    let text = `Senha ${ticket.ticket_number}.`;
    if (ticket.customer_name) {
      text += ` ${ticket.customer_name}.`;
    }
    text += ` Dirija-se ${ticket.room_type === "guiche" ? "ao" : "à"} ${ticket.room_name || "recepção"}.`;

    const nativeWebView = (
      window as Window & {
        ReactNativeWebView?: { postMessage: (message: string) => void };
      }
    ).ReactNativeWebView;

    if (nativeWebView) {
      nativeWebView.postMessage(
        JSON.stringify({
          type: "speak",
          text,
        }),
      );
      return;
    }

    try {
      const bell = new Audio("/ding.mp3");
      bell.volume = 1.0;
      bell
        .play()
        .catch((error) => console.warn("Bloqueio do navegador:", error));
    } catch (error) {
      console.error("Falha de áudio local:", error);
    }

    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices =
        cachedVoicesRef.current.length > 0
          ? cachedVoicesRef.current
          : window.speechSynthesis.getVoices();
      const brVoice =
        voices.find((voice) => voice.lang.includes("pt-BR")) ||
        voices.find((voice) => voice.lang.includes("pt"));
      if (brVoice) utterance.voice = brVoice;
      utterance.lang = "pt-BR";
      utterance.rate = 0.88;
      window.speechSynthesis.speak(utterance);
    }, 1400);
  }

  useEffect(() => {
    if (!data?.currentCall || !audioEnabled) return;
    const call = data.currentCall;
    const lastSpokenKey = `sga_last_spoken_${call.id}`;
    const lastSpokenTime = localStorage.getItem(lastSpokenKey);
    if (call.called_at !== lastSpokenTime) {
      speak(call);
      localStorage.setItem(lastSpokenKey, call.called_at || "");
      setSpokenId(call.id);
    }
  }, [data?.currentCall, audioEnabled]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-600">
        <div className="text-center animate-pulse">
          <Wifi className="w-12 h-12 mx-auto mb-4 opacity-40" />
          <p className="text-xl font-light">Conectando ao Display...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-700 p-6">
        <div
          className={`relative z-10 text-center p-8 rounded-xl border border-slate-200/60 max-w-md shadow-xl ${isWebView ? "bg-white" : "bg-white/70 backdrop-blur-md"}`}
        >
          <Wifi className="w-12 h-12 mx-auto mb-4 text-red-500 animate-pulse" />
          <h2 className="text-2xl font-black mb-2 text-slate-800 uppercase tracking-tight">
            Sem Conexão
          </h2>
          <p className="text-slate-500 mb-6 text-sm">
            Não foi possível carregar os dados do painel{" "}
            {panelId ? `#${panelId}` : ""}.
          </p>
          <button
            onClick={() => {
              setLoading(true);
              fetchState();
            }}
            className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold rounded-lg shadow-md"
          >
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  const current = data?.currentCall;
  const next = data?.nextCalls || [];
  const media = data?.media;

  const formatTime = (iso?: string | null) => {
    if (!iso) return "--:--";
    return new Date(iso).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ---------- Lógica Unificada de Status (Aprimorada) ----------
  const getCardStatus = (ticket: TicketType | any) => {
    // 1. Regra: ATENDIDO (Prioridade máxima)
    // Cobre as variações mais comuns de conclusão de etapa ou atendimento completo
    if (
      ticket.status?.toLowerCase() === "finished" ||
      ticket.status?.toLowerCase() === "finalizado" ||
      ticket.status?.toLowerCase() === "atendido" ||
      ticket.status?.toLowerCase() === "concluido" ||
      ticket.atendido === true ||
      ticket.is_finished === true ||
      ticket.concluido === true
    ) {
      return {
        label: "ATENDIDO",
        tone: "bg-[#DCFCE7] text-[#15803D] border-[#15803D]/20", // Verde
      };
    }

    // 2. Regra: EM ATENDIMENTO
    if (
      ticket.status?.toLowerCase() === "called" ||
      ticket.status?.toLowerCase() === "chamado" ||
      ticket.status?.toLowerCase() === "in_service" ||
      ticket.status?.toLowerCase() === "em_atendimento" ||
      ticket.emAtendimento === true
    ) {
      return {
        label: "EM ATENDIMENTO",
        tone: "bg-[#DBEAFE] text-[#1D4ED8] border-[#1D4ED8]/20", // Azul
      };
    }

    // 3. Fallbacks
    if (ticket.status?.toLowerCase() === "absent" || ticket.status?.toLowerCase() === "ausente") {
      return { label: "AUSENTE", tone: "bg-rose-100 text-rose-700 border-rose-200" };
    }
    if (ticket.status?.toLowerCase() === "paused" || ticket.status?.toLowerCase() === "pausado") {
      return { label: "PAUSADO", tone: "bg-amber-100 text-amber-700 border-amber-200" };
    }

    return { label: "EM ESPERA", tone: "bg-slate-100 text-slate-700 border-slate-200" };
  };

  const displayHistory: (TicketType | null)[] = [...historyItems];
  while (displayHistory.length < 4) displayHistory.push(null);

  return (
    <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-hidden select-none">
      {!isWebView && (
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
          <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
          <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
        </div>
      )}

      <div className="relative z-10 flex flex-col h-full p-4 gap-4">
        <div className="grid grid-cols-[1.8fr_1fr] grid-rows-[auto_1fr_auto_auto] flex-1 gap-4 min-h-0 overflow-hidden">
          {/* Coluna do Player Multimídia */}
          <div className="col-span-1 row-span-2 bg-transparent relative h-full rounded-xl overflow-hidden border border-slate-200/60 shadow-lg">
            {!media || !media.url ? (
              <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-slate-100 rounded-xl border border-slate-200/60 shadow-sm">
                <img
                  src={data?.unitLogo || "/placeholder-logo.png"}
                  className="w-1/4 aspect-square opacity-20 grayscale object-contain animate-pulse"
                  alt="Logo"
                />
              </div>
            ) : (
              <>
                <div
                  className="absolute inset-0 w-full h-full bg-transparent"
                  style={{ backfaceVisibility: "hidden" }}
                >
                  {typeof media.url === "string" &&
                    (media.url.includes("youtube.com") ||
                      media.url.includes("youtu.be")) ? (
                    <iframe
                      ref={iframeRef}
                      key="youtube-player"
                      className="absolute inset-0 bg-transparent border-0"
                      src={formatYoutubeUrl(media.url)}
                      title="Media Player"
                      allow="autoplay; encrypted-media"
                      referrerPolicy="strict-origin-when-cross-origin"
                      loading="eager"
                      style={{
                        width: "100%",
                        height: "100%",
                        border: "none",
                        background: "transparent",
                      }}
                    />
                  ) : media.type === "video" ? (
                    (() => {
                      const videoList =
                        typeof media.url === "string"
                          ? media.url
                            .split(/[\n,]/)
                            .map((url: string) => url.trim())
                            .filter(
                              (url: string) =>
                                url.length > 0 &&
                                (url.startsWith("http") ||
                                  url.startsWith("/")),
                            )
                          : [];

                      if (videoList.length === 0) {
                        return (
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-white text-xs">
                            Nenhum vídeo válido encontrado
                          </div>
                        );
                      }

                      const activeSrc =
                        videoList[currentVideoIndex % videoList.length];

                      return (
                        <video
                          key={`local-video-${currentVideoIndex}`}
                          src={activeSrc}
                          className="absolute inset-0 bg-black object-cover"
                          autoPlay
                          muted
                          playsInline
                          controls={false}
                          preload="auto"
                          style={{ width: "100%", height: "100%" }}
                          onEnded={(e) => {
                            if (videoList.length > 1) {
                              setCurrentVideoIndex(
                                (prevIndex) =>
                                  (prevIndex + 1) % videoList.length,
                              );
                            } else {
                              const videoEl = e.currentTarget;
                              videoEl.currentTime = 0;
                              videoEl
                                .play()
                                .catch((err) =>
                                  console.warn(
                                    "Erro ao reiniciar vídeo único:",
                                    err,
                                  ),
                                );
                            }
                          }}
                          onError={() => {
                            console.error(
                              "Erro ao carregar o vídeo atual:",
                              activeSrc,
                            );
                            if (videoList.length > 1) {
                              setTimeout(() => {
                                setCurrentVideoIndex(
                                  (prevIndex) =>
                                    (prevIndex + 1) % videoList.length,
                                );
                              }, 2000);
                            }
                          }}
                        />
                      );
                    })()
                  ) : media.type === "image" ? (
                    <div
                      key="local-image-player"
                      className="absolute inset-0 w-full h-full bg-cover bg-center"
                      style={{ backgroundImage: `url(${media.url})` }}
                    />
                  ) : null}
                </div>
              </>
            )}
          </div>

          {/* Coluna Header (Widgets Superiores) */}
          <div className="col-span-1 h-full min-h-0">
            <div
              className={`rounded-xl p-2 px-4 border border-slate-200/50 shadow-sm flex items-center justify-between gap-4 h-full ${isWebView ? "bg-white" : "bg-white/70 backdrop-blur-md"
                }`}
            >
              <div className="flex-1 flex items-center justify-center bg-blue-50/60 border border-blue-200/40 px-4 py-2 rounded-lg h-full">
                {data?.unitLogo ? (
                  <img
                    src={data.unitLogo}
                    className="h-10 object-contain"
                    alt="Logo"
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="bg-blue-600 w-10 h-6 flex items-center justify-center rounded-lg shadow-sm">
                      <Users className="w-3.5 h-3.5 text-white" />
                    </div>
                    <span className="font-black text-xs text-blue-800 tracking-tight">
                      SGA
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 flex items-center justify-center gap-3 bg-amber-50/60 border border-amber-200/40 px-4 py-1 rounded-lg h-full">
                <span className="text-2xl">
                  {weather ? weather.icon : "🌤️"}
                </span>
                <div className="flex flex-col text-left">
                  <span className="text-base font-extrabold leading-none text-amber-800">
                    {weather ? `${weather.temp}°C` : "--°C"}
                  </span>
                  <span className="text-[10px] text-amber-600 font-bold mt-0.5 uppercase tracking-wider">
                    {weather ? weather.description : "Carregando..."}
                  </span>
                </div>
              </div>

              <div className="flex-1 flex items-center justify-center gap-3 bg-indigo-50/60 border border-indigo-200/40 px-4 py-1 rounded-lg h-full">
                <Clock className="w-5 h-5 text-indigo-500" />
                <span className="text-xl md:text-2xl font-bold font-mono tracking-[0.2em] text-indigo-800 leading-none">
                  {currentTime.toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              </div>
            </div>
          </div>

          {/* Cartão de Exibição de Senha Chamada */}
          <div className="col-span-1 h-full min-h-0">
            <div
              className={`bg-white rounded-xl overflow-hidden shadow-lg border border-slate-200/60 relative flex flex-col justify-center h-full min-h-0 ${current &&
                (currentTime.getTime() -
                  new Date(current.called_at || new Date()).getTime()) /
                1000 <
                15
                ? "animate-call"
                : ""
                }`}
            >
              {current ? (
                <div className="w-full h-full flex flex-col items-center justify-between p-2 md:p-4 text-center">
                  <div className="w-full flex flex-col items-center">
                    <span className="text-[9px] md:text-xs font-black text-slate-450 uppercase tracking-[0.25em] mb-0.5 leading-none">
                      {(currentTime.getTime() -
                        new Date(current.called_at || new Date()).getTime()) /
                        1000 <
                        15 ? (
                        <span className="text-blue-600 animate-pulse font-extrabold">
                          Chamando Agora
                        </span>
                      ) : (
                        "Senha Atual"
                      )}
                    </span>
                    <span
                      className="font-black text-slate-800 leading-none tracking-tighter drop-shadow-sm"
                      style={{
                        color: current.color || "#1e293b",
                        fontSize: "var(--ticket-font-size)",
                      }}
                    >
                      {current.ticket_number}
                    </span>
                  </div>

                  {current.customer_name && (
                    <div className="text-lg md:text-2xl font-black text-blue-700 tracking-tight my-1 uppercase truncate max-w-full px-2 leading-tight">
                      {current.customer_name}
                    </div>
                  )}

                  <div className="flex flex-wrap justify-center items-center gap-1 my-0.5">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[9px] md:text-[11px] border border-blue-100 uppercase tracking-tight">
                      {current.service_name}
                    </span>
                    {current.is_priority === 1 && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold text-[9px] md:text-[11px] border border-amber-100 flex items-center gap-1 uppercase tracking-tight">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />{" "}
                        Prioritário
                      </span>
                    )}
                  </div>

                  <div className="w-full flex flex-col items-center">
                    <h3 className="text-slate-400 text-[9px] md:text-[10px] font-black uppercase tracking-widest opacity-60 mb-0.5">
                      Dirija-se para:
                    </h3>
                    <div
                      className="font-black text-slate-900 leading-tight tracking-tight px-2 w-full"
                      style={{ fontSize: "var(--room-font-size)" }}
                    >
                      {current.room_name || `Guichê ${current.room_id}`}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center text-slate-400 flex flex-col items-center justify-center h-full p-6">
                  <Users className="w-10 h-10 text-slate-300 mb-2 opacity-60 animate-pulse" />
                  <h2 className="text-lg md:text-xl font-black mb-1 uppercase tracking-tighter opacity-60 text-slate-400">
                    Aguarde sua vez
                  </h2>
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] opacity-40 text-slate-400">
                    Sistema de Atendimento
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Linha Divisória de Histórico */}
          <div className="col-span-2">
            <div className="bg-gradient-to-r from-sky-50 to-indigo-50 text-sky-850 py-1 px-6 rounded-lg flex items-center justify-between border border-sky-100 shadow-sm">
              <span className="text-xs md:text-sm font-extrabold uppercase tracking-[0.2em] text-sky-850">
                Histórico do Painel
              </span>
              <span className="text-[9px] font-bold opacity-75 uppercase tracking-widest text-indigo-700">
                Painel Histórico {next.length > 0 && `(Fila: ${next.length})`}
              </span>
            </div>
          </div>

          {/* Grid do Histórico Inferior */}
          {/* Grid do Histórico Inferior */}
          <div className="col-span-2">
            {/* Ajuste de altura do grid: min-h e max-h reduzidos */}
            <div className="grid grid-cols-4 gap-2 md:gap-3 h-full min-h-[90px] max-h-[120px] overflow-hidden">
              {displayHistory.map((ticket, index) => {
                if (!ticket) {
                  return (
                    <div
                      key={`empty-${index}`}
                      className="bg-slate-100/50 rounded-lg p-1.5 flex flex-col justify-center items-center border border-slate-200/30 opacity-40"
                    >
                      <span className="text-base md:text-lg font-bold text-slate-300 font-mono">
                        ----
                      </span>
                      <span className="text-[8px] font-bold text-slate-300 uppercase mt-0.5">
                        Vazio
                      </span>
                    </div>
                  );
                }

                const isNewest = index === 0;
                const statusData = getCardStatus(ticket);

                return (
                  <div
                    key={ticket.id}
                    // Paddings reduzidos de p-1.5/p-2 para p-1/p-1.5
                    className={`rounded-lg p-1 md:p-1.5 flex flex-col justify-between shadow-sm border transition-all duration-300 min-w-0 overflow-hidden ${isNewest
                      ? "bg-gradient-to-br from-blue-50/60 to-indigo-50/40 border-blue-300 shadow-[0_4px_15px_rgba(59,130,246,0.06)] ring-1 ring-blue-300/20"
                      : "bg-white border-slate-200/60"
                      }`}
                    title={
                      ticket.called_at
                        ? `Chamada às ${formatTime(ticket.called_at)}`
                        : undefined
                    }
                  >
                    {/* Header: Serviço e Status (Margem inferior reduzida para mb-0.5) */}
                    <div className="flex items-center justify-between gap-1 w-full mb-0.5">
                      <span
                        className="font-extrabold uppercase whitespace-nowrap overflow-hidden text-ellipsis text-slate-600"
                        style={{
                          fontSize: "clamp(8px, 0.6vw, 11px)",
                          letterSpacing: "-0.02em",
                        }}
                      >
                        {ticket.service_name || "Serviço"}
                      </span>
                      <span
                        className={`px-1 py-0.5 rounded font-black uppercase whitespace-nowrap border ${statusData.tone}`}
                        style={{
                          fontSize: "clamp(7px, 0.5vw, 10px)",
                          letterSpacing: "-0.02em",
                        }}
                      >
                        {statusData.label}
                      </span>
                    </div>

                    {/* Destaque Principal: Senha (Tamanho ajustado para caber no card menor) */}
                    <div className="flex flex-col items-center justify-center text-center my-auto">
                      <span
                        className="font-black tracking-tighter leading-none"
                        style={{
                          color: ticket.color || "#2563eb",
                          fontSize: "clamp(1.2rem, 2.2vw, 1.8rem)",
                        }}
                      >
                        {ticket.ticket_number}
                      </span>
                      {ticket.customer_name && (
                        <span
                          className="font-black text-slate-700 uppercase tracking-tight truncate max-w-full mt-0.5 leading-tight"
                          style={{ fontSize: "clamp(8px, 0.65vw, 11px)" }}
                        >
                          {ticket.customer_name}
                        </span>
                      )}
                    </div>

                    {/* Footer Discreto: Local de Atendimento / Recepção (Margem superior reduzida para mt-0.5) */}
                    <div
                      className="font-bold text-slate-400 uppercase tracking-tight text-center truncate max-w-full leading-none mt-0.5 opacity-80"
                      style={{ fontSize: "clamp(7px, 0.55vw, 10px)" }}
                    >
                      {ticket.room_name || `Guichê ${ticket.room_id || "—"}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Rodapé do Sistema */}
        <div className="flex items-center justify-between text-[10px] text-slate-400 px-2 font-black uppercase tracking-widest h-4 shrink-0">
          <div className="flex items-center gap-4">
            <span>SGA - Gestão de Atendimento</span>
            <div
              className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 font-bold text-[8px] ${isConnected ? "bg-emerald-500/10 text-emerald-600 border-emerald-200" : "bg-red-500/10 text-red-600 border-red-200"}`}
            >
              <div
                className={`w-1.5 h-1.5 rounded-full ${isConnected ? "bg-emerald-500" : "bg-red-500"} animate-pulse`}
              />
              {isConnected ? "ONLINE" : "OFFLINE"}
            </div>
          </div>
          <div className="flex gap-4">
            <span>v2.0 &bull; 2026</span>
            <span>Exibição em Tempo Real</span>
          </div>
        </div>

        {/* Modal Interativo de Inicialização de Áudio (Apenas para Web / PC) */}
        {!audioEnabled && (
          <div className="fixed inset-0 bg-white/90 backdrop-blur-md z-[9999] flex flex-col items-center justify-center p-8 text-center">
            <div className="w-20 h-20 bg-blue-600 rounded-full flex items-center justify-center mb-6 animate-bounce">
              <Volume2 className="w-10 h-10 text-white" />
            </div>
            <h2 className="text-3xl font-black text-slate-800 mb-3">
              Áudio Desativado
            </h2>
            <p className="text-slate-600 text-lg mb-8 max-w-md">
              É necessária uma interação inicial para habilitar avisos sonoros
              de senhas.
            </p>
            <button
              onClick={() => {
                setAudioEnabled(true);
                const utterance = new SpeechSynthesisUtterance("");
                window.speechSynthesis.speak(utterance);
              }}
              className="px-10 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-xl font-bold rounded-xl shadow-xl hover:scale-105 active:scale-95 transition-all"
            >
              ATIVAR ÁUDIO DO SISTEMA
            </button>
          </div>
        )}

        <style
          dangerouslySetInnerHTML={{
            __html: `
          :root {
            --ticket-font-size: ${isWebView ? "clamp(2.5rem, 6vw, 4.8rem)" : "clamp(2.2rem, 6vw, 4.4rem)"};
            --room-font-size: ${isWebView ? "clamp(1.1rem, 2.5vw, 1.8rem)" : "clamp(1rem, 2.2vw, 1.6rem)"};
          }
          .animate-call {
            animation: call-ping 2s cubic-bezier(0,0,0.2,1) infinite;
          }
          @keyframes call-ping {
            0% { background-color: rgba(59,130,246,0); }
            50% { background-color: rgba(59,130,246,0.08); }
            100% { background-color: rgba(59,130,246,0); }
          }
        `,
          }}
        />
      </div>
    </div>
  );
}