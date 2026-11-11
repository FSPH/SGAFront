import React, { useState, useEffect, useCallback } from 'react';
import { adminService, Ticket } from '@/services/adminService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TicketDetailsModal } from '@/components/TicketDetailsModal';
import { SummaryBadges } from './TicketHistoryBadges';
import { formatMinutes, formatOperator } from './ticketHistoryLogic';
import {
  Search, ChevronLeft, ChevronRight, Clock, ClipboardList
} from 'lucide-react';

interface AdminTicketsProps {
  unitId?: number;
  fromDate?: string;
  toDate?: string;
}

export const AdminTickets: React.FC<AdminTicketsProps> = ({ unitId, fromDate, toDate }) => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  const fetchTickets = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await adminService.getTickets({
        page,
        limit: 10,
        search,
        unitId,
        from: fromDate ? new Date(fromDate + 'T00:00:00').toISOString() : undefined,
        to: toDate ? new Date(toDate + 'T23:59:59').toISOString() : undefined,
      });
      setTickets(data.tickets);
      setTotalPages(data.pages);
      setTotalItems(data.total);
    } catch (error) {
      console.error('Error fetching tickets:', error);
    } finally {
      setIsLoading(false);
    }
  }, [page, search, unitId, fromDate, toDate]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1);
  }, [search, unitId, fromDate, toDate]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchTickets();
  }, [fetchTickets]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'waiting': return 'bg-blue-100 text-blue-700';
      case 'called': return 'bg-orange-100 text-orange-700';
      case 'in_service': return 'bg-green-100 text-green-700';
      case 'finished': return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
      case 'absent': return 'bg-amber-100 text-amber-700 border border-amber-200';
      case 'unfit': return 'bg-orange-100 text-orange-800 border border-orange-300';
      case 'perdido':
      case 'perdida': return 'bg-red-600 text-white shadow-lg font-bold';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'waiting': return 'Aguardando';
      case 'called': return 'Chamado';
      case 'in_service': return 'Em Atendimento';
      case 'finished': return 'Finalizado';
      case 'absent': return 'Ausente';
      case 'unfit': return 'Inapto';
      case 'paused': return 'Pausado';
      case 'perdido':
      case 'perdida': return 'Perdida';
      default: return status;
    }
  };

  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleShowDetails = (ticket: Ticket) => {
    setSelectedTicket(ticket);
    setIsDetailsOpen(true);
  };

  return (
    <div className="space-y-6">
      <Card className="border-none shadow-sm overflow-hidden bg-white/50 backdrop-blur-sm">
        {/* ... (Header and Table Content remains the same, just calling handleShowDetails) */}
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-orange-500" />
              Histórico de Atendimentos
              <span className="ml-2 text-sm font-normal text-slate-500">
                ({totalItems} registros)
              </span>
            </CardTitle>
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Buscar por senha ou serviço..."
                className="pl-10 bg-white border-slate-200 focus:ring-orange-500"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto" role="region" aria-label="Tabela de histórico de atendimentos" tabIndex={0}>
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left py-4 px-4 font-semibold text-slate-600 text-sm">Senha</th>
                  <th className="text-left py-4 px-4 font-semibold text-slate-600 text-sm">Serviço</th>
                  <th className="text-left py-4 px-4 font-semibold text-slate-600 text-sm">Unidade</th>
                  <th className="text-left py-4 px-4 font-semibold text-slate-600 text-sm">Horário</th>
                  <th className="text-left py-4 px-4 font-semibold text-slate-600 text-sm">Status</th>
                  <th scope="col" className="hidden xl:table-cell text-left py-4 px-4 font-semibold text-slate-600 text-sm whitespace-nowrap">Iniciou por</th>
                  <th scope="col" className="hidden xl:table-cell text-left py-4 px-4 font-semibold text-slate-600 text-sm whitespace-nowrap">Finalizou por</th>
                  <th scope="col" className="hidden md:table-cell text-left py-4 px-4 font-semibold text-slate-600 text-sm">Espera</th>
                  <th scope="col" className="hidden md:table-cell text-left py-4 px-4 font-semibold text-slate-600 text-sm">Atendimento</th>
                  <th className="text-left py-4 px-4 font-semibold text-slate-600 text-sm text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td colSpan={10} className="py-4 px-4"><div className="h-4 bg-slate-100 rounded w-full"></div></td>
                    </tr>
                  ))
                ) : tickets.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">Nenhum ticket encontrado.</td>
                  </tr>
                ) : (
                  tickets.map((ticket) => (
                    <tr key={ticket.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="py-5 px-4">
                        <div className="flex items-center gap-3">
                          <span className="font-extrabold text-slate-800 text-xl tracking-tight">{ticket.ticket_number}</span>
                          {ticket.is_priority === 1 && (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-black rounded-md uppercase tracking-wider border border-amber-200">
                              Prioritário
                            </span>
                          )}
                        </div>
                        {ticket.summary && (
                          <div className="mt-1"><SummaryBadges summary={ticket.summary} /></div>
                        )}
                      </td>
                      <td className="py-5 px-4 text-sm font-semibold text-slate-600">{ticket.service_name}</td>
                      <td className="py-5 px-4 text-sm text-slate-500 font-medium">{ticket.unit_name}</td>
                      <td className="py-5 px-4">
                        <div className="flex items-center gap-2 text-slate-500">
                          <Clock className="w-4 h-4 text-slate-300" />
                          <span className="text-[13px] font-medium">{formatDateTime(ticket.created_at)}</span>
                        </div>
                      </td>
                      <td className="py-5 px-4">
                        <span className={`px-4 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider shadow-sm ${getStatusColor(ticket.status)}`}>
                          {getStatusLabel(ticket.status)}
                        </span>
                      </td>
                      <td className="hidden xl:table-cell py-5 px-4 text-sm text-slate-600 font-medium whitespace-nowrap">{formatOperator(ticket.summary?.started_by)}</td>
                      <td className="hidden xl:table-cell py-5 px-4 text-sm text-slate-600 font-medium whitespace-nowrap">{formatOperator(ticket.summary?.finished_by)}</td>
                      <td className="hidden md:table-cell py-5 px-4 text-sm text-slate-600 font-medium whitespace-nowrap">{formatMinutes(ticket.summary?.total_wait_min)}</td>
                      <td className="hidden md:table-cell py-5 px-4 text-sm text-slate-600 font-medium whitespace-nowrap">{formatMinutes(ticket.summary?.total_service_min)}</td>
                      <td className="py-5 px-4 text-center">
                        <button
                          onClick={() => handleShowDetails(ticket)}
                          className="px-4 py-2 bg-white hover:bg-orange-600 text-orange-600 hover:text-white rounded-xl text-xs font-black transition-all border border-orange-200 hover:border-orange-600 shadow-sm hover:shadow-orange-200 active:scale-95"
                        >
                          Detalhes
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row justify-between items-center bg-slate-50/80 p-3 sm:p-4 rounded-2xl gap-3 border border-slate-100">
            <span className="text-xs sm:text-sm text-slate-500 font-medium text-center sm:text-left">
              Mostrando {tickets.length} de {totalItems} registros
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 border border-slate-200 rounded-xl hover:bg-white disabled:opacity-40 disabled:hover:bg-transparent transition-all bg-white shadow-sm"
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600" />
              </button>
              <div className="flex items-center px-3 sm:px-4 py-1.5 font-bold text-xs sm:text-sm text-slate-700 bg-white border border-slate-200 rounded-xl shadow-sm">
                {page} / {totalPages}
              </div>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-2 border border-slate-200 rounded-xl hover:bg-white disabled:opacity-40 disabled:hover:bg-transparent transition-all bg-white shadow-sm"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600" />
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      <TicketDetailsModal
        ticket={selectedTicket}
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
      />
    </div>
  );
};
