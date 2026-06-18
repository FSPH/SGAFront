import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Ticket } from '@/services/adminService';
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
      <DialogContent className="sm:max-w-[650px] bg-white border-none shadow-2xl overflow-hidden p-0 rounded-3xl">
        <div className="bg-orange-50 p-8 border-b border-orange-100">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-orange-500 flex items-center justify-center shadow-lg shadow-orange-200">
              <ClipboardList className="w-9 h-9 text-white" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-black text-slate-800">Detalhes do Atendimento</DialogTitle>
              <DialogDescription className="text-slate-500 text-base font-semibold mt-1 flex items-center gap-2 flex-wrap">
                Senha: <span className="text-orange-600 font-extrabold text-lg">{ticket.ticket_number}</span>
                {ticket.status === 'unfit' && (
                  <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-800 text-[10px] font-black uppercase tracking-wider border border-orange-300">
                    ⚠ Paciente Inapto
                  </span>
                )}
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="p-8">
          <div className="grid grid-cols-1 md:grid-cols-[0.9fr_1.1fr] gap-8 mb-8">
            <div className="space-y-6">
              <DetailItem icon={<Building className="w-5 h-5" />} label="Unidade" value={ticket.unit_name || ''} />
              <DetailItem icon={<Server className="w-5 h-5" />} label="Serviço" value={ticket.service_name || ''} />
              <DetailItem icon={<MapPin className="w-5 h-5" />} label="Local / Sala" value={ticket.room_name || 'Aguradando Definição'} />
              <DetailItem 
                icon={<Zap className="w-5 h-5" />} 
                label="Tipo de Atendimento" 
                value={ticket.is_priority === 1 ? 'Prioritário' : 'Normal'} 
                valueClassName={ticket.is_priority === 1 ? 'text-amber-600' : 'text-slate-500'}
              />
            </div>

            <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 space-y-5">
              <div className="space-y-1 pb-2 border-b border-slate-200">
                <TimeRow label="Gerada em" value={formatDateTime(ticket.created_at)} />
                <TimeRow label="Chamada em" value={formatDateTime(ticket.called_at || undefined)} />
                <TimeRow label="Iniciada em" value={formatDateTime(ticket.started_at || undefined)} />
                <TimeRow label="Finalizada em" value={formatDateTime(ticket.finished_at || undefined)} />
              </div>
              
              <div className="flex justify-between items-center text-[13px]">
                <span className="font-bold text-slate-500 flex items-center gap-2">
                  <Timer className="w-4 h-4 text-blue-500" /> Espera total:
                </span>
                <span className="font-black text-blue-600">{calculateDuration(ticket.created_at, ticket.started_at || undefined)}</span>
              </div>
              <div className="flex justify-between items-center text-[13px]">
                <span className="font-bold text-slate-500 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-orange-500" /> Em atendimento:
                </span>
                <span className="font-black text-orange-600">{calculateDuration(ticket.started_at || undefined, ticket.finished_at || undefined)}</span>
              </div>
            </div>
          </div>

          {ticket.notes && (
            <div className="bg-amber-50/50 p-6 rounded-3xl border-2 border-dashed border-amber-200 mb-8">
              <div className="flex items-center gap-2 mb-3 text-amber-800 font-bold text-sm uppercase tracking-widest">
                <MessageSquare className="w-5 h-5" /> Notas do Atendimento
              </div>
              <p className="text-slate-700 text-sm whitespace-pre-wrap leading-relaxed font-medium">
                {ticket.notes}
              </p>
            </div>
          )}

          <div className="h-px bg-slate-100 w-full mb-8" />

          <DialogFooter className="sm:justify-end pb-8">
            <Button 
              onClick={onClose} 
              className="px-12 h-14 bg-orange-600 hover:bg-orange-700 text-white font-bold text-lg rounded-2xl shadow-xl shadow-orange-100 transition-all active:scale-95 duration-200"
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
