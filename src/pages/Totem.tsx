import { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Ticket, Users, DollarSign, Headphones, ShoppingBag, Check, Loader2, Printer, QrCode, X, Settings, LogOut } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { createPortal } from 'react-dom';
import type { Service, CreateTicketRequest } from '@/shared/types';
import { apiClient } from '@/lib/apiClient';
import { useAlert } from '@/hooks/useAlert';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useTVNavigation } from '@/hooks/useTVNavigation';
import { readKey } from '@/utils/storage';

const iconMap: Record<string, React.ElementType> = {
  'Financeiro': DollarSign,
  'Suporte': Headphones,
  'Comercial': ShoppingBag,
};

type OutputMode = 'modal' | 'print' | 'qrcode' | null;

interface PriorityType {
  id: number;
  name: string;
  description: string;
  emoji: string;
  code: string;
  is_active: number;
  display_order: number;
  priority_level: number;
}

interface Unit {
  id: number;
  name: string;
  logo_url: string | null;
  description: string | null;
}

interface Totem {
  id: number;
  name: string;
  unit_id: number;
  services?: number[];
}

declare global {
  interface Window {
    electronAPI?: {
      printTicket: (html: string) => Promise<{ success: boolean; error?: string }>;
    };
  }
}

// ─────────────────────────────────────────────────────────────────
//  Helper: monta o HTML completo da bobina para o Electron imprimir
// ─────────────────────────────────────────────────────────────────
function buildThermalHTML(params: {
  ticketNumber: string;
  serviceName: string;
  isPriority: boolean;
  priorityName?: string;
  ticketUrl: string;
  qrSvgHTML: string;
  customerName?: string;
}): string {
  const { ticketNumber, serviceName, isPriority, priorityName, qrSvgHTML, customerName } = params;
  const now = new Date();
  const date = now.toLocaleDateString('pt-BR');
  const time = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: 70mm auto; margin: 0; }
    *, *::before, *::after {
      box-sizing: border-box; margin: 0; padding: 0;
      color: #000 !important; background: transparent !important;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    html, body { width: 70mm; background: #fff !important; font-family: Arial, Helvetica, sans-serif; }
    .box {
      width: 66mm; margin: 0 auto; padding: 5mm 0 6mm;
      display: flex; flex-direction: column; align-items: center; text-align: center;
    }
    .service { font-size: 13pt; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 2mm; }
    .priority-badge {
      display: inline-block; border: 1.5pt solid #000; border-radius: 2mm;
      padding: 0.5mm 2mm; font-size: 7pt; font-weight: bold;
      text-transform: uppercase; margin-bottom: 2mm;
    }
    .number { font-size: 42pt; font-weight: 900; line-height: 1; margin-bottom: 3mm; }
    .customer-name { font-size: 11pt; font-weight: bold; text-transform: uppercase; margin-bottom: 3mm; word-break: break-word; max-width: 100%; }
    .qr-container { margin-bottom: 2mm; }
    .qr-container svg { width: 35mm !important; height: 35mm !important; }
    .track-text { font-size: 9pt; font-weight: 900; text-transform: uppercase; margin-bottom: 4mm; }
    .divider { width: 100%; border-top: 1.5pt dashed #000; margin-bottom: 3mm; }
    .footer-msg { font-size: 10pt; font-weight: bold; margin-bottom: 2mm; }
    .footer-date { font-size: 8pt; }
  </style>
</head>
<body>
  <div class="box">
    <div class="service">${serviceName}</div>
    ${isPriority ? `<div class="priority-badge">${priorityName ?? 'Prioritário'}</div>` : ''}
    <div class="number">${ticketNumber}</div>
    ${customerName ? `<div class="customer-name">${customerName}</div>` : ''}
    
    <div class="qr-container">${qrSvgHTML}</div>
    <div class="track-text">ACOMPANHE PELO CELULAR</div>
    
    <div class="divider"></div>
    
    <div class="footer-msg">Aguarde a sua chamada no painel!</div>
    <div class="footer-date">${date} - ${time}</div>
  </div>
</body>
</html>`;
}

export default function Totem() {
  const { unitId } = useParams<{ unitId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const urlTotemId = searchParams.get('totemId');
  const totemId = urlTotemId || localStorage.getItem('sga_totem_id');

  const [unit, setUnit] = useState<Unit | null>(null);
  const [totem, setTotem] = useState<Totem | null>(null);

  // Persistir unitId e totemId no localStorage se disponíveis na URL
  useEffect(() => {
    if (urlTotemId) {
      localStorage.setItem('sga_totem_id', urlTotemId);
    }
    if (unitId) {
      localStorage.setItem('sga_totem_unit_id', unitId);
    }
  }, [unitId, urlTotemId]);
  const [services, setServices] = useState<Service[]>([]);
  const [priorityTypes, setPriorityTypes] = useState<PriorityType[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [selectedPriority, setSelectedPriority] = useState<string | null>(null);
  const firstServiceRef = useRef<HTMLButtonElement>(null);
  const generateBtnRef = useRef<HTMLButtonElement>(null);

  // Habilita navegação por controle remoto (teclas de seta)
  useTVNavigation();

  const selectedService = services.find(s => s.id === selectedServiceId);
  const [showPriorityModal, setShowPriorityModal] = useState(false);

  // Opção A: Se o totem tem serviços específicos vinculados, exibe só eles. Se não, exibe todos da unidade.
  const displayServices = services.filter(service => {
    if (totem?.services && totem.services.length > 0) {
      return service.id !== undefined && totem.services.includes(service.id);
    }
    return true;
  });
  const [ticketNumber, setTicketNumber] = useState<string | null>(null);
  // Verifica se o usuário tem a role SGA_TOTM ou SGA_ADMIN
  const upf = readKey<any>('_upf');
  const userGroups = upf?.groups || upf?.user?.groups || [];
  const userRoles = upf?.roles || upf?.user?.roles || [];
  const strUpf = JSON.stringify(upf || {});
  const canSeeLogout = 
    userGroups.some((g: any) => g?.name === 'SGA_TOTM' || g?.name === 'SGA_ADMIN') ||
    userRoles.includes('SGA_TOTM') || userRoles.includes('SGA_ADMIN') ||
    strUpf.includes('SGA_TOTM') || strUpf.includes('SGA_ADMIN');
  const [ticketId, setTicketId] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [outputMode, setOutputMode] = useState<OutputMode>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [showNameModal, setShowNameModal] = useState(false);
  const { showAlert, alertModal } = useAlert();
  const { isConnected: isWSConnected, send: sendWS } = useWebSocket();
  // Aponta o QR Code diretamente para o domínio público acessível externamente
  const ticketUrl = ticketId ? `https://sga.fsph.se.gov.br/#/ticket/${ticketId}` : '';

  useEffect(() => {
    if (isWSConnected && totemId) {
      const sendHeartbeat = () => {
        sendWS({
          type: 'totem_heartbeat',
          totem_id: parseInt(totemId),
          timestamp: Date.now()
        });
      };

      sendHeartbeat();
      const interval = setInterval(sendHeartbeat, 8000);
      return () => clearInterval(interval);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWSConnected, totemId]);

  useEffect(() => {
    if (unitId) fetchUnit(parseInt(unitId));
    if (totemId) fetchTotem(parseInt(totemId));
    fetchServices();
    fetchPriorityTypes();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, totemId]);

  async function fetchTotem(id: number) {
    try {
      const data = await apiClient<Totem>(`/api/admin/totems/${id}`, { skipAuthRedirect: true });
      setTotem(data);
    } catch (error) {
      console.error('Error fetching totem:', error);
    }
  }

  const fetchPriorityTypes = async () => {
    try {
      const data = await apiClient<PriorityType[]>('/api/admin/priority-types', { skipAuthRedirect: true });
      setPriorityTypes(data);
    } catch (error) {
      console.error('Error fetching priority types:', error);
    }
  };

  // ── Dispara a impressão assim que o portal de impressão for montado ──
  useEffect(() => {
    if (outputMode !== 'print' || !ticketNumber || isPrinting) return;

    const timer = setTimeout(async () => {
      setIsPrinting(true);

      if (window.electronAPI) {
        // ── Modo Electron: impressão silenciosa ──────────────────────
        await new Promise(r => requestAnimationFrame(r));

        const isPriority = selectedPriority !== 'normal';
        const priorityName = isPriority
          ? priorityTypes.find(p => p.code === selectedPriority)?.name
          : undefined;

        const qrSvg = document.querySelector('#hidden-qr-print svg');
        const qrSvgHTML = qrSvg ? qrSvg.outerHTML : '';

        const html = buildThermalHTML({
          ticketNumber,
          serviceName: selectedService?.name ?? 'ATENDIMENTO',
          isPriority,
          priorityName,
          ticketUrl,
          qrSvgHTML,
          customerName: customerName.trim() || undefined,
        });

        const result = await window.electronAPI.printTicket(html);
        if (!result.success) {
          showAlert({
            title: 'Erro na Impressão',
            description: result.error ?? 'Não foi possível imprimir o ticket.',
            type: 'error',
          });
        }
      } else {
        // ── Fallback: impressão pelo navegador ───────────────────────
        window.print();
      }

      setTimeout(() => {
        setIsPrinting(false);
        resetTotem();
      }, 600);
    }, 400);

    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outputMode, ticketNumber]);

  async function fetchUnit(id: number) {
    try {
      const data = await apiClient<Unit[]>(`/api/admin/units`);
      const foundUnit = data.find((u: Unit) => u.id === id);
      setUnit(foundUnit || null);
    } catch (error) {
      console.error('Error fetching unit:', error);
    }
  }

  async function fetchServices() {
    try {
      const data = await apiClient<Service[]>('/api/services');
      const filteredServices = unitId
        ? data.filter((s: Service) => s.unit_id === parseInt(unitId))
        : data;
      setServices(filteredServices);
    } catch (error) {
      console.error('Error fetching services:', error);
    } finally {
      setLoading(false);
    }
  }


  const handleGenerateTicket = async (nameOverride?: string) => {
    if (!selectedService || selectedService.id === undefined || selectedPriority === null) return;
    setGenerating(true);
    setShowNameModal(false);
    try {
      const isPriority = selectedPriority !== 'normal';
      // Resolve unit_id: URL param > totem.unit_id > service.unit_id (never fallback to a hardcoded value)
      const resolvedUnitId = unitId
        ? parseInt(unitId)
        : totem?.unit_id ?? selectedService.unit_id;

      if (!resolvedUnitId) {
        showAlert({ title: 'Erro ao Gerar Senha', description: 'Unidade não identificada. Por favor, recarregue o totem.', type: 'error' });
        setGenerating(false);
        return;
      }

      const requestData: CreateTicketRequest = {
        service_id: selectedService.id,
        unit_id: resolvedUnitId,
        is_priority: isPriority,
        priority_type: isPriority ? selectedPriority : undefined,
        totem_id: totemId ? parseInt(totemId) : undefined,
        customer_name: nameOverride?.trim() || undefined,
      };

      const data = await apiClient<{ ticket: { id: number; ticket_number: string } }>('/api/tickets', {
        method: 'POST',
        body: JSON.stringify(requestData),
      });
      setTicketNumber(data.ticket.ticket_number);
      setTicketId(data.ticket.id);
      setOutputMode('modal');
    } catch (error: unknown) {
      console.error('Erro ao gerar ticket:', error);
      const errorMessage = error instanceof Error ? error.message : 'Não foi possível gerar a senha. Tente novamente.';
      showAlert({ title: 'Erro ao Gerar Senha', description: errorMessage, type: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handlePrint = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    setOutputMode('print');
  };

  const handleQRCode = () => setOutputMode('qrcode');

  function resetTotem() {
    setSelectedServiceId(null);
    setSelectedPriority(null);
    setShowPriorityModal(false);
    setTicketNumber('');
    setTicketId(null);
    setOutputMode(null);
    setCustomerName('');
  }

  const handlePrioritySelect = (code: string) => {
    setSelectedPriority(prev => (prev === code ? null : code));
    setShowPriorityModal(false);
  };

  const getSelectedPriorityType = () => {
    if (!selectedPriority || selectedPriority === 'normal') return null;
    return priorityTypes.find(p => p.code === selectedPriority);
  };

  const getAvailablePriorities = () => {
    if (!selectedService?.priority_criteria) return priorityTypes;
    const criteriaArray = selectedService.priority_criteria.split(',').map((c: string) => c.trim());
    return priorityTypes.filter(p => criteriaArray.includes(p.code));
  };

  useEffect(() => {
    if (!loading && displayServices.length > 0) {
      setTimeout(() => firstServiceRef.current?.focus(), 150);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Ao abrir o modal de prioridades, foca no primeiro botão
  useEffect(() => {
    if (showPriorityModal) {
      setTimeout(() => {
        const first = document.querySelector<HTMLElement>('.focusable-priority');
        first?.focus();
      }, 150);
    }
  }, [showPriorityModal]);

  // Ao abrir o modal de nome, foca no input de texto para o teclado físico
  useEffect(() => {
    if (showNameModal) {
      setTimeout(() => {
        const input = document.getElementById('customerNameInput');
        input?.focus();
      }, 200);
    }
  }, [showNameModal]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center">
        {/* Background gradients */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
          <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
          <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
        </div>
        <div className="relative z-10 text-center animate-pulse">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
          <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Carregando Totem...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-hidden select-none flex items-center justify-center p-2 sm:p-4 md:p-6">
      {/* Background gradients */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
        <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
      </div>

      <Card className="relative z-10 w-full max-w-5xl h-full border border-slate-200/50 shadow-2xl flex flex-col overflow-hidden bg-white/70 backdrop-blur-md rounded-2xl sm:rounded-3xl">
        <CardHeader className="text-center bg-white/50 border-b border-slate-200/50 pb-3 sm:pb-4 pt-4 sm:pt-5 shrink-0 relative flex flex-col items-center">
          <div className="flex flex-col items-center">
            <div className="flex items-center justify-center bg-blue-50/60 border border-blue-200/40 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl shadow-[0_2px_10px_rgba(59,130,246,0.03)] mb-1.5 sm:mb-2">
              {unit?.logo_url ? (
                <img src={unit.logo_url} alt={unit.name} className="h-8 sm:h-10 w-auto object-contain" />
              ) : (
                <div className="flex items-center gap-2">
                  <div className="bg-blue-600 w-6 h-6 flex items-center justify-center rounded-lg shadow-sm">
                    <Users className="w-3.5 h-3.5 text-white" />
                  </div>
                  <span className="font-black text-xs text-blue-800 tracking-tight">SGA</span>
                </div>
              )}
            </div>
            <CardTitle className="text-xl sm:text-2xl font-black tracking-tight text-slate-800 px-4">
              {unit ? unit.name : 'Bem-vindo!'}
            </CardTitle>
            {totem && (
              <Badge className="mt-1.5 bg-indigo-50 border border-indigo-200/40 text-indigo-700 font-bold text-[9px] uppercase tracking-widest px-2.5 py-0.5">
                {totem.name}
              </Badge>
            )}
            {/* Logout Button (Visível apenas para SGA_TOTM / SGA_ADMIN) */}
            {canSeeLogout && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  sessionStorage.clear();
                  window.location.href = '/#/login';
                }}
                className="absolute top-3 left-3 sm:top-4 sm:left-4 text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors font-bold text-xs"
                title="Sair do Totem"
              >
                <LogOut className="w-4 h-4 mr-1.5" /> Sair
              </Button>
            )}
          </div>
          <CardDescription className="text-slate-450 text-[11px] sm:text-xs font-bold uppercase tracking-wider mt-1">
            Selecione o serviço abaixo para gerar sua senha
          </CardDescription>
          <Button
            variant="ghost"
            size="sm"
            tabIndex={0}
            onClick={() => {
              localStorage.removeItem('sga_totem_unit_id');
              localStorage.removeItem('sga_totem_id');
              navigate('/totem-selection');
            }}
            className="focusable-totem absolute top-3 sm:top-4 right-3 sm:right-4 text-slate-400 hover:text-blue-600 hover:bg-slate-100/50 transition-all rounded-full p-2 h-auto"
            title="Voltar para Seleção"
          >
            <Settings className="w-4 h-4" />
          </Button>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 custom-scrollbar">
          <div className="space-y-6 sm:space-y-8">
            {/* STEP 1 – Serviço */}
            <div>
              <h3 className="text-lg sm:text-xl font-black text-slate-800 mb-4 sm:mb-5 flex items-center gap-3 sm:gap-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-100 shrink-0">
                  <span className="text-base sm:text-lg font-black">1</span>
                </div>
                Escolha o Serviço
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {displayServices.map((service, idx) => {
                  const Icon = iconMap[service.name] || Headphones;
                  const isSelected = selectedService?.id === service.id;
                  return (
                    <button
                      key={service.id}
                      ref={idx === 0 ? firstServiceRef : undefined}
                      type="button"
                      tabIndex={0}
                      onClick={() =>
                        setSelectedServiceId(prev => {
                          if (prev === service.id) { setSelectedPriority(null); return null; }
                          return service.id ?? null;
                        })
                      }
                      className={`focusable-totem relative p-4 sm:p-5 rounded-2xl border transition-all duration-300 transform active:scale-95 flex flex-col items-center group ${isSelected
                        ? 'border-blue-500 bg-blue-50/40 shadow-md ring-1 ring-blue-500/20'
                        : 'border-slate-200 bg-white/30 hover:bg-white/80 hover:border-blue-300 hover:shadow-sm'
                        }`}
                    >
                      <div
                        className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center mb-3 sm:mb-4 transition-all duration-300 shrink-0 ${isSelected ? 'bg-blue-600 shadow-md shadow-blue-100' : 'bg-slate-100/80'
                          }`}
                        style={{ backgroundColor: isSelected ? undefined : `${service.color}15` }}
                      >
                        <Icon
                          className={`w-6 h-6 sm:w-8 sm:h-8 transition-colors ${isSelected ? 'text-white' : ''}`}
                          style={{ color: isSelected ? undefined : (service.color || '#666') }}
                        />
                      </div>
                      <span className={`text-xs sm:text-sm md:text-base font-black text-center leading-tight ${isSelected ? 'text-blue-900' : 'text-slate-655'}`}>
                        {service.name}
                      </span>
                      {isSelected && (
                        <div className="absolute -top-2 -right-2">
                          <div className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center shadow-md animate-in zoom-in-50 duration-300 ring-2 ring-white">
                            <Check className="w-3.5 h-3.5 text-white" />
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2 – Tipo de atendimento */}
            <div className={!selectedServiceId ? 'opacity-30 grayscale pointer-events-none transition-all duration-500' : 'transition-all duration-500'}>
              <h3 className="text-lg sm:text-xl font-black text-slate-800 mb-4 sm:mb-5 flex items-center gap-3 sm:gap-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 shrink-0">
                  <span className="text-base sm:text-lg font-black">2</span>
                </div>
                Tipo de Atendimento
              </h3>
              <div className={`grid gap-3 sm:gap-5 ${selectedService?.allow_normal !== false ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
                {selectedService?.allow_normal !== false && (
                  <button
                    onClick={() => setSelectedPriority(prev => (prev === 'normal' ? null : 'normal'))}
                    disabled={!selectedServiceId}
                    tabIndex={0}
                    className={`focusable-totem p-4 sm:p-6 rounded-2xl border transition-all duration-300 transform active:scale-95 ${selectedPriority === 'normal'
                      ? 'border-emerald-500 bg-emerald-50/40 shadow-md ring-1 ring-emerald-500/20'
                      : 'border-slate-200 bg-white/30 hover:bg-white/80 hover:border-emerald-300 hover:shadow-sm'
                      }`}
                  >
                    <div className="flex items-center gap-4 sm:gap-6">
                      <div className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center shrink-0 transition-all ${selectedPriority === 'normal' ? 'bg-emerald-500 shadow-md shadow-emerald-100' : 'bg-slate-100/85'}`}>
                        <Users className={`w-6 h-6 sm:w-8 sm:h-8 ${selectedPriority === 'normal' ? 'text-white' : 'text-slate-450'}`} />
                      </div>
                      <div className="text-left flex-1 min-w-0">
                        <p className={`text-base sm:text-lg font-black leading-tight truncate ${selectedPriority === 'normal' ? 'text-emerald-900' : 'text-slate-700'}`}>Atendimento Normal</p>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-0.5">Sem prioridade legal</p>
                      </div>
                      {selectedPriority === 'normal' && (
                        <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center shadow-sm animate-in slide-in-from-right-4 duration-300 shrink-0">
                          <Check className="w-4 h-4 text-white" />
                        </div>
                      )}
                    </div>
                  </button>
                )}

                <button
                  onClick={() => setShowPriorityModal(true)}
                  disabled={!selectedServiceId}
                  tabIndex={0}
                  className={`focusable-totem p-4 sm:p-6 rounded-2xl border transition-all duration-300 transform active:scale-95 ${selectedPriority && selectedPriority !== 'normal'
                    ? 'border-amber-500 bg-amber-50/40 shadow-md ring-1 ring-amber-500/20'
                    : 'border-slate-200 bg-white/30 hover:bg-white/80 hover:border-amber-300 hover:shadow-sm'
                    }`}
                >
                  <div className="flex items-center gap-4 sm:gap-6">
                    <div className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center shrink-0 transition-all ${selectedPriority && selectedPriority !== 'normal' ? 'bg-amber-500 shadow-md shadow-amber-100' : 'bg-slate-100/85'}`}>
                      <span className="text-2xl sm:text-3xl">⭐</span>
                    </div>
                    <div className="text-left flex-1 min-w-0">
                      <p className={`text-base sm:text-lg font-black leading-tight truncate ${selectedPriority && selectedPriority !== 'normal' ? 'text-amber-900' : 'text-slate-700'}`}>
                        {selectedPriority && selectedPriority !== 'normal' ? getSelectedPriorityType()?.name : 'Atendimento Prioritário'}
                      </p>
                      <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-0.5">Idosos, gestantes e especiais</p>
                    </div>
                    {selectedPriority && selectedPriority !== 'normal' && (
                      <div className="w-6 h-6 rounded-full bg-amber-500 flex items-center justify-center shadow-sm animate-in slide-in-from-right-4 duration-300 shrink-0">
                        <Check className="w-4 h-4 text-white" />
                      </div>
                    )}
                  </div>
                </button>
              </div>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col p-3 sm:p-4 md:p-6 bg-white/50 border-t border-slate-200/50 shrink-0">
          <button
            ref={generateBtnRef}
            type="button"
            tabIndex={0}
            onClick={() => {
              setCustomerName('');
              setShowNameModal(true);
            }}
            disabled={generating || !selectedService || !selectedPriority}
            className={`focusable-totem w-full h-14 sm:h-16 rounded-2xl text-base sm:text-xl font-black transition-all duration-300 flex items-center justify-center gap-3 shadow-xl ${!selectedService || !selectedPriority
              ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
              : 'bg-gradient-to-r from-blue-600 to-green-600 text-white hover:scale-[1.01] active:scale-95 shadow-blue-200'
              }`}
          >
            {generating ? (
              <><Loader2 className="w-5 h-5 sm:w-6 sm:h-6 animate-spin" /> PROCESSANDO...</>
            ) : !selectedService ? (
              'ESCOLHA O SERVIÇO'
            ) : !selectedPriority ? (
              'ESCOLHA O ATENDIMENTO'
            ) : (
              <><Ticket className="w-5 h-5 sm:w-6 sm:h-6" /> GERAR MINHA SENHA</>
            )}
          </button>
          <div className="w-full mt-3 sm:mt-4 text-[9px] sm:text-[10px] text-slate-400 font-bold uppercase tracking-widest text-center">
            &copy; 2026 Alltech Sistemas. Todos os direitos reservados.
          </div>
        </CardFooter>
      </Card>

      {/* ── Modal: escolha de saída ───────────────────────────────── */}
      <Dialog open={outputMode === 'modal'} onOpenChange={(open) => !open && resetTotem()}>
        <DialogContent className="w-[94vw] sm:w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <DialogHeader className="space-y-3 pb-3 sm:pb-4">
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6 sm:w-8 sm:h-8 text-green-600" />
            </div>
            <DialogTitle className="text-2xl sm:text-3xl text-center font-black">Senha Gerada!</DialogTitle>
            <DialogDescription className="text-center">
              <div className="bg-gradient-to-r from-blue-600 to-green-600 text-white rounded-xl py-4 sm:py-6 px-6 sm:px-8 my-3 sm:my-4">
                <div className="text-4xl sm:text-5xl font-black tracking-wider">{ticketNumber}</div>
              </div>
              Como você deseja receber sua senha?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="grid grid-cols-2 gap-3 sm:gap-4 py-2 sm:py-4 sm:flex-none">
            <Button onClick={handlePrint} variant="outline" className="h-28 sm:h-32 flex flex-col gap-2 sm:gap-3 border-2 hover:border-blue-600 hover:bg-blue-50 rounded-2xl">
              <Printer className="w-8 h-8 sm:w-12 sm:h-12 text-blue-600" />
              <span className="text-base sm:text-lg font-semibold">Imprimir</span>
            </Button>
            <Button onClick={handleQRCode} variant="outline" className="h-28 sm:h-32 flex flex-col gap-2 sm:gap-3 border-2 hover:border-green-600 hover:bg-green-50 rounded-2xl">
              <QrCode className="w-8 h-8 sm:w-12 sm:h-12 text-green-600" />
              <span className="text-base sm:text-lg font-semibold">QR Code</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: QR Code ───────────────────────────────────────── */}
      <Dialog open={outputMode === 'qrcode'} onOpenChange={(open) => !open && resetTotem()}>
        <DialogContent className="w-[94vw] sm:w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <DialogHeader className="space-y-2 sm:space-y-3 pb-3">
            <DialogTitle className="text-xl sm:text-2xl text-center font-black">Escaneie o QR Code</DialogTitle>
            <DialogDescription className="text-center text-xs sm:text-sm">
              Use seu celular para escanear o código e acompanhar sua posição na fila
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 sm:gap-6 py-3 sm:py-6">
            <div className="bg-gradient-to-r from-blue-600 to-green-600 text-white rounded-xl py-3 sm:py-4 px-6 sm:px-8">
              <div className="text-3xl sm:text-4xl font-black tracking-wider">{ticketNumber}</div>
            </div>
            <div className="bg-white p-4 sm:p-6 rounded-2xl border-2 border-gray-200 shadow-sm max-w-[260px] w-full flex items-center justify-center">
              <QRCodeSVG value={ticketUrl} size={180} level="H" includeMargin className="w-full h-auto max-w-[200px]" />
            </div>
            {selectedPriority && selectedPriority !== 'normal' && (
              <Badge className="px-3 sm:px-4 py-1.5 sm:py-2 text-sm sm:text-base bg-yellow-500">
                {priorityTypes.find(p => p.code === selectedPriority)?.name || 'Atendimento Prioritário'}
              </Badge>
            )}
            <p className="text-center text-gray-600 text-xs sm:text-sm">A senha ficará disponível no seu celular</p>
            <Button onClick={resetTotem} className="w-full h-12 bg-blue-600 hover:bg-blue-700 font-bold rounded-xl">Concluir</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Portal de impressão (bobina térmica 70mm) ─────────────────── */}
      {outputMode === 'print' && createPortal(
        <>
          <style dangerouslySetInnerHTML={{
            __html: `
            @page { size: 70mm auto; margin: 0; }
            @media print {
              html, body {
                margin: 0 !important; padding: 0 !important;
                background: #fff !important; width: 70mm !important;
              }
              #root { display: none !important; }
              #thermal-print-root {
                display: block !important;
                width: 70mm !important;
                background: #fff !important;
              }
              #thermal-print-root * { visibility: visible !important; }
            }
            @media screen { #thermal-print-root { display: none !important; } }
          ` }} />

          <div id="thermal-print-root">
            <div style={{
              width: '66mm',
              margin: '0 auto',
              padding: '5mm 0 6mm',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              fontFamily: 'Arial, Helvetica, sans-serif',
              color: '#000',
              background: '#fff',
            }}>
              {/* Nome do serviço */}
              <div style={{
                fontSize: '13pt',
                fontWeight: 900,
                textTransform: 'uppercase',
                letterSpacing: '1px',
                marginBottom: '2mm',
              }}>
                {selectedService?.name ?? 'ATENDIMENTO'}
              </div>

              {/* Badge de prioridade */}
              {selectedPriority && selectedPriority !== 'normal' && (
                <div style={{
                  display: 'inline-block',
                  border: '1.5pt solid #000',
                  borderRadius: '2mm',
                  padding: '0.5mm 2mm',
                  fontSize: '7pt',
                  fontWeight: 'bold',
                  textTransform: 'uppercase',
                  marginBottom: '2mm',
                }}>
                  {getSelectedPriorityType()?.name ?? 'Prioritário'}
                </div>
              )}

              {/* Número grande */}
              <div style={{
                fontSize: '42pt',
                fontWeight: 900,
                lineHeight: 1,
                marginBottom: '3mm',
                letterSpacing: '2px',
              }}>
                {ticketNumber}
              </div>

              {/* Nome do cliente (se preenchido) */}
              {customerName && (
                <div style={{
                  fontSize: '11pt',
                  fontWeight: 900,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '3mm',
                }}>
                  {customerName}
                </div>
              )}

              {/* QR Code impresso no cupom */}
              <div
                dangerouslySetInnerHTML={{
                  __html: (document.querySelector('#hidden-qr-print svg') as SVGElement | null)?.outerHTML ?? ''
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  marginBottom: '2mm',
                }}
              />

              <div style={{
                fontSize: '9pt',
                fontWeight: 900,
                textTransform: 'uppercase',
                marginBottom: '4mm',
              }}>
                ACOMPANHE PELO CELULAR
              </div>

              {/* Linha pontilhada */}
              <div style={{
                width: '100%',
                borderTop: '1.5pt dashed #000',
                marginBottom: '3mm',
              }} />

              <div style={{ fontSize: '10pt', fontWeight: 'bold', marginBottom: '2mm' }}>
                Aguarde a sua chamada no painel!
              </div>

              <div style={{ fontSize: '8pt' }}>
                {new Date().toLocaleDateString('pt-BR')} - {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
        </>,
        document.body
      )}

      {/* ── Modal de seleção de prioridade ───────────────────────── */}
      {showPriorityModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-3 sm:p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="p-5 sm:p-8">
              <div className="flex items-center justify-between mb-4 sm:mb-6">
                <h2 className="text-xl sm:text-3xl font-black text-gray-800">Selecione sua Prioridade</h2>
                <button onClick={() => setShowPriorityModal(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X className="w-5 h-5 sm:w-6 sm:h-6 text-gray-600" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {getAvailablePriorities().map((priority) => (
                  <button
                    key={priority.id}
                    tabIndex={0}
                    onClick={() => handlePrioritySelect(priority.code)}
                    className="focusable-totem focusable-priority p-4 sm:p-6 rounded-2xl border-2 border-gray-200 hover:border-yellow-500 hover:bg-yellow-50 transition-all transform hover:scale-[1.02] active:scale-95 bg-white"
                  >
                    <div className="flex flex-col items-center gap-2 sm:gap-3">
                      <div className="text-3xl sm:text-5xl">{priority.emoji}</div>
                      <span className="text-base sm:text-xl font-bold text-gray-800">{priority.name}</span>
                      <span className="text-xs sm:text-sm text-gray-600 text-center">{priority.description}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Elemento oculto para gerar o SVG do QR Code para impressão */}
      <div id="hidden-qr-print" style={{ position: 'fixed', left: '-9999px', top: '-9999px', opacity: 0, pointerEvents: 'none' }}>
        <QRCodeSVG value={ticketUrl} size={150} level="M" />
      </div>

      {/* ── Modal: Identificação (Nome + Teclado Virtual Fluido) ─────────────────── */}
      <Dialog open={showNameModal} onOpenChange={(open) => !open && setShowNameModal(false)}>
        <DialogContent className="w-[96vw] sm:w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl p-4 sm:p-6 rounded-3xl flex flex-col gap-4 sm:gap-6 custom-scrollbar">
          <DialogHeader className="space-y-1.5 text-center pb-2 border-b border-slate-100">
            <DialogTitle className="text-xl sm:text-3xl font-black bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              Como podemos te chamar?
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm font-medium text-slate-500">
              Digite seu nome abaixo para ser anunciado no painel de chamada.
            </DialogDescription>
          </DialogHeader>

          {/* Input Display Area */}
          <div className="flex flex-col gap-2">
            <div className="relative flex items-center justify-center">
              <input
                id="customerNameInput"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value.toUpperCase())}
                placeholder="DIGITE SEU NOME"
                className="w-full h-12 sm:h-16 px-4 sm:px-6 text-base sm:text-2xl font-black text-center uppercase tracking-wide rounded-2xl border-2 border-slate-200 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 transition-all outline-none bg-white shadow-inner placeholder:text-slate-300 text-slate-700"
                autoComplete="off"
              />
              {customerName && (
                <button
                  onClick={() => setCustomerName('')}
                  className="absolute right-3 sm:right-4 p-1.5 sm:p-2 bg-slate-250 hover:bg-slate-300 rounded-full transition-all text-slate-650 active:scale-95"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Virtual Keyboard Grid — Fluido para qualquer largura */}
          <div className="flex flex-col gap-1.5 sm:gap-2 bg-slate-50 p-2 sm:p-4 rounded-2xl border border-slate-100 select-none">
            {/* Row 1 */}
            <div className="flex justify-center gap-1 sm:gap-1.5 w-full">
              {['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'].map((char) => (
                <button
                  key={char}
                  type="button"
                  tabIndex={0}
                  onClick={() => setCustomerName(prev => (prev + char).slice(0, 30))}
                  className="focusable-totem focusable-key flex-1 min-w-[26px] max-w-[54px] h-10 sm:h-13 md:h-16 bg-white hover:bg-slate-100 border border-slate-200 active:bg-indigo-600 active:text-white rounded-xl text-xs sm:text-base md:text-lg font-black text-slate-750 transition-all shadow-sm active:scale-90 flex items-center justify-center cursor-pointer"
                >
                  {char}
                </button>
              ))}
            </div>

            {/* Row 2 */}
            <div className="flex justify-center gap-1 sm:gap-1.5 w-full">
              {['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ç'].map((char) => (
                <button
                  key={char}
                  type="button"
                  tabIndex={0}
                  onClick={() => setCustomerName(prev => (prev + char).slice(0, 30))}
                  className="focusable-totem focusable-key flex-1 min-w-[26px] max-w-[54px] h-10 sm:h-13 md:h-16 bg-white hover:bg-slate-100 border border-slate-200 active:bg-indigo-600 active:text-white rounded-xl text-xs sm:text-base md:text-lg font-black text-slate-750 transition-all shadow-sm active:scale-90 flex items-center justify-center cursor-pointer"
                >
                  {char}
                </button>
              ))}
            </div>

            {/* Row 3 */}
            <div className="flex justify-center gap-1 sm:gap-1.5 w-full">
              {['Z', 'X', 'C', 'V', 'B', 'N', 'M'].map((char) => (
                <button
                  key={char}
                  type="button"
                  tabIndex={0}
                  onClick={() => setCustomerName(prev => (prev + char).slice(0, 30))}
                  className="focusable-totem focusable-key flex-1 min-w-[26px] max-w-[54px] h-10 sm:h-13 md:h-16 bg-white hover:bg-slate-100 border border-slate-200 active:bg-indigo-600 active:text-white rounded-xl text-xs sm:text-base md:text-lg font-black text-slate-750 transition-all shadow-sm active:scale-90 flex items-center justify-center cursor-pointer"
                >
                  {char}
                </button>
              ))}
            </div>

            {/* Row 4: Special Functions */}
            <div className="flex justify-center gap-1 sm:gap-1.5 w-full">
              <button
                type="button"
                tabIndex={0}
                onClick={() => setCustomerName('')}
                className="focusable-totem focusable-key px-2.5 sm:px-4 h-10 sm:h-13 md:h-16 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 active:bg-red-600 active:text-white rounded-xl text-[10px] sm:text-xs font-black uppercase transition-all shadow-sm active:scale-90 flex items-center justify-center cursor-pointer shrink-0"
              >
                Limpar
              </button>
              <button
                type="button"
                tabIndex={0}
                onClick={() => setCustomerName(prev => (prev + ' ').slice(0, 30))}
                className="focusable-totem focusable-key flex-1 h-10 sm:h-13 md:h-16 bg-white hover:bg-slate-100 border border-slate-200 active:bg-indigo-600 active:text-white rounded-xl text-xs sm:text-sm font-black uppercase transition-all shadow-sm active:scale-90 flex items-center justify-center cursor-pointer"
              >
                Espaço
              </button>
              <button
                type="button"
                tabIndex={0}
                onClick={() => setCustomerName(prev => prev.slice(0, -1))}
                className="focusable-totem focusable-key px-2.5 sm:px-4 h-10 sm:h-13 md:h-16 bg-slate-100 hover:bg-slate-200 border border-slate-350 text-slate-600 active:bg-slate-600 active:text-white rounded-xl text-[10px] sm:text-xs font-black uppercase transition-all shadow-sm active:scale-90 flex items-center justify-center cursor-pointer gap-1 shrink-0"
              >
                Apagar
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 sm:gap-4 pt-2 border-t border-slate-100">
            <button
              type="button"
              tabIndex={0}
              onClick={() => handleGenerateTicket(customerName)}
              disabled={customerName.trim().length < 3}
              className={`focusable-totem flex-1 h-12 sm:h-14 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider transition-all duration-300 flex items-center justify-center shadow-lg cursor-pointer ${customerName.trim().length < 3
                ? 'bg-slate-100 border-2 border-slate-200 text-slate-300 cursor-not-allowed shadow-none'
                : 'bg-gradient-to-r from-emerald-600 to-green-600 text-white hover:scale-[1.01] active:scale-95 shadow-emerald-100'
                }`}
            >
              Confirmar e Gerar
            </button>
          </div>
        </DialogContent>
      </Dialog>


      {alertModal}
    </div>
  );
}