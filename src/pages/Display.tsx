import { useState, useEffect } from 'react';
import { useParams } from 'react-router';
import { Volume2, Wifi, Users, Clock } from 'lucide-react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { DisplayState, TicketType } from '@/shared/types';
import { apiClient } from '@/lib/apiClient';

// Helper for TTS persistence
const setSpokenId = (id: number) => localStorage.setItem('sga_last_spoken_id', id.toString());

// Helper to fix YouTube URLs for iframes and enable autoplay/mute
const formatYoutubeUrl = (url: string) => {
  if (!url) return '';

  let videoId = '';
  try {
    if (url.includes('shorts/')) {
      videoId = url.split('shorts/')[1].split(/[?&]/)[0];
    } else if (url.includes('watch?v=')) {
      videoId = url.split('watch?v=')[1].split(/[?&]/)[0];
    } else if (url.includes('youtu.be/')) {
      videoId = url.split('youtu.be/')[1].split(/[?&]/)[0];
    } else if (url.includes('embed/')) {
      videoId = url.split('embed/')[1].split(/[?&]/)[0];
    } else {
      const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
      const match = url.match(regExp);
      if (match && match[2].length === 11) videoId = match[2];
    }
  } catch (e) {
    console.error('Erro ao formatar URL do YouTube:', e);
  }

  if (!videoId) return url;

  // CORREÇÃO: Adicionado origin e habilitado JS API
  const origin = window.location.origin;
  return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=1&modestbranding=1&rel=0&enablejsapi=1&origin=${origin}`;
};

export default function Display() {
  const { panelId } = useParams<{ panelId?: string }>();

  // State
  const [data, setData] = useState<DisplayState | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [weather, setWeather] = useState<{ temp: number; description: string; icon: string } | null>(null);

  // ---------- Weather ----------
  useEffect(() => {
    async function fetchWeatherData(latitude: number, longitude: number) {
      try {
        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code`
        );
        const data = await response.json();
        if (data && data.current) {
          const temp = Math.round(data.current.temperature_2m);
          const code = data.current.weather_code;
          let icon = '☀️';
          let description = 'Limpo';

          if (code === 0) {
            icon = '☀️';
            description = 'Limpo';
          } else if (code >= 1 && code <= 3) {
            icon = '🌤️';
            description = 'Nublado';
          } else if (code === 45 || code === 48) {
            icon = '🌫️';
            description = 'Nevoeiro';
          } else if (
            (code >= 51 && code <= 55) ||
            (code >= 61 && code <= 65) ||
            (code >= 80 && code <= 82)
          ) {
            icon = '🌧️';
            description = 'Chuva';
          } else if (code >= 71 && code <= 77) {
            icon = '🌨️';
            description = 'Neve';
          } else if (code >= 95) {
            icon = '⛈️';
            description = 'Tempestade';
          }
          setWeather({ temp, description, icon });
        }
      } catch (err) {
        console.error('Error getting open-meteo forecast:', err);
      }
    }

    const fetchWeather = async () => {
      const defaultLat = -10.9472;
      const defaultLon = -37.0731;
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const { latitude, longitude } = position.coords;
            await fetchWeatherData(latitude, longitude);
          },
          async () => {
            await fetchWeatherData(defaultLat, defaultLon);
          }
        );
      } else {
        await fetchWeatherData(defaultLat, defaultLon);
      }
    };
    fetchWeather();
    const interval = setInterval(fetchWeather, 900000); // every 15 min
    return () => clearInterval(interval);
  }, []);

  // ---------- WebSocket ----------
  const { isConnected } = useWebSocket((msg) => {
    if (
      ['ticket_called', 'display_update', 'ticket_started', 'ticket_finished', 'call:new', 'ticket_created', 'display_panels_updated'].includes(
        msg.type
      )
    ) {
      fetchState();
    }
  });

  // ---------- Initial fetch & polling fallback ----------
  async function fetchState() {
    try {
      const url = panelId
        ? `/api/display/${panelId}?t=${Date.now()}`
        : `/api/display?t=${Date.now()}`;
      const json = await apiClient<DisplayState>(url);
      setData(json);
      setLoading(false);
    } catch (err) {
      console.error('Display fetch error:', err);
    }
  }

  useEffect(() => {
    fetchState();
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000);
    const pollInterval = setInterval(fetchState, 10000);
    return () => {
      clearInterval(clockInterval);
      clearInterval(pollInterval);
    };
  }, [panelId]);

  // ---------- TTS ----------
  useEffect(() => {
    if (!data?.currentCall || !audioEnabled) return;
    const call = data.currentCall;
    const lastSpokenKey = `sga_last_spoken_${call.id}`;
    const lastSpokenTime = localStorage.getItem(lastSpokenKey);
    if (call.called_at !== lastSpokenTime) {
      speak(call);
      localStorage.setItem(lastSpokenKey, call.called_at || '');
      setSpokenId(call.id);
    }
  }, [data?.currentCall, audioEnabled]);

  function speak(ticket: any) {
    // 1️⃣ campainha
    try {
      const bell = new Audio('/ding.mp3');
      bell.volume = 1.0;
      bell.play().catch((e) => console.warn('Auto-play da campainha bloqueado:', e));
    } catch (err) {
      console.error('Erro ao instanciar campainha:', err);
    }
    // 2️⃣ voz
    if (!('speechSynthesis' in window)) {
      console.warn('Speech Synthesis não suportado neste navegador de TV.');
      return;
    }
    window.speechSynthesis.cancel();
    let text = `Senha ${ticket.ticket_number}.`;
    if (ticket.customer_name) {
      text += ` ${ticket.customer_name}.`;
    }
    text += ` Dirija-se ${ticket.room_type === 'guiche' ? 'ao' : 'à'} ${ticket.room_name || 'recepção'}.`;
    console.log('📢 Chamando voz:', text);
    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const brVoice = voices.find((v) => v.lang.includes('pt-BR')) || voices.find((v) => v.lang.includes('pt'));
        if (brVoice) utterance.voice = brVoice;
      }
      utterance.lang = 'pt-BR';
      utterance.rate = 0.85;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      window.speechSynthesis.speak(utterance);
    }, 1500);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="text-center animate-pulse">
          <Wifi className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-xl font-light">Conectando ao Display...</p>
        </div>
      </div>
    );
  }

  // ---------- Layout helpers ----------
  const current = data?.currentCall;
  const recent = data?.lastCalls || [];
  const next = data?.nextCalls || [];
  const media = data?.media;

  const formatTime = (iso?: string | null) => {
    if (!iso) return '--:--';
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  const displayHistory: (TicketType | null)[] = [...recent.slice(0, 4)];
  while (displayHistory.length < 4) displayHistory.push(null);

  return (
    <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-hidden select-none">
      {/* Background gradients */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
        <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
      </div>

      <div className="relative z-10 flex flex-col h-full p-4 gap-4">
        {/* Main grid: 2 cols (video | info) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] grid-rows-[auto_1fr_auto_auto] flex-1 gap-4 min-h-0 overflow-hidden">
          {/* Video column (rows 1‑2) */}
          <div className="col-span-1 lg:row-span-2 bg-black rounded-2xl overflow-hidden shadow-2xl relative border border-slate-200/50 h-full">
            {!media || !media.url ? (
              <div className="w-full h-full flex items-center justify-center bg-slate-100">
                <img src={data?.unitLogo || '/placeholder-logo.png'} className="w-1/4 aspect-square opacity-20 grayscale object-contain animate-pulse" alt="Logo" />
              </div>
            ) : (
              <div className="w-full h-full">
                {(media.url.includes('youtube.com') || media.url.includes('youtu.be')) ? (
                  <iframe
                    key="youtube-player"
                    className="w-full h-full rounded-2xl shadow-inner bg-black"
                    src={formatYoutubeUrl(media.url)}
                    title="Media Player"
                    frameBorder="0"
                    // CORREÇÃO: Removido sandbox restritivo e reforçado o allow
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    loading="eager" />
                ) : media.type === 'video' ? (
                  <video
                    key="local-video-player"
                    src={media.url}
                    className="w-full h-full object-cover"
                    autoPlay
                    loop
                    muted
                    playsInline
                  />
                ) : media.type === 'image' ? (
                  <div
                    key="local-image-player"
                    className="w-full h-full bg-cover bg-center"
                    style={{ backgroundImage: `url(${media.url})` }}
                  />
                ) : null}
              </div>
            )}
          </div>

          {/* Header column (row 1) */}
          <div className="col-span-1 h-full min-h-0">
            <div className="bg-white/70 backdrop-blur-md rounded-2xl p-2 px-4 border border-slate-200/50 shadow-sm flex items-center justify-between gap-4 h-full">

              {/* 1. Logo - Agora usa flex-1 para expandir */}
              <div className="flex-1 flex items-center justify-center bg-blue-50/60 border border-blue-200/40 px-4 py-2 rounded-xl shadow-[0_2px_10px_rgba(59,130,246,0.03)] h-full">
                {data?.unitLogo ? (
                  <img src={data.unitLogo} className="h-10 object-contain" alt="Logo" />
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="bg-blue-600 w-10 h-6 flex items-center justify-center rounded-lg shadow-sm">
                      <Users className="w-3.5 h-3.5 text-white" />
                    </div>
                    <span className="font-black text-xs text-blue-800 tracking-tight">SGA</span>
                  </div>
                )}
              </div>

              {/* 2. Weather - flex-1 e remoção de larguras fixas */}
              <div className="flex-1 flex items-center justify-center gap-3 bg-amber-50/60 border border-amber-200/40 px-4 py-1 rounded-xl shadow-[0_2px_10px_rgba(245,158,11,0.03)] h-full">
                <span className="text-2xl">{weather ? weather.icon : '🌤️'}</span>
                <div className="flex flex-col text-left">
                  <span className="text-base font-extrabold leading-none text-amber-800">
                    {weather ? `${weather.temp}°C` : '--°C'}
                  </span>
                  <span className="text-[10px] text-amber-600 font-bold mt-0.5 uppercase tracking-wider">
                    {weather ? weather.description : 'Carregando...'}
                  </span>
                </div>
              </div>

              {/* 3. Clock - flex-1 e largura mono expandida */}
              <div className="flex-1 flex items-center justify-center gap-3 bg-indigo-50/60 border border-indigo-200/40 px-4 py-1 rounded-xl shadow-[0_2px_10px_rgba(99,102,241,0.03)] h-full">
                <Clock className="w-5 h-5 text-indigo-500" />
                <span className="text-xl md:text-2xl font-bold font-mono tracking-[0.2em] text-indigo-800 leading-none">
                  {currentTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>

            </div>
          </div>

          {/* Current ticket column (row 2) */}
          <div className="col-span-1 h-full min-h-0">
            <div
              className={`bg-white rounded-2xl overflow-hidden shadow-lg border border-slate-200/60 relative flex flex-col justify-center h-full min-h-0 ${current && (currentTime.getTime() - new Date(current.called_at || new Date()).getTime()) / 1000 < 15
                ? 'animate-call'
                : ''
                }`}
            >
              {current ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 md:p-6 text-center animate-in zoom-in-95 duration-500">
                  <span className="text-xs md:text-sm font-black text-slate-400 uppercase tracking-[0.3em] mb-1.5 leading-none">
                    {(currentTime.getTime() - new Date(current.called_at || new Date()).getTime()) / 1000 < 15
                      ? <span className="text-blue-600 animate-pulse font-extrabold">Chamando Agora</span>
                      : 'Senha Atual'}
                  </span>
                  <span
                    className="font-black text-slate-800 leading-none tracking-tighter drop-shadow-sm mb-3"
                    style={{ color: current.color || '#1e293b', fontSize: 'var(--ticket-font-size)' }}
                  >
                    {current.ticket_number}
                  </span>
                  {current.customer_name && (
                    <div className="text-2xl md:text-4xl font-black text-slate-800 tracking-tight mb-3 uppercase truncate max-w-full px-4 bg-gradient-to-r from-blue-700 to-indigo-700 bg-clip-text text-transparent">
                      {current.customer_name}
                    </div>
                  )}
                  <div className="flex flex-wrap justify-center items-center gap-2 mb-3">
                    <span className="px-3.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs md:text-sm border border-blue-100 uppercase tracking-tight">
                      {current.service_name}
                    </span>
                    {current.is_priority === 1 && (
                      <span className="px-3.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-bold text-xs md:text-sm border border-amber-100 flex items-center gap-1.5 uppercase tracking-tight">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" /> Prioritário
                      </span>
                    )}
                  </div>
                  <h3 className="text-slate-400 text-xs md:text-sm font-black mb-0.5 uppercase tracking-widest opacity-60">Dirija-se para:</h3>
                  <div className="font-black text-slate-900 leading-none tracking-tighter" style={{ fontSize: 'var(--room-font-size)' }}>
                    {current.room_name || `Guichê ${current.room_id}`}
                  </div>
                </div>
              ) : (
                <div className="text-center text-slate-400 flex flex-col items-center justify-center h-full p-6">
                  <Users className="w-10 h-10 text-slate-300 mb-2 opacity-60 animate-pulse" />
                  <h2 className="text-lg md:text-xl font-black mb-1 uppercase tracking-tighter opacity-60 text-slate-400">Aguarde sua vez</h2>
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] opacity-40 text-slate-400">Sistema de Atendimento</p>
                </div>
              )}
            </div>
          </div>

          {/* Separator (full width) */}
          <div className="col-span-1 lg:col-span-2">
            <div className="bg-gradient-to-r from-sky-50 to-indigo-50 text-sky-850 py-1.5 px-6 rounded-xl flex items-center justify-between border border-sky-100 shadow-sm">
              <span className="text-xs md:text-sm font-extrabold uppercase tracking-[0.2em] text-sky-850">Senhas Chamadas</span>
              <span className="text-[9px] font-bold opacity-75 uppercase tracking-widest text-indigo-700">
                Painel Histórico {next.length > 0 && `(Fila: ${next.length})`}
              </span>
            </div>
          </div>

          {/* History (full width) */}
          <div className="col-span-1 lg:col-span-2">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 h-full min-h-[120px]">
              {displayHistory.map((ticket, index) => {
                if (!ticket) {
                  return (
                    <div key={`empty-${index}`} className="bg-slate-100/50 rounded-xl p-3 flex flex-col justify-center items-center border border-slate-200/30 opacity-40">
                      <span className="text-xl md:text-2xl font-bold text-slate-300 font-mono">----</span>
                      <span className="text-[10px] font-bold text-slate-300 uppercase mt-1">Vazio</span>
                    </div>
                  );
                }
                const isNewest = index === 0;
                return (
                  <div
                    key={ticket.id}
                    className={`rounded-xl p-3 flex flex-col justify-center items-center shadow-sm border transition-all duration-300 ${isNewest
                      ? 'bg-gradient-to-br from-blue-50/60 to-indigo-50/40 border-blue-300 shadow-[0_4px_15px_rgba(59,130,246,0.06)] ring-1 ring-blue-300/20'
                      : 'bg-white border-slate-200/60'
                      }`}
                    title={ticket.called_at ? `Chamada às ${formatTime(ticket.called_at)}` : undefined}
                  >
                    <span className="text-2xl md:text-3xl font-black tracking-tighter" style={{ color: ticket.color || '#2563eb' }}>{ticket.ticket_number}</span>
                    {ticket.customer_name && (
                      <span className="text-[10px] font-black text-slate-700 uppercase tracking-tight truncate max-w-full mt-0.5">{ticket.customer_name}</span>
                    )}
                    <span className="text-xs font-bold text-slate-500 uppercase mt-1 truncate max-w-full">{ticket.room_name || `Guichê ${ticket.room_id}`}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between text-[10px] text-slate-400 px-2 font-black uppercase tracking-widest h-4 shrink-0">
          <div className="flex items-center gap-4">
            <span>SGA - Gestão de Atendimento</span>
            <div
              className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 font-bold text-[8px] ${isConnected ? 'bg-emerald-500/10 text-emerald-600 border-emerald-200' : 'bg-red-500/10 text-red-600 border-red-200'
                }`}
            >
              <div className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-red-500'} animate-pulse`} />
              {isConnected ? 'ONLINE' : 'OFFLINE'}
            </div>
          </div>
          <div className="flex gap-4">
            <span>v2.0 &bull; 2026</span>
            <span>Exibição em Tempo Real</span>
          </div>
        </div>

        {/* Audio activation overlay */}
        {!audioEnabled && (
          <div className="fixed inset-0 bg-white/90 backdrop-blur-md z-[9999] flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-500">
            <div className="w-20 h-20 bg-blue-600 rounded-full flex items-center justify-center mb-6 animate-bounce">
              <Volume2 className="w-10 h-10 text-white" />
            </div>
            <h2 className="text-3xl font-black text-slate-800 mb-3">Áudio Desativado</h2>
            <p className="text-slate-600 text-lg mb-8 max-w-md">
              Devido às restrições do navegador, é necessário uma interação para ativar os anúncios de voz e áudio do sistema.
            </p>
            <button
              onClick={() => {
                setAudioEnabled(true);
                const utterance = new SpeechSynthesisUtterance('Sistema pronto');
                utterance.volume = 0;
                window.speechSynthesis.speak(utterance);
              }}
              className="px-10 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-xl font-bold rounded-2xl shadow-xl hover:scale-105 active:scale-95 transition-all"
            >
              ATIVAR ÁUDIO DO SISTEMA
            </button>
          </div>
        )}

        {/* Custom scrollbar & fluid typography */}
        <style
          dangerouslySetInnerHTML={{
            __html: `
          .custom-scrollbar::-webkit-scrollbar { width: 6px; }
          .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
          .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.05); border-radius: 10px; }
          :root {
            --ticket-font-size: clamp(3rem, 8vw, 6.5rem);
            --room-font-size: clamp(1.5rem, 4vw, 3rem);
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
