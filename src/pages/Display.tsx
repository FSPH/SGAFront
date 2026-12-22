import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams } from "react-router";
import { Volume2, Wifi, Users, Clock } from "lucide-react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { isAnnounceableCall } from "./displayCalls";
import { DisplayState, TicketType } from "@/shared/types";
import { API_FALLBACK } from "@/lib/apiClient";
import { formatNameForSpeech } from "@/utils/speech";
import { PriorityBadge } from "@/components/PriorityBadge";


const setSpokenId = (id: number) =>
  localStorage.setItem("sga_last_spoken_id", id.toString());

const formatYoutubeUrl = (url: string, loop = false) => {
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

  let baseUrl = `https://www.youtube.com/embed/${videoId}?autoplay=1&controls=0&modestbranding=1&rel=0&enablejsapi=1&fs=0&iv_load_policy=3&vq=hd720`;
  if (loop) baseUrl += `&loop=1&playlist=${videoId}`;
  if (origin && origin.startsWith("http")) {
    baseUrl += `&origin=${encodeURIComponent(origin)}`;
  }
  return baseUrl;
};

export default function Display() {
  const { panelId } = useParams<{ panelId?: string }>();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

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

  // ---------- Queue Logic ----------
  const [callQueue, setCallQueue] = useState<TicketType[]>([]);
  const [activeCall, setActiveCall] = useState<TicketType | null>(null);
  const [activeCallTimestamp, setActiveCallTimestamp] = useState<number | null>(null);
  const seenCallsRef = useRef<Set<string>>(new Set());
  const fetchSeqRef = useRef(0);
  const isInitialLoadRef = useRef(true);
  const [panelNotFound, setPanelNotFound] = useState(false);

  const isWebView = window.location.search.includes("webview=true");

  // ---------- Audio Ducking ----------
  useEffect(() => {
    function setPlayerVolume(volume: number) {
      const video = document.querySelector("video") as HTMLVideoElement | null;
      if (video) video.volume = volume;
      if (iframeRef.current?.contentWindow) {
        try {
          iframeRef.current.contentWindow.postMessage(
            JSON.stringify({ event: "command", func: "setVolume", args: [Math.round(volume * 100)] }),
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
        const payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (payload?.type === "ducking_start") onDuckingStart();
        if (payload?.type === "ducking_end") onDuckingEnd();
      } catch { }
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

  // ---------- Clima ----------
  useEffect(() => {
    async function fetchWithTimeout(url: string, timeoutMs = 4000): Promise<Response> {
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
        response = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?${params}`, 4000);
      } catch {
        try {
          response = await fetchWithTimeout(`http://api.open-meteo.com/v1/forecast?${params}`, 4000);
        } catch (httpErr) {
          console.error("Falha crítica na API de Clima:", httpErr);
          return;
        }
      }
      try {
        const weatherJson = await response.json();
        if (weatherJson?.current) {
          const temp = Math.round(weatherJson.current.temperature_2m);
          const code = weatherJson.current.weather_code;
          let icon = "☀️", description = "Limpo";
          if (code === 0) { icon = "☀️"; description = "Limpo"; }
          else if (code >= 1 && code <= 3) { icon = "🌤️"; description = "Nublado"; }
          else if (code === 45 || code === 48) { icon = "🌫️"; description = "Nevoeiro"; }
          else if ((code >= 51 && code <= 55) || (code >= 61 && code <= 65) || (code >= 80 && code <= 82)) { icon = "🌧️"; description = "Chuva"; }
          else if (code >= 71 && code <= 77) { icon = "🌨️"; description = "Neve"; }
          else if (code >= 95) { icon = "⛈️"; description = "Tempestade"; }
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

  // ---------- Fetch State ----------
  const fetchState = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const url = panelId ? `/api/display/${panelId}?t=${Date.now()}` : `/api/display?t=${Date.now()}`;
      // Usando fetch nativo diretamente para não injetar tokens na chamada estática
      let targetUrl = url;
      if (url.startsWith('/')) {
        const apiBase = import.meta.env.VITE_API_BASE;
        if (window.location.protocol === 'file:') {
          targetUrl = `${(apiBase || API_FALLBACK).replace(/\/$/, '')}${url}`;
        } else if (apiBase) {
          targetUrl = `${apiBase.replace(/\/$/, '')}${url}`;
        }
      }

      const res = await fetch(targetUrl);
      if (res.status === 404) {
        if (seq === fetchSeqRef.current) { setData(null); setPanelNotFound(true); }
        return;
      }
      if (!res.ok) throw new Error(`Falha HTTP: ${res.status}`);
      const json = await res.json();
      // Descarta respostas fora de ordem / de um painel anterior
      if (seq !== fetchSeqRef.current) return;
      setPanelNotFound(false);
      setData(json);
    } catch (err) {
      console.error("Erro de requisição Http no painel:", err);
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  }, [panelId]);

  // Ao trocar de painel, descarta estado do painel anterior (evita narrar/exibir chamadas de outro painel)
  useEffect(() => {
    fetchSeqRef.current++;
    isInitialLoadRef.current = true;
    seenCallsRef.current = new Set();
    setData(null);
    setPanelNotFound(false);
    setCallQueue([]);
    setActiveCall(null);
    setActiveCallTimestamp(null);
    setLoading(true);
  }, [panelId]);

  const { isConnected } = useWebSocket((msg) => {
    if (["ticket_called", "display_update", "ticket_started", "ticket_finished", "ticket_next_step", "ticket_updated", "call:new", "ticket_created", "display_panels_updated"].includes(msg.type)) {
      void fetchState();
    }
  }, { resource: { panelId } });

  useEffect(() => {
    const bootstrap = window.setTimeout(() => { void fetchState(); }, 0);
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000);
    const pollInterval = setInterval(() => { void fetchState(); }, isConnected ? 40000 : 12000);
    return () => {
      window.clearTimeout(bootstrap);
      clearInterval(clockInterval);
      clearInterval(pollInterval);
    };
  }, [fetchState, isConnected]);

  // ---------- Queue Processing ----------
  const queueTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!data) return;

    const allRecentCalls = [];
    if (data.currentCall) allRecentCalls.push(data.currentCall);
    if (data.lastCalls && data.lastCalls.length > 0) {
      allRecentCalls.push(...data.lastCalls);
    }

    if (isInitialLoadRef.current) {
      isInitialLoadRef.current = false;
      // Na carga inicial, marca todas as senhas que já vieram como "vistas" para não enfileirar velhas
      allRecentCalls.forEach(call => {
        const callId = `${call.id}_${call.called_at}`;
        seenCallsRef.current.add(callId);
      });
      // Exibe a chamada mais recente na tela se existir
      if (data.currentCall) {
        setActiveCall(data.currentCall);
      }
      return;
    }

    // Não é carga inicial. Senhas novas devem ir para a fila!
    const sortedCalls = allRecentCalls.sort((a, b) => {
      const timeA = a.called_at ? new Date(a.called_at).getTime() : 0;
      const timeB = b.called_at ? new Date(b.called_at).getTime() : 0;
      return timeA - timeB; // Mais antigas primeiro
    });

    const newQueueItems: TicketType[] = [];
    for (const call of sortedCalls) {
      const callId = `${call.id}_${call.called_at}`;
      if (!seenCallsRef.current.has(callId)) {
        seenCallsRef.current.add(callId);
        // Histórico (já finalizada/ausente/em atendimento) é marcado como visto mas não entra na fila: não anuncia nem destaca.
        if (isAnnounceableCall(call)) newQueueItems.push(call);
      }
    }

    if (newQueueItems.length > 0) {
      setCallQueue(prev => [...prev, ...newQueueItems]);
    }
  }, [data]);

  // Processador da fila que não depende de `currentTime`
  useEffect(() => {
    if (callQueue.length > 0 && activeCallTimestamp === null) {
      const nextCall = callQueue[0];

      setActiveCall(nextCall);
      setActiveCallTimestamp(Date.now());
      setCallQueue(prev => prev.slice(1));

      // Limpa a chamada ativa após 15 segundos para liberar a próxima
      if (queueTimeoutRef.current) window.clearTimeout(queueTimeoutRef.current);
      queueTimeoutRef.current = window.setTimeout(() => {
        setActiveCallTimestamp(null);
      }, 15000);
    }
  }, [callQueue, activeCallTimestamp]);

  const recent = useMemo(() => data?.lastCalls || data?.recent || [], [data]);
  const historyKey = `sga_display_history_v2_${panelId || "default"}`;

  const historyItems = useMemo(() => {
    try {
      const saved = localStorage.getItem(historyKey);
      const persisted = saved ? (JSON.parse(saved) as TicketType[]) : [];
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const onlyTodayPersisted = persisted.filter(ticket => {
        if (!ticket.created_at) return false;
        return new Date(ticket.created_at).getTime() >= startOfToday.getTime();
      });
      // IMPORTANTE: `recent` deve vir DEPOIS para vencer colisões no Map.
      // No JavaScript, a última entrada para uma chave duplicada é a que fica.
      // Colocar `recent` por último garante que o status fresco do backend
      // sempre sobrescreve entradas stale do localStorage.
      const merged = Array.from(
        new Map([...(Array.isArray(onlyTodayPersisted) ? onlyTodayPersisted : []), ...recent].map(t => [t.id, t])).values()
      );
      // Após o merge, atualiza os status dos itens persistidos com os do recent
      // para garantir que o status mais recente sempre prevalece.
      const recentMap = new Map(recent.map(t => [t.id, t]));
      const mergedWithFreshStatus = merged.map(t => {
        const fresh = recentMap.get(t.id);
        return fresh ? { ...t, status: fresh.status } : t;
      });
      mergedWithFreshStatus.sort((a, b) => {
        const timeA = a.called_at ? new Date(a.called_at).getTime() : 0;
        const timeB = b.called_at ? new Date(b.called_at).getTime() : 0;
        return timeB - timeA;
      });
      const sliced = mergedWithFreshStatus.slice(0, 4);
      if (sliced.length > 0) {
        localStorage.setItem(historyKey, JSON.stringify(sliced));
      } else {
        localStorage.removeItem(historyKey);
      }
      return sliced;
    } catch (error) {
      console.warn("Erro ao processar histórico local:", error);
      return recent.slice(0, 4);
    }
  }, [historyKey, recent]);

  // ---------- Vozes TTS ----------
  const cachedVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    function loadVoices() {
      const voices = window.speechSynthesis?.getVoices() ?? [];
      if (voices.length > 0) cachedVoicesRef.current = voices;
    }
    loadVoices();
    window.speechSynthesis?.addEventListener("voiceschanged", loadVoices);
    return () => window.speechSynthesis?.removeEventListener("voiceschanged", loadVoices);
  }, []);

  const speak = useCallback((ticket: TicketType | any) => {
    let text = `Senha ${ticket.ticket_number}.`;
    if (ticket.customer_name) text += ` ${formatNameForSpeech(ticket.customer_name)}.`;
    text += ` Dirija-se ${ticket.room_type === "guiche" ? "ao" : "à"} ${ticket.room_name || "recepção"}.`;

    const nativeWebView = (window as Window & { ReactNativeWebView?: { postMessage: (message: string) => void } }).ReactNativeWebView;
    if (nativeWebView) {
      nativeWebView.postMessage(JSON.stringify({ type: "speak", text }));
      return;
    }
    try {
      const bell = new Audio("/ding.mp3");
      bell.volume = 1.0;
      bell.play().catch(error => console.warn("Bloqueio do navegador:", error));
    } catch (error) {
      console.error("Falha de áudio local:", error);
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
    window.speechSynthesis.cancel();
    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = cachedVoicesRef.current.length > 0 ? cachedVoicesRef.current : window.speechSynthesis.getVoices();
      const brVoice = voices.find(v => v.lang.includes("pt-BR")) || voices.find(v => v.lang.includes("pt"));
      if (brVoice) utterance.voice = brVoice;
      utterance.lang = "pt-BR";
      utterance.rate = 0.88;
      window.speechSynthesis.speak(utterance);
    }, 1400);
  }, []);

  useEffect(() => {
    if (!activeCall || !audioEnabled) return;
    const call = activeCall;
    const lastSpokenKey = `sga_last_spoken_${call.id}`;
    const lastSpokenTime = localStorage.getItem(lastSpokenKey);
    if (call.called_at !== lastSpokenTime) {
      speak(call);
      localStorage.setItem(lastSpokenKey, call.called_at || "");
      setSpokenId(call.id);
    }
  }, [activeCall, audioEnabled, speak]);

  // ---------- Loading / Error ----------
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
        <div className={`relative z-10 text-center p-8 rounded-xl border border-slate-200/60 max-w-md shadow-xl ${isWebView ? "bg-white" : "bg-white/70 backdrop-blur-md"}`}>
          <Wifi className="w-12 h-12 mx-auto mb-4 text-red-500 animate-pulse" />
          <h2 className="text-2xl font-black mb-2 text-slate-800 uppercase tracking-tight">{panelNotFound ? "Painel não encontrado" : "Sem Conexão"}</h2>
          <p className="text-slate-500 mb-6 text-sm">
            {panelNotFound
              ? `O painel ${panelId ? `#${panelId} ` : ""}não existe ou foi removido. Verifique o endereço configurado nesta TV.`
              : `Não foi possível carregar os dados do painel ${panelId ? `#${panelId}` : ""}.`}
          </p>
          <button onClick={() => { setLoading(true); fetchState(); }} className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold rounded-lg shadow-md">
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  let activeCallFresh = activeCall;
  if (activeCall) {
    const fresh = data?.lastCalls?.find(t => t.id === activeCall.id) || (data?.currentCall?.id === activeCall.id ? data?.currentCall : null);
    // Só mescla dados frescos quando o called_at bate — evita que flags legadas
    // (is_finished, atendido) de uma chamada anterior contaminem uma rechamada.
    if (fresh && fresh.called_at === activeCall.called_at) {
      activeCallFresh = { ...activeCall, ...fresh };
    }
  }

  const isFinished = activeCallFresh
    ? ["finished", "finalizado", "atendido", "absent", "ausente", "concluido", "unfit"].includes(activeCallFresh.status?.toLowerCase() || "")
    || (activeCallFresh as any).is_finished
    || (activeCallFresh as any).concluido
    || (activeCallFresh as any).atendido
    : false;

  const current = (activeCallFresh && !isFinished) ? activeCallFresh : data?.currentCall;
  const next = data?.nextCalls || [];
  const media = data?.media;

  const formatTime = (iso?: string | null) => {
    if (!iso) return "--:--";
    return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  };

  const getCardStatus = (ticket: TicketType | any) => {
    const s = ticket.status?.toLowerCase();
    if (
      s === "finished" ||
      s === "finalizado" ||
      s === "atendido" ||
      s === "concluido" ||
      s === "unfit" ||
      ticket.atendido === true || ticket.is_finished === true || ticket.concluido === true
    ) {
      return { label: "ATENDIDO", tone: "bg-[#DCFCE7] text-[#15803D] border-[#15803D]/20" };
    }
    if (
      s === "in_service" ||
      s === "inservice" ||
      s === "em_atendimento" ||
      ticket.emAtendimento === true
    ) {
      return { label: "EM ATENDIMENTO", tone: "bg-[#DBEAFE] text-[#1D4ED8] border-[#1D4ED8]/20" };
    }
    if (s === "called" || s === "chamado") {
      return { label: "CHAMADO", tone: "bg-[#FEF9C3] text-[#854D0E] border-[#854D0E]/20" };
    }
    if (s === "absent" || s === "ausente") {
      return { label: "AUSENTE", tone: "bg-rose-100 text-rose-700 border-rose-200" };
    }
    if (s === "paused" || s === "pausado") {
      return { label: "PAUSADO", tone: "bg-amber-100 text-amber-700 border-amber-200" };
    }
    return { label: "EM ESPERA", tone: "bg-slate-100 text-slate-700 border-slate-200" };
  };

  const displayHistory: (TicketType | null)[] = [...historyItems];
  while (displayHistory.length < 4) displayHistory.push(null);

  const isCalling = activeCallTimestamp !== null
    ? true
    : current
      ? (currentTime.getTime() - new Date(current.called_at || new Date()).getTime()) / 1000 < 15
      : false;

  // Senha prioritária chamada: o card ganha selo + nome mais longos, então a senha encolhe (classe display-compact)
  // para tudo caber sem cortar. O histórico cresce só quando algum card tem selo de prioridade.
  const isPriorityCall = current?.is_priority === 1;
  const historyHasPriority = displayHistory.some((t) => t?.is_priority === 1);

  // ---------- Render ----------
  return (
    <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-hidden select-none">
      {!isWebView && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
          <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
          <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
        </div>
      )}

      {/* Layout raiz: coluna com padding e gap uniformes */}
      <div className="relative z-10 flex flex-col h-full p-3 gap-3">

        {/* ══════════════════════════════════════════════
            CORPO PRINCIPAL — 2 colunas: vídeo | direita
            vídeo: flex-[55] / direita: flex-[45]
            ══════════════════════════════════════════════ */}
        <div className="flex gap-3 flex-1 min-h-0 overflow-hidden">

          {/* ── Coluna Esquerda: Player de Mídia ── */}
          <div className="flex-[55] min-w-0 rounded-2xl overflow-hidden border border-slate-200/60 shadow-lg bg-slate-100 relative">
            {!media || (!media.url && (!media.videoPlaylist || (media.videoPlaylist as string[]).length === 0)) ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <img
                  src={data?.unitLogo || "/placeholder-logo.png"}
                  className="w-1/4 aspect-square opacity-20 grayscale object-contain animate-pulse"
                  alt="Logo"
                />
              </div>
            ) : (
              <>
                {/* YouTube-only mode */}
                {media.type === "youtube" && media.url && (
                  <iframe
                    ref={iframeRef}
                    key="youtube-player"
                    className="absolute inset-0 border-0 bg-transparent"
                    src={`${formatYoutubeUrl(media.url, !!(media as any).youtubeLoop)}&mute=${(!audioEnabled || !media.playMediaAudio) ? 1 : 0}`}
                    title="Media Player"
                    allow="autoplay; encrypted-media"
                    referrerPolicy="strict-origin-when-cross-origin"
                    loading="eager"
                    style={{ width: "100%", height: "100%", border: "none" }}
                  />
                )}

                {/* Video-only mode — carrossel com videoPlaylist */}
                {media.type === "video" && (() => {
                  const videoList: string[] = Array.isArray((media as any).videoPlaylist) && (media as any).videoPlaylist.length > 0
                    ? (media as any).videoPlaylist
                    : (typeof media.url === "string"
                      ? media.url.split(/[\n,]/).map((u: string) => u.trim()).filter((u: string) => u.length > 0 && (u.startsWith("http") || u.startsWith("/")))
                      : []);
                  if (videoList.length === 0) {
                    return <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-white text-xs">Nenhum vídeo configurado</div>;
                  }
                  const activeSrc = videoList[currentVideoIndex % videoList.length];
                  return (
                    <video
                      key={`local-video-${currentVideoIndex}`}
                      src={activeSrc}
                      className="absolute inset-0 object-cover bg-black"
                      autoPlay muted={!audioEnabled || !media.playMediaAudio} playsInline controls={false} preload="auto"
                      style={{ width: "100%", height: "100%" }}
                      onEnded={(e) => {
                        if (videoList.length > 1) {
                          setCurrentVideoIndex(prev => (prev + 1) % videoList.length);
                        } else {
                          e.currentTarget.currentTime = 0;
                          e.currentTarget.play().catch(err => console.warn("Erro ao reiniciar:", err));
                        }
                      }}
                      onError={() => {
                        if (videoList.length > 1) setTimeout(() => setCurrentVideoIndex(prev => (prev + 1) % videoList.length), 2000);
                      }}
                    />
                  );
                })()}

                {/* Mixed mode — alternates YouTube iframe and local video */}
                {media.type === "mixed" && (() => {
                  const videoList: string[] = Array.isArray((media as any).videoPlaylist) ? (media as any).videoPlaylist : [];
                  // Even indices = YouTube, Odd indices = local video carousel slot
                  const showYouTube = currentVideoIndex % 2 === 0 || videoList.length === 0;
                  if (showYouTube && media.url) {
                    return (
                      <iframe
                        ref={iframeRef}
                        key={`mixed-yt-${currentVideoIndex}`}
                        className="absolute inset-0 border-0 bg-transparent"
                        src={`${formatYoutubeUrl(media.url, false)}&mute=${(!audioEnabled || !media.playMediaAudio) ? 1 : 0}`}
                        title="Media Player"
                        allow="autoplay; encrypted-media"
                        referrerPolicy="strict-origin-when-cross-origin"
                        loading="eager"
                        style={{ width: "100%", height: "100%", border: "none" }}
                        onLoad={() => {
                          // After 30s switch to video
                          if (videoList.length > 0) {
                            setTimeout(() => setCurrentVideoIndex(prev => prev + 1), 30000);
                          }
                        }}
                      />
                    );
                  }
                  const vidIdx = Math.floor(currentVideoIndex / 2) % Math.max(videoList.length, 1);
                  const activeSrc = videoList[vidIdx];
                  if (!activeSrc) return null;
                  return (
                    <video
                      key={`mixed-vid-${currentVideoIndex}`}
                      src={activeSrc}
                      className="absolute inset-0 object-cover bg-black"
                      autoPlay muted={!audioEnabled || !media.playMediaAudio} playsInline controls={false} preload="auto"
                      style={{ width: "100%", height: "100%" }}
                      onEnded={() => setCurrentVideoIndex(prev => prev + 1)}
                      onError={() => setTimeout(() => setCurrentVideoIndex(prev => prev + 1), 2000)}
                    />
                  );
                })()}

                {/* Image mode */}
                {media.type === "image" && (
                  <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${media.url})` }} />
                )}
              </>
            )}
          </div>


          {/* ── Coluna Direita: Card único com header + senha ── */}
          {/* Um único card branco que contém widgets no topo e a senha abaixo */}
          <div className={`flex-[45] min-w-0 flex flex-col overflow-hidden rounded-2xl border border-slate-200/60 shadow-lg ${isWebView ? "bg-white" : "bg-white/80 backdrop-blur-md"} ${isCalling ? "animate-call" : ""}`}>

            {/* ── Widgets: Logo | Clima | Hora — borda inferior separa do conteúdo de senha ── */}
            <div className="shrink-0 flex items-stretch gap-0 border-b border-slate-100">
              {/* Logo */}
              <div className="flex-1 flex items-center justify-center gap-2 bg-blue-50/60 px-3 py-3 min-w-0 border-r border-slate-100">
                {data?.unitLogo ? (
                  <img src={data.unitLogo} className="h-8 object-contain max-w-full" alt="Logo" />
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="bg-blue-600 w-8 h-6 flex items-center justify-center rounded-lg shadow-sm shrink-0">
                      <Users className="w-3 h-3 text-white" />
                    </div>
                    <span className="font-black text-xs text-blue-800 tracking-tight truncate">SIGA</span>
                  </div>
                )}
              </div>

              {/* Clima */}
              <div className="flex-1 flex items-center justify-center gap-2 bg-amber-50/60 px-3 py-3 min-w-0 border-r border-slate-100">
                <span className="text-xl leading-none shrink-0">{weather ? weather.icon : "🌤️"}</span>
                <div className="flex flex-col text-left min-w-0">
                  <span className="font-extrabold leading-none text-amber-800 truncate" style={{ fontSize: "clamp(0.75rem, 1.4vw, 1.1rem)" }}>
                    {weather ? `${weather.temp}°C` : "--°C"}
                  </span>
                  <span className="text-amber-600 font-bold uppercase tracking-wider truncate" style={{ fontSize: "clamp(8px, 0.7vw, 10px)" }}>
                    {weather ? weather.description : "Carregando..."}
                  </span>
                </div>
              </div>

              {/* Relógio */}
              <div className="flex-1 flex items-center justify-center gap-1.5 bg-indigo-50/60 px-3 py-3 min-w-0">
                <Clock className="w-6 h-6 text-indigo-500 shrink-0" />
                <span className="font-bold font-mono text-indigo-800 leading-none tracking-tight" style={{ fontSize: "clamp(1.1rem, 1.6vw, 1.3rem)" }}>
                  {currentTime.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
              </div>
            </div>

            {/* ── Área da Senha Atual — ocupa todo o espaço restante ── */}
            <div className={`flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden p-4 text-center ${isPriorityCall ? "display-compact" : ""}`}>
              {current ? (
                <>
                  {/* Label status */}
                  <span className="shrink-0 font-black text-slate-400 uppercase tracking-[0.25em] mb-1 leading-none" style={{ fontSize: "clamp(8px, 0.8vw, 11px)" }}>
                    {isCalling ? (
                      <span className="text-blue-600 animate-pulse font-extrabold">Chamando Agora</span>
                    ) : (
                      "Senha Atual"
                    )}
                  </span>

                  {/* Número da senha */}
                  <span
                    className="shrink-0 font-black leading-none tracking-tighter drop-shadow-sm"
                    style={{ color: current.color || "#1e293b", fontSize: "var(--ticket-font-size)" }}
                  >
                    {current.ticket_number}
                  </span>

                  {/* Nome do cliente */}
                  {current.customer_name && (
                    <div className="shrink-0 font-black text-blue-700 tracking-tight my-1.5 uppercase line-clamp-2 break-words max-w-full px-2 leading-tight" style={{ fontSize: "clamp(0.9rem, min(2vw, 3.4vh), 1.75rem)" }}>
                      {current.customer_name}
                    </div>
                  )}

                  {/* Serviço + tipo de prioridade na mesma linha (quebra só se faltar largura): economiza altura.
                      O selo de prioridade é texto + emoji, não só cor. */}
                  <div className="shrink-0 flex flex-wrap justify-center items-center gap-1.5 my-1 max-w-full">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold border border-blue-100 uppercase tracking-tight" style={{ fontSize: "clamp(8px, 0.8vw, 12px)" }}>
                      {current.service_name}
                    </span>
                    <PriorityBadge ticket={current} size="lg" />
                  </div>

                  {/* Local */}
                  <div className="shrink-0 w-full flex flex-col items-center mt-1.5">
                    <h3 className="font-black text-slate-400 uppercase tracking-widest mb-1" style={{ fontSize: "clamp(8px, 0.7vw, 11px)" }}>
                      Dirija-se para:
                    </h3>
                    <div className="font-black text-slate-900 leading-tight tracking-tight px-2 w-full" style={{ fontSize: "var(--room-font-size)" }}>
                      {current.room_name || `Guichê ${current.room_id}`}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center text-slate-200">
                  <h2 className="text-2xl md:text-5xl font-black mb-3 uppercase tracking-tighter opacity-40">Aguarde sua vez</h2>
                  <p className="text-sm md:text-lg font-black uppercase tracking-[0.3em] opacity-30">Sistema de Atendimento</p>
                </div>
              )}
            </div>


          </div>
        </div>

        {/* ══════════════════════════════════════════════
            HISTÓRICO  —  ocupa largura total abaixo
            ══════════════════════════════════════════════ */}
        <div className="shrink-0 flex flex-col gap-2">
          {/* Barra divisória */}
          <div className="bg-gradient-to-r from-sky-50 to-indigo-50 py-1 px-5 rounded-xl flex items-center justify-between border border-sky-100 shadow-sm">
            <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-sky-800">
              Histórico do Painel
            </span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">
              Painel Histórico {next.length > 0 && `(Fila: ${next.length})`}
            </span>
          </div>

          {/* Grid 4 colunas */}
          <div className="grid grid-cols-4 gap-2 md:gap-3" style={{ height: historyHasPriority ? "clamp(104px, 19vh, 150px)" : "clamp(90px, 14vh, 130px)" }}>
            {displayHistory.map((ticket, index) => {
              if (!ticket) {
                return (
                  <div key={`empty-${index}`} className="bg-slate-100/50 rounded-xl flex flex-col justify-center items-center border border-slate-200/30 opacity-40">
                    <span className="text-base font-bold text-slate-300 font-mono">----</span>
                    <span className="text-[8px] font-bold text-slate-300 uppercase mt-0.5">Vazio</span>
                  </div>
                );
              }
              const isNewest = index === 0;
              const statusData = getCardStatus(ticket);
              return (
                <div
                  key={ticket.id}
                  className={`rounded-xl p-1.5 flex flex-col justify-between shadow-sm border transition-all duration-300 min-w-0 overflow-hidden ${isNewest
                    ? "bg-gradient-to-br from-blue-50/60 to-indigo-50/40 border-blue-300 ring-1 ring-blue-300/20"
                    : "bg-white border-slate-200/60"
                    }`}
                  title={ticket.called_at ? `Chamada às ${formatTime(ticket.called_at)}` : undefined}
                >
                  {/* Serviço + Status */}
                  <div className="flex items-center justify-between gap-1 w-full mb-0.5">
                    <span
                      className="font-extrabold uppercase whitespace-nowrap overflow-hidden text-ellipsis text-slate-600"
                      style={{ fontSize: "clamp(8px, 0.6vw, 11px)", letterSpacing: "-0.02em" }}
                    >
                      {ticket.service_name || "Serviço"}
                    </span>
                    <span
                      className={`px-1 py-0.5 rounded font-black uppercase whitespace-nowrap border ${statusData.tone}`}
                      style={{ fontSize: "clamp(7px, 0.5vw, 10px)", letterSpacing: "-0.02em" }}
                    >
                      {statusData.label}
                    </span>
                  </div>

                  {/* Número + Nome */}
                  <div className="flex flex-col items-center justify-center text-center my-auto min-w-0 w-full">
                    {/* Número + selo lado a lado (quebra se faltar largura): senha prioritária não ganha linha extra */}
                    <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 max-w-full">
                      <span
                        className="font-black tracking-tighter leading-none"
                        style={{ color: ticket.color || "#2563eb", fontSize: "clamp(1.2rem, 2.2vw, 1.8rem)" }}
                      >
                        {ticket.ticket_number}
                      </span>
                      <PriorityBadge ticket={ticket} size="sm" />
                    </div>
                    {ticket.customer_name && (
                      <span
                        className="font-black text-slate-700 uppercase tracking-tight truncate max-w-full mt-0.5 leading-tight"
                        style={{ fontSize: "clamp(8px, 0.65vw, 11px)" }}
                      >
                        {ticket.customer_name}
                      </span>
                    )}
                  </div>

                  {/* Sala */}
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

        {/* ── Rodapé ── */}
        <div className="flex items-center justify-between text-[10px] text-slate-400 px-1 font-black uppercase tracking-widest shrink-0">
          <div className="flex items-center gap-4">
            <span>SGA - Gestão de Atendimento</span>
            <div className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 font-bold text-[8px] ${isConnected ? "bg-emerald-500/10 text-emerald-600 border-emerald-200" : "bg-red-500/10 text-red-600 border-red-200"}`}>
              <div className={`w-1.5 h-1.5 rounded-full ${isConnected ? "bg-emerald-500" : "bg-red-500"} animate-pulse`} />
              {isConnected ? "ONLINE" : "OFFLINE"}
            </div>
          </div>
          <div className="flex gap-4">
            <span>&copy; 2026 Alltech Sistemas. Todos os direitos reservados.</span>
          </div>

        </div>
      </div>

      {/* Modal de ativação de áudio */}
      {!audioEnabled && (
        <div className="fixed inset-0 bg-white/90 backdrop-blur-md z-[9999] flex flex-col items-center justify-center p-8 text-center">
          <div className="w-20 h-20 bg-blue-600 rounded-full flex items-center justify-center mb-6 animate-bounce">
            <Volume2 className="w-10 h-10 text-white" />
          </div>
          <h2 className="text-3xl font-black text-slate-800 mb-3">Áudio Desativado</h2>
          <p className="text-slate-600 text-lg mb-8 max-w-md">
            É necessária uma interação inicial para habilitar avisos sonoros de senhas.
          </p>
          <button
            onClick={() => {
              setAudioEnabled(true);
              // Test speech and mp3 to "wake up" the engine and test volume
              const testChime = new Audio('/chamada.mp3');
              testChime.play().catch(() => { });

              if (typeof window !== "undefined" && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== "undefined") {
                setTimeout(() => {
                  const utterance = new SpeechSynthesisUtterance("Sistema pronto");
                  utterance.volume = 0; // Silent test
                  window.speechSynthesis.speak(utterance);
                }, 1500);
                const utteranceEmpty = new SpeechSynthesisUtterance("");
                window.speechSynthesis.speak(utteranceEmpty);
              }
            }}
            className="px-10 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-xl font-bold rounded-xl shadow-xl hover:scale-105 active:scale-95 transition-all"
          >
            ATIVAR ÁUDIO DO SISTEMA
          </button>
        </div>
      )}

      <style dangerouslySetInnerHTML={{
        __html: `
        :root {
          /* min(vw, vh): em telas baixas (ex.: TV Android 960x540 CSS px) a altura limita, não só a largura */
          --ticket-font-size: clamp(3rem, min(10vw, 15vh), 8rem);
          --room-font-size: clamp(1.5rem, min(4vw, 6.5vh), 3.5rem);
          --header-height: clamp(60px, 10vh, 100px);
        }

        @media (min-width: 1921px) {
          :root { font-size: 22px; }
        }
        
        @media (min-width: 3841px) {
          :root { font-size: 32px; }
        }

        @media (max-width: 1024px) and (orientation: portrait) {
          .display-grid { grid-template-columns: 1fr !important; overflow-y: auto !important; }
          .left-panel { height: auto !important; min-height: 80vh; }
          .right-panel { height: auto !important; }
        }

        @media (max-width: 640px) {
          :root { font-size: 14px; }
          .p-4 { padding: 0.75rem; }
          .gap-4 { gap: 0.75rem; }
        }

        /* Senha prioritária: mais itens no card (selo + nome longo), então senha e sala encolhem um pouco */
        .display-compact {
          --ticket-font-size: clamp(2.5rem, min(8.5vw, 12vh), 6.5rem);
          --room-font-size: clamp(1.25rem, min(3.4vw, 5vh), 3rem);
        }

        .animate-call {
          animation: call-ping 2s cubic-bezier(0,0,0.2,1) infinite;
        }
        @keyframes call-ping {
          0%   { background-color: rgba(59,130,246,0);    }
          50%  { background-color: rgba(59,130,246,0.08); }
          100% { background-color: rgba(59,130,246,0);    }
        }
      ` }} />
    </div>
  );
}