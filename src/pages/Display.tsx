import { useState, useEffect } from 'react';
import { useParams } from 'react-router';
import { Volume2, Wifi, Users, Clock } from 'lucide-react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { DisplayState, TicketType } from '@/shared/types';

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
    console.error("Erro ao formatar URL do YouTube:", e);
  }

  if (!videoId) return url;

  // Versão ultra-simplificada para evitar bloqueios de rede local
  // Parâmetros mínimos: autoplay, mute e modestbranding
  return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=1&modestbranding=1&rel=0&widget_referrer=${encodeURIComponent(window.location.host)}`;
};

export default function Display() {
  const { panelId } = useParams<{ panelId?: string }>();

  // State
  const [data, setData] = useState<DisplayState | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [audioEnabled, setAudioEnabled] = useState(false);

  // WebSocket
  const { isConnected } = useWebSocket((msg) => {
    // When a relevant event comes, we re-fetch the full state to be sure
    if (['ticket_called', 'display_update', 'ticket_started', 'ticket_finished', 'call:new', 'ticket_created', 'display_panels_updated'].includes(msg.type)) {
      fetchState();
    }
  });

  // Initial Fetch & Polling Fallback
  const fetchState = async () => {
    try {
      // Adicionamos um timestamp para evitar cache do navegador (Cache Busting)
      const url = panelId ? `/api/display/${panelId}?t=${Date.now()}` : `/api/display?t=${Date.now()}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Falha ao buscar dados');
      const json: DisplayState = await res.json();

      setData(json);
      setLoading(false);
    } catch (err) {
      console.error("Display fetch error:", err);
      // Don't clear data on error, just log/show toast
    }
  };

  useEffect(() => {
    fetchState();
    // Clock tick
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000);
    // Safety polling (every 10s) to reconcile state if WS misses something
    const pollInterval = setInterval(fetchState, 10000);

    return () => {
      clearInterval(clockInterval);
      clearInterval(pollInterval);
    };
  }, [panelId]);

  // TTS Logic - Updated to support re-calling the same ticket (Recall)
  useEffect(() => {
    if (!data?.currentCall || !audioEnabled) return;

    const call = data.currentCall;
    const lastSpokenKey = `sga_last_spoken_${call.id}`;
    const lastSpokenTime = localStorage.getItem(lastSpokenKey);

    // Check if this specific call instance (timestamp) was already spoken
    // We use the timestamp from the server (called_at) to distinguish recalls
    if (call.called_at !== lastSpokenTime) {
      speak(call);
      // Save the timestamp we just spoke for this ID
      localStorage.setItem(lastSpokenKey, call.called_at || '');
      // Also update the generic last spoken ID for other checks if needed
      setSpokenId(call.id);
    }
  }, [data?.currentCall, audioEnabled]);

  const speak = (ticket: any) => {
<<<<<<< HEAD
    // 1. Toca a campainha universal primeiro (HTML5 Audio clássico)
    // Esse formato é suportado por praticamente 100% das TVs
    try {
      const bell = new Audio('/ding.mp3');
      bell.volume = 1.0;
      bell.play().catch(e => console.warn("Auto-play da campainha bloqueado:", e));
    } catch (err) {
      console.error("Erro ao instanciar campainha:", err);
    }

    // 2. Tenta a voz (Texto para Fala) caso o navegador suporte
    if (!('speechSynthesis' in window)) {
      console.warn("Speech Synthesis não suportado neste navegador de TV.");
      return; // Se não suportar, a campainha já tocou, o que é suficiente para alertar.
=======
    // 1. Fallback: Tocar o som da campainha MP3
    const chime = new Audio('/chamada.mp3');
    chime.volume = 1.0;
    chime.play().catch(e => console.warn("Erro ao tocar mp3 de campainha:", e));

    if (!('speechSynthesis' in window)) {
      console.warn("Speech Synthesis não suportado neste navegador. Apenas a campainha tocará.");
      return;
>>>>>>> fe133ba (Feat: add audio chime functionality and improve session management for public routes)
    }

    // Cancelar falas anteriores para não encavalar
    window.speechSynthesis.cancel();

    const text = `Senha ${ticket.ticket_number}. Dirija-se ${ticket.room_type === 'guiche' ? 'ao' : 'à'} ${ticket.room_name || 'recepção'}.`;
    console.log("📢 Chamando voz:", text);

<<<<<<< HEAD
    // Disparar a voz com um pequeno delay para não atropelar a campainha
=======
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Tentar encontrar uma voz pt-BR de qualidade se disponível
    const voices = window.speechSynthesis.getVoices();
    const brVoice = voices.find(v => v.lang.includes('pt-BR')) || voices.find(v => v.lang.includes('pt'));
    
    if (brVoice) {
      utterance.voice = brVoice;
    }
    
    utterance.lang = 'pt-BR';
    utterance.rate = 0.85; // Levemente mais lento para clareza em ambientes amplos
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // 2. Disparar a voz do navegador (com pequeno delay para não atropelar a campainha mp3)
>>>>>>> fe133ba (Feat: add audio chime functionality and improve session management for public routes)
    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      
      // Tenta buscar as vozes. Se estiver vazio, não definimos nenhuma e deixamos
      // o Android usar a voz padrão do sistema dele.
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const brVoice = voices.find(v => v.lang.includes('pt-BR')) || voices.find(v => v.lang.includes('pt'));
        if (brVoice) {
          utterance.voice = brVoice;
        }
      }
      
      utterance.lang = 'pt-BR';
      utterance.rate = 0.85; // Levemente mais lento para clareza
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      window.speechSynthesis.speak(utterance);
<<<<<<< HEAD
    }, 1500); // 1.5s de delay para o "ding-dong" tocar primeiro
=======
    }, 1500); 
>>>>>>> fe133ba (Feat: add audio chime functionality and improve session management for public routes)
  };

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

  // --- Layout Components ---

  const current = data?.currentCall;
  const recent = data?.lastCalls || [];
  const next = data?.nextCalls || [];
  const media = data?.media;
  const currentRoomLabel = current ? (current.room_name || `Guichê ${current.room_id}`) : '';
  const currentRoomFontSize = currentRoomLabel.length > 24
    ? 'clamp(1.4rem, 3.2vw, 3.2rem)'
    : 'var(--room-font-size)';

  // Formatting helpers
  const formatTime = (iso?: string | null) => {
    if (!iso) return '--:--';
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="fixed inset-0 bg-[#1a1b26] text-white font-sans overflow-hidden select-none">

      {/* Background Gradients */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/20 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-purple-600/20 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 flex flex-col h-full p-4 gap-4">

        {/* Header - Mais compacto */}
        <header className="flex items-center justify-between bg-white/10 backdrop-blur-md rounded-2xl p-3 md:p-4 border border-white/10 shadow-xl shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 md:w-16 md:h-16 flex items-center justify-center overflow-hidden shrink-0">
              {data?.unitLogo ? (
                <img src={data.unitLogo} className="w-full h-full object-contain" alt="Logo" />
              ) : (
                <div className="bg-blue-600 w-full h-full flex items-center justify-center rounded-xl">
                  <Users className="w-6 h-6 md:w-8 md:h-8 text-white" />
                </div>
              )}
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-white uppercase leading-none mb-1">Painel de Atendimento</h1>
              <p className="text-blue-200 text-[10px] md:text-sm font-medium opacity-80 uppercase tracking-widest leading-none">Acompanhe as chamadas em tempo real</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="bg-black/20 px-3 py-1.5 md:px-4 md:py-2 rounded-xl border border-white/5 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-400" />
              <span className="text-xl md:text-2xl font-bold font-mono tracking-widest text-white">
                {currentTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <div className={`px-3 py-1.5 md:px-4 md:py-2 rounded-xl border border-white/5 flex items-center gap-2 font-black text-[9px] md:text-xs ${isConnected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
              <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-red-400'} animate-pulse`} />
              {isConnected ? 'ONLINE' : 'OFFLINE'}
            </div>
          </div>
        </header>

        {/* Main Content Grid - Reduzi gap p/ 3 */}
        <div className="display-grid grid grid-cols-1 md:grid-cols-12 gap-3 flex-1 min-h-0 overflow-hidden">

          {/* LEFT COLUMN: Current Call & Media */}
          <div className="left-panel col-span-1 md:col-span-8 flex flex-col gap-3 h-full">

            {/* 1. AGUARDANDO CHAMADA / CALLING (Top Section) */}
            <div className={`flex-[0.48] bg-white rounded-2xl overflow-hidden shadow-2xl relative flex flex-col ${
              current && (currentTime.getTime() - new Date(current.called_at || new Date()).getTime()) / 1000 < 15 ? 'animate-call' : ''
            }`}>
              <div className="bg-gradient-to-r from-slate-700 to-slate-800 p-2 px-4 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-white/50" />
                <h2 className="text-sm font-black text-white uppercase tracking-widest">Painel de Chamada</h2>
              </div>

              <div className="flex-1 flex items-center justify-center relative p-4 md:p-6 bg-white overflow-hidden">
                {current ? (
                  <div className="w-full h-full flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10 animate-in zoom-in-95 duration-500">
                    {/* Ticket Number */}
                    <div className="flex flex-col items-center justify-center border-b-2 md:border-b-0 md:border-r-2 border-slate-100 pb-4 md:pb-0 md:pr-10 w-full md:w-auto">
                      <span className="text-xs md:text-lg font-black text-slate-300 uppercase tracking-[0.3em] mb-2 text-center leading-none">
                        {(currentTime.getTime() - new Date(current.called_at || new Date()).getTime()) / 1000 < 15
                           ? <span className="text-blue-600 animate-pulse">Chamando Agora</span>
                           : "Senha Atual"}
                      </span>
                      <span 
                        className="font-black text-slate-800 leading-none tracking-tighter drop-shadow-sm" 
                        style={{ color: current.color || '#1e293b', fontSize: 'var(--ticket-font-size)' }}
                      >
                        {current.ticket_number}
                      </span>
                    </div>

                    {/* Location Info */}
                    <div className="flex flex-col items-center md:items-start justify-center w-full md:w-auto text-center md:text-left">
                      <div className="flex flex-wrap justify-center md:justify-start items-center gap-2 md:gap-3 mb-4">
                        <span className="px-5 py-2 rounded-xl bg-blue-100 text-blue-700 font-black text-lg md:text-xl border-2 border-blue-200 uppercase tracking-tight">
                          {current.service_name}
                        </span>
                        {current.is_priority === 1 && (
                          <span className="px-5 py-2 rounded-xl bg-amber-100 text-amber-700 font-black text-lg md:text-xl border-2 border-amber-200 flex items-center gap-2 uppercase tracking-tight">
                            <span className="w-3 h-3 rounded-full bg-amber-500 animate-ping" />
                            Prioritário
                          </span>
                        )}
                      </div>
                      <h3 className="text-slate-400 text-base md:text-2xl font-black mb-1 uppercase tracking-widest opacity-60">Dirija-se para:</h3>
                      <div
                        className="font-black text-slate-900 tracking-tighter leading-[0.9] max-w-full break-words whitespace-normal"
                        style={{ fontSize: currentRoomFontSize }}
                      >
                        {currentRoomLabel}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center text-slate-200">
                    <h2 className="text-2xl md:text-5xl font-black mb-3 uppercase tracking-tighter opacity-40">Aguarde sua vez</h2>
                    <p className="text-sm md:text-lg font-black uppercase tracking-[0.3em] opacity-30">Sistema de Atendimento</p>
                  </div>
                )}
              </div>
            </div>

            {/* 2. MEDIA / ENTERTAINMENT (Bottom Section) */}
            <div className="flex-[0.52] bg-black rounded-2xl overflow-hidden shadow-2xl relative border border-white/5">
              {!media || !media.url ? (
                <div className="w-full h-full flex items-center justify-center bg-[#1a1b26]">
                  <img 
                    src={data?.unitLogo || "/placeholder-logo.png"} 
                    className="w-1/4 aspect-square opacity-10 grayscale object-contain animate-pulse" 
                    alt="Logo" 
                  />
                </div>
              ) : (
                <div className="w-full h-full">
                  {media.url.includes('youtube.com') || media.url.includes('youtu.be') ? (
                    <iframe
                      key={media.url}
                      className="w-full h-full rounded-2xl shadow-inner bg-black"
                      src={formatYoutubeUrl(media.url)}
                      title="Media Player"
                      frameBorder="0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      sandbox="allow-forms allow-scripts allow-pointer-lock allow-same-origin allow-top-navigation allow-presentation"
                      loading="eager"
                    ></iframe>
                  ) : null}
                  {/* ... other media types ... */}
                  {media.type === 'video' && (
                    <video src={media.url} className="w-full h-full object-cover" autoPlay loop muted />
                  )}
                  {media.type === 'image' && (
                    <div className="w-full h-full bg-cover bg-center" style={{ backgroundImage: `url(${media.url})` }} />
                  )}
                </div>
              )}
            </div>

          </div>

          {/* RIGHT COLUMN: Lists & Priority Info */}
          <div className="right-panel col-span-1 md:col-span-4 flex flex-col gap-3 h-full">

            {/* 3. NEXT QUEUE */}
            <div className="bg-[#0ea5e9] rounded-2xl overflow-hidden shadow-xl flex flex-col flex-[0.6] min-h-0">
              <div className="p-3 md:p-4 bg-black/10 border-b border-white/10 uppercase">
                <h3 className="text-base md:text-lg font-black text-white leading-none tracking-tight">Próximas Senhas</h3>
              </div>
              <div className="flex-1 bg-white/95 p-2 overflow-y-auto custom-scrollbar flex flex-col gap-2">
                {next.slice(0, 6).map((ticket: TicketType, i: number) => (
                  <div key={ticket.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between shadow-sm">
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-blue-500 text-white font-black flex items-center justify-center text-sm shadow-sm">{i + 1}</span>
                      <span className="text-xl md:text-2xl font-black text-slate-800 tracking-tighter">{ticket.ticket_number}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 text-[9px] font-black uppercase block truncate max-w-[80px]">{ticket.service_name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. HISTORY */}
            <div className="bg-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col flex-[0.4] min-h-0 border border-white/5">
              <div className="p-3 md:p-4 border-b border-white/5 bg-black/20 uppercase">
                <h3 className="text-base md:text-lg font-black text-white leading-none tracking-tight">Últimas Chamadas</h3>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                {recent.map((ticket: TicketType) => (
                  <div key={ticket.id} className="flex items-center justify-between border-b border-white/5 pb-2 last:border-0 last:pb-0">
                    <div>
                      <div className="text-lg md:text-xl font-black text-white tracking-tighter leading-none mb-1">{ticket.ticket_number}</div>
                      <div className="text-[9px] text-slate-500 font-black uppercase truncate max-w-[100px]">{ticket.service_name}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-blue-400 text-base md:text-lg font-black tracking-tight leading-none mb-0.5">{ticket.room_name}</div>
                      <div className="text-[8px] text-slate-600 font-mono font-bold">{formatTime(ticket.called_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between text-[10px] text-slate-500 px-2 opacity-50 font-black uppercase tracking-widest h-4 shrink-0">
          <span>SGA - Gestão de Atendimento</span>
          <div className="flex gap-4">
             <span>v2.0 &bull; 2026</span>
             <span>Exibição em Tempo Real</span>
          </div>
        </div>

      </div>

      {/* Audio Activation Overlay */}
      {!audioEnabled && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-500">
          <div className="w-24 h-24 bg-blue-600 rounded-full flex items-center justify-center mb-6 animate-bounce">
            <Volume2 className="w-12 h-12 text-white" />
          </div>
          <h2 className="text-4xl font-black text-white mb-4">Áudio Desativado</h2>
          <p className="text-blue-100 text-xl mb-8 max-w-md">
            Devido às restrições do navegador, é necessário uma interação para ativar os anúncios de voz e áudio do sistema.
          </p>
          <button
            onClick={() => {
              setAudioEnabled(true);
              // Test speech and mp3 to "wake up" the engine and test volume
              const testChime = new Audio('/chamada.mp3');
              testChime.play().catch(() => {});
              
              if ('speechSynthesis' in window) {
                setTimeout(() => {
                  const utterance = new SpeechSynthesisUtterance("Sistema pronto");
                  utterance.volume = 0; // Silent test
                  window.speechSynthesis.speak(utterance);
                }, 1500);
              }
            }}
            className="px-12 py-5 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-2xl font-bold rounded-2xl shadow-2xl hover:scale-105 active:scale-95 transition-all"
          >
            ATIVAR ÁUDIO DO SISTEMA
          </button>
        </div>
      )}
      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
        
        /* Tipografia Fluida e Responsividade Avançada */
        :root {
          --ticket-font-size: clamp(4rem, 15vw, 12rem);
          --room-font-size: clamp(1.7rem, 4.6vw, 4.1rem);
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

        .animate-call {
          animation: call-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
        }

        @keyframes call-ping {
          0% { background-color: rgba(59, 130, 246, 0); }
          50% { background-color: rgba(59, 130, 246, 0.1); }
          100% { background-color: rgba(59, 130, 246, 0); }
        }
      `}} />
    </div>
  );
}
