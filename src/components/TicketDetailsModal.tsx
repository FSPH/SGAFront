import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Ticket } from '@/services/adminService';
import { TicketTimelinePanel } from '@/components/admin/TicketTimelinePanel';
import { 
  ClipboardList, MapPin, Building, Server, Zap, Timer, MessageSquare 
} from 'lucide-react';

interface TicketDetailsModalProps {
  ticket: Ticket | null;
  isOpen: boolean;
  onClose: () => void;
}

export const TicketDetailsModal: React.FC<TicketDetailsModalProps> = ({ ticket, isOpen, onClose }) => {
  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const calculateDuration = (start?: string, end?: string) => {
    if (!start || !end) return '-';
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    const diff = Math.floor((e - s) / 1000);
    const mins = Math.floor(diff / 60);
    const secs = diff % 60;
    return `${mins}m ${secs}s`;
  };

  if (!ticket) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-[650px] max-h-[90vh] overflow-y-auto bg-white border-none shadow-2xl p-0 rounded-3xl custom-scrollbar">
        <div className="bg-orange-50 p-5 sm:p-8 border-b border-orange-100">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-orange-500 flex items-center justify-center shadow-lg shadow-orange-200 shrink-0">
              <ClipboardList className="w-6 h-6 sm:w-9 sm:h-9 text-white" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-xl sm:text-2xl font-black text-slate-800 truncate">Detalhes do Atendimento</DialogTitle>
              <DialogDescription className="text-slate-500 text-sm sm:text-base font-semibold mt-1 flex items-center gap-2 flex-wrap">
                Senha: <span className="text-orange-600 font-extrabold text-base sm:text-lg">{ticket.ticket_number}</span>
                {ticket.status === 'unfit' && (
                  <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-800 text-[10px] font-black uppercase tracking-wider border border-orange-300">
                    ⚠ Paciente Inapto
                  </span>
                )}
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-8">
          <div className="grid grid-cols-1 md:grid-cols-[0.9fr_1.1fr] gap-6 sm:gap-8 mb-6 sm:mb-8">
            <div className="space-y-4 sm:space-y-6">
              <DetailItem icon={<Building className="w-4 h-4 sm:w-5 sm:h-5" />} label="Unidade" value={ticket.unit_name || ''} />
              <DetailItem icon={<Server className="w-4 h-4 sm:w-5 sm:h-5" />} label="Serviço" value={ticket.service_name || ''} />
              <DetailItem icon={<MapPin className="w-4 h-4 sm:w-5 sm:h-5" />} label="Local / Sala" value={ticket.room_name || 'Aguardando Definição'} />
              <DetailItem 
                icon={<Zap className="w-4 h-4 sm:w-5 sm:h-5" />} 
                label="Tipo de Atendimento" 
                value={ticket.is_priority === 1 ? 'Prioritário' : 'Normal'} 
                valueClassName={ticket.is_priority === 1 ? 'text-amber-600' : 'text-slate-500'}
              />
            </div>

            <div className="bg-slate-50 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-100 space-y-4 sm:space-y-5">
              <div className="space-y-1 pb-2 border-b border-slate-200">
                <TimeRow label="Gerada em" value={formatDateTime(ticket.created_at)} />
                <TimeRow label="Chamada em" value={formatDateTime(ticket.called_at || undefined)} />
                <TimeRow label="Iniciada em" value={formatDateTime(ticket.started_at || undefined)} />
                <TimeRow label="Finalizada em" value={formatDateTime(ticket.finished_at || undefined)} />
              </div>
              
              <div className="flex justify-between items-center text-xs sm:text-[13px] gap-2">
                <span className="font-bold text-slate-500 flex items-center gap-1.5 sm:gap-2">
                  <Timer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-500" /> Espera total:
                </span>
                <span className="font-black text-blue-600 font-mono">{calculateDuration(ticket.created_at, ticket.started_at || undefined)}</span>
              </div>
              <div className="flex justify-between items-center text-xs sm:text-[13px] gap-2">
                <span className="font-bold text-slate-500 flex items-center gap-1.5 sm:gap-2">
                  <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-500" /> Em atendimento:
                </span>
                <span className="font-black text-orange-600 font-mono">{calculateDuration(ticket.started_at || undefined, ticket.finished_at || undefined)}</span>
              </div>
            </div>
          </div>

          {ticket.notes && (
            <div className="bg-amber-50/50 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-2 border-dashed border-amber-200 mb-6 sm:mb-8">
              <div className="flex items-center gap-2 mb-2 sm:mb-3 text-amber-800 font-bold text-xs sm:text-sm uppercase tracking-widest">
                <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" /> Notas do Atendimento
              </div>
              <p className="text-slate-700 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed font-medium">
                {ticket.notes}
              </p>
            </div>
          )}

          <TicketTimelinePanel key={ticket.id} ticket={ticket} />

          <div className="h-px bg-slate-100 w-full mb-6 sm:mb-8" />

          <DialogFooter className="sm:justify-end pb-2 sm:pb-4">
            <Button 
              onClick={onClose} 
              className="w-full sm:w-auto px-8 sm:px-12 h-12 sm:h-14 bg-orange-600 hover:bg-orange-700 text-white font-bold text-base sm:text-lg rounded-2xl shadow-xl shadow-orange-100 transition-all active:scale-95 duration-200"
            >
              Fechar Detalhes
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const DetailItem = ({ icon, label, value, valueClassName = '' }: { icon: React.ReactNode, label: string, value: string, valueClassName?: string }) => (
  <div className="flex items-start gap-4">
    <div className="p-3 bg-slate-100 rounded-2xl text-slate-500 shadow-sm">{icon}</div>
    <div className="pt-0.5">
      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1.5">{label}</p>
      <p className={`text-base font-bold text-slate-700 leading-tight ${valueClassName}`}>{value}</p>
    </div>
  </div>
);

const TimeRow = ({ label, value }: { label: string, value: string }) => (
  <div className="flex justify-between items-center py-1 gap-2 border-b border-slate-100 last:border-0">
    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tight whitespace-nowrap">{label}:</span>
    <span className="text-[11px] font-bold text-slate-700 font-mono tracking-tighter text-right">{value}</span>
  </div>
);
