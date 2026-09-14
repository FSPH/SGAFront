import { useState, useEffect } from 'react';
import { useParams } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2, Ticket, Bell, Users } from 'lucide-react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useFetch } from '@/hooks/useFetch';

interface TicketData {
  id: number;
  ticketNumber: string;
  service_name: string;
  color: string;
  status: string;
  is_priority: number;
  priority_type?: string;
  createdAt: string;
  service_id: number;
  room_name?: string;
}

interface CalledTicket {
  ticket_number: string;
  room_name: string;
  color: string;
  prefix: string;
  called_at: string;
  service_id: number;
}

interface DisplayData {
  current: CalledTicket | null;
  recent: CalledTicket[];
  next: CalledTicket[];
  waiting_count: number;
}

export default function TicketView() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const [displayData, setDisplayData] = useState<DisplayData>({ current: null, recent: [], next: [], waiting_count: 0 });

  const { data: ticket, loading, refetch: refetchTicket } = useFetch<TicketData>(
    ticketId ? `/api/tickets/${ticketId}` : ''
  );

  const { data: rawDisplayData, refetch: refetchDisplay } = useFetch<any>('/api/display');

  // Efeito para vibrar o celular quando a senha for chamada
  useEffect(() => {
    if (ticket && ['called', 'in_service'].includes(ticket.status)) {
      if ('vibrate' in navigator && ticket.status === 'called') {
        navigator.vibrate([200, 100, 200, 100, 500]);
      }
    }
  }, [ticket]);

  // Efeito para processar e mapear os dados da fila de exibição
  useEffect(() => {
    if (!rawDisplayData) return;

    const rawCurrent = rawDisplayData.currentCall || rawDisplayData.current;
    const rawRecent = Array.isArray(rawDisplayData.lastCalls) ? rawDisplayData.lastCalls : (Array.isArray(rawDisplayData.recent) ? rawDisplayData.recent : []);
    const rawNext = Array.isArray(rawDisplayData.nextCalls) ? rawDisplayData.nextCalls : [];
    const countWaiting = Array.isArray(rawDisplayData.nextCalls) ? rawDisplayData.nextCalls.length : (typeof rawDisplayData.waiting_count === 'number' ? rawDisplayData.waiting_count : 0);

    const mapDisplayTicket = (t: any & { room?: { name?: string }; service?: { color?: string; prefix?: string } }) => ({
      ticket_number: (t.ticketNumber || t.ticket_number) as string,
      room_name: t.room?.name || (t.room_name as string) || (t.roomId ? `Guichê ${t.roomId}` : '---'),
      color: t.service?.color || (t.color as string) || '#6366f1',
      prefix: t.service?.prefix || (t.prefix as string) || ' ',
      called_at: t.calledAt || t.updatedAt || t.createdAt || t.called_at,
      service_id: t.serviceId || t.service_id,
      status: t.status
    });

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDisplayData({
      current: rawCurrent ? mapDisplayTicket(rawCurrent) : null,
      recent: rawRecent.map(mapDisplayTicket),
      next: rawNext.map(mapDisplayTicket),
      waiting_count: countWaiting
    });
  }, [rawDisplayData]);

  const { isConnected } = useWebSocket((message) => {
    if (['ticket_created', 'ticket_called', 'ticket_started', 'ticket_finished'].includes(message.type)) {
      refetchDisplay();
      refetchTicket();
    }
  });

  // Fallback de Polling: Se o WebSocket cair ou for bloqueado por proxies externos (ex: Cloudflare/Nginx),
  // fazemos verificações periódicas para garantir que a tela atualize.
  useEffect(() => {
    const pollInterval = setInterval(() => {
      refetchDisplay();
      refetchTicket();
    }, isConnected ? 40000 : 10000); // 10s se desconectado, 40s se conectado (como segurança)
    
    return () => clearInterval(pollInterval);
  }, [isConnected, refetchDisplay, refetchTicket]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-green-50 flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-green-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center">
            <p className="text-lg text-gray-600">Senha não encontrada</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const getStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
      waiting: 'Aguardando',
      called: 'Sendo Chamado',
      in_service: 'Em Atendimento',
      finished: 'Finalizado',
      absent: 'Ausente',
      paused: 'Pausado'
    };
    return statusMap[status] || status;
  };

  const getStatusColor = (status: string) => {
    const colorMap: Record<string, string> = {
      waiting: 'bg-amber-500',
      called: 'bg-green-600 animate-pulse',
      in_service: 'bg-blue-600',
      finished: 'bg-slate-500',
      absent: 'bg-red-500',
      paused: 'bg-gray-400'
    };
    return colorMap[status] || 'bg-gray-500';
  };

  const isMyTicketCalled = ['called', 'in_service'].includes(ticket.status);

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-emerald-50 p-3 sm:p-4 pb-16 sm:pb-20">
      <div className="max-w-md mx-auto space-y-4 sm:space-y-6">
        {/* Minha Senha */}
        <Card className={`border-2 shadow-2xl transition-all duration-500 overflow-hidden rounded-3xl ${isMyTicketCalled ? 'border-green-500 ring-4 ring-green-100' : 'border-white'}`}>
          <CardContent className="p-0">
            {/* Header da Senha */}
            <div className={`p-5 sm:p-8 text-center ${isMyTicketCalled ? 'bg-green-600 text-white' : 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white'}`}>
               <div className="flex justify-center mb-3 sm:mb-4">
                <div className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl flex items-center justify-center shadow-lg ${isMyTicketCalled ? 'bg-white/20' : 'bg-white/10 backdrop-blur-sm'}`}>
                  {isMyTicketCalled ? (
                    <Bell className="w-8 h-8 sm:w-10 sm:h-10 text-white animate-ring" />
                  ) : (
                    <Ticket className="w-8 h-8 sm:w-10 sm:h-10 text-white/90" />
                  )}
                </div>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black mb-1.5 sm:mb-2 tracking-tight">
                {ticket.status === 'called' ? 'VOCÊ ESTÁ SENDO CHAMADO!' : 
                 ticket.status === 'in_service' ? 'SEU ATENDIMENTO' : 'Sua Senha'}
              </h1>
              {ticket.status === 'called' && (
                 <p className="text-green-100 text-xs sm:text-sm font-medium animate-pulse">Dirija-se ao guichê imediatamente</p>
              )}
            </div>

            <div className="p-5 sm:p-8 space-y-4 sm:space-y-6">
              <div className="text-center">
                <div className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter text-slate-800 mb-2">
                  {ticket.ticketNumber}
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-black uppercase tracking-widest">
                  {ticket.service_name}
                </div>
              </div>

              {isMyTicketCalled && (
                <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 text-center border-2 border-dashed border-slate-200">
                  <p className="text-xs sm:text-sm font-black text-slate-400 uppercase tracking-widest mb-1.5 sm:mb-2">
                    Local de Atendimento:
                  </p>
                  <p className="text-3xl sm:text-4xl font-black text-indigo-600">
                    {ticket.room_name || 'Guichê'}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Estado</span>
                  <Badge className={`${getStatusColor(ticket.status)} shadow-sm border-0 font-black px-3 py-0.5 text-[10px]`}>
                    {getStatusText(ticket.status)}
                  </Badge>
                </div>

                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Emitida em</span>
                  <div className="flex flex-col">
                    <span className="text-xs font-black text-slate-700">
                      {new Date(ticket.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      {new Date(ticket.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>

                {ticket.is_priority === 1 && (
                  <div className="col-span-2 bg-amber-50 p-3 rounded-2xl border border-amber-100 flex items-center justify-center gap-3">
                     <div className="w-8 h-8 rounded-full bg-amber-200 flex items-center justify-center text-amber-700 font-black text-xs">P</div>
                     <span className="text-xs font-black text-amber-700 uppercase tracking-widest">Atendimento Prioritário</span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Mini Painel de Chamadas */}
        {/* Painel de Fila de Espera */}
        <Card className="border-2 shadow-xl ring-1 ring-slate-100 rounded-3xl overflow-hidden">
          <CardHeader className="pb-4 bg-slate-50/50 border-b border-slate-100">
            <CardTitle className="text-lg flex items-center gap-2 text-slate-800 font-black tracking-tight">
              <Users className="w-5 h-5 text-indigo-500" />
              Fila de Atendimento
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-5">
            {/* Chamada Atual */}
            {displayData.current && !isMyTicketCalled && (
              <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></div>
                    Sendo Atendido Agora
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-2xl font-black tracking-tighter" style={{ color: displayData.current.color }}>
                      {displayData.current.ticket_number}
                    </div>
                    <div className="text-xs font-bold text-slate-500">{displayData.current.room_name}</div>
                  </div>
                  <Badge className="shadow-sm border-0 font-black uppercase text-xs" style={{ backgroundColor: displayData.current.color }}>
                    {displayData.current.prefix}
                  </Badge>
                </div>
              </div>
            )}

            {/* Próximas Senhas (Fila ao vivo) */}
            {displayData.next && displayData.next.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Sua Posição Aproximada</p>
                  <div className="flex gap-1">
                     <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
                     <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
                     <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
                  </div>
                </div>
                
                <div className="flex gap-3 overflow-x-auto pt-4 pb-4 px-3 scrollbar-hide snap-x">
                  {displayData.next.slice(0, 4).map((call, index) => {
                    const isMyTicket = ticket && call.ticket_number === ticket.ticketNumber;
                    
                    return (
                      <div 
                        key={`next-${index}`} 
                        className={`flex-shrink-0 snap-center border-2 shadow-sm rounded-2xl px-5 py-3 flex items-center justify-center gap-3 min-w-[100px] relative transition-all duration-500
                          ${isMyTicket 
                            ? 'bg-gradient-to-br from-indigo-500 to-indigo-600 border-indigo-400 text-white scale-105 ring-2 ring-indigo-200 ring-offset-2 z-10' 
                            : 'bg-white border-slate-100 text-slate-700'}`}
                      >
                        {isMyTicket && (
                          <div className="absolute -top-2 -right-2 bg-green-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-md animate-bounce">
                            É VOCÊ
                          </div>
                        )}
                        <span className={`text-[11px] font-black uppercase ${isMyTicket ? 'text-indigo-200 opacity-90' : 'text-slate-600 opacity-40'}`}>
                          {call.prefix || 'S'}
                        </span>
                        <span className={`font-black text-lg tracking-tight ${isMyTicket ? 'text-white' : 'text-slate-700'}`}>
                          {call.ticket_number?.split('-').pop()}
                        </span>
                      </div>
                    );
                  })}
                  {displayData.waiting_count > 4 && (
                    <div className="flex-shrink-0 snap-center bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl px-5 py-3 flex flex-col items-center justify-center min-w-[100px]">
                      <span className="text-sm font-black text-slate-400">+{displayData.waiting_count - 4}</span>
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Pessoas</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Pessoas Aguardando (Contador Global) */}
            <div className="flex items-center justify-between bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-4 rounded-2xl border border-amber-100 shadow-inner">
              <span className="text-sm font-black text-amber-800 uppercase tracking-widest">Fila de Espera</span>
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-amber-600/80">Pessoas Aguardando</span>
                <Badge className="bg-amber-500 hover:bg-amber-600 text-white font-black px-4 py-1.5 rounded-xl text-base shadow-md">
                  {displayData.waiting_count}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Informações */}
        <div className="text-center py-6">
          <p className="text-sm tracking-tight text-slate-500 font-medium">
            Mantenha esta tela aberta para receber alertas vibratórios.
          </p>
        </div>
      </div>
    </div>
  );
}
