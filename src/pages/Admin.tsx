import { useState, useEffect, useRef } from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { useWebSocket } from '@/hooks/useWebSocket';
import { adminService, Unit, Service, Room, Stats, PriorityType, Workflow, SystemSettings } from '@/services/adminService';
import { applyRoomEvent, isRoomOccupancyEvent, mergeFetchedRooms, parseEventTs, type RoomEvent, type RoomWithTs } from '@/hooks/roomEvents';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Building2, Package, DoorOpen, BarChart3, Star, Monitor, GitBranch, Clock, MonitorSmartphone, Settings, LineChart, ListOrdered } from 'lucide-react';
import { AnalyticsPanel } from '@/components/analytics/AnalyticsPanel';

import { AdminStats } from '@/components/admin/AdminStats';
import { AdminUnits } from '@/components/admin/AdminUnits';
import { AdminServices } from '@/components/admin/AdminServices';
import { AdminRooms } from '@/components/admin/AdminRooms';
import { AdminSettings } from '@/components/admin/AdminSettings';
import { AdminPriorities } from '@/components/admin/AdminPriorities';
import AdminDisplayPanels from '@/components/admin/AdminDisplayPanels';
import AdminWorkflows from '@/components/admin/AdminWorkflows';
import { AdminTickets } from '@/components/admin/AdminTickets';
import { AdminTicketFlow } from '@/components/admin/AdminTicketFlow';
import AdminTotems from '@/pages/AdminTotems'

const ADMIN_TABS = ['stats', 'analytics', 'history', 'ticket-flow', 'units', 'services', 'workflows', 'rooms', 'priorities', 'display', 'totem', 'settings'];

/** Aba pedida na URL (HashRouter: "#/admin?tab=settings"), ex.: atalhos do wizard da Captação para o consentimento global. */
function tabFromHash(): string {
  const tab = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab');
  return tab && ADMIN_TABS.includes(tab) ? tab : 'stats';
}

export default function Admin() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [rooms, setRooms] = useState<(Room & RoomWithTs)[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  // Offset relógio local - relógio do servidor (ms), estimado pelo ts dos eventos de WebSocket
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const roomsRef = useRef<(Room & RoomWithTs)[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [priorities, setPriorities] = useState<PriorityType[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [activeTab, setActiveTab] = useState(tabFromHash);

  // Filter states
  const [selectedUnit, setSelectedUnit] = useState<number | undefined>();
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const { isConnected } = useWebSocket((message) => {
    if (isRoomOccupancyEvent(message.type)) {
      // Ocupação em tempo real: aplica o evento direto na lista, sem refetch.
      const event = message as RoomEvent;
      const ts = parseEventTs(event.ts);
      if (ts !== null) setServerOffsetMs(Date.now() - ts);
      if (roomsRef.current.some((r) => r.id === Number(event.room_id))) {
        setRooms((prev) => applyRoomEvent(prev, event));
      } else {
        fetchBaseData();
      }
      return;
    }
    if (message.type === 'settings_updated' && message.settings) {
      setSettings(message.settings as SystemSettings);
      return;
    }
    if (['units_updated', 'services_updated', 'rooms_updated', 'priorities_updated', 'workflows_updated', 'ticket_called', 'ticket_finished'].includes(message.type)) {
      fetchBaseData();
    }
  });

  // Ao reconectar o WebSocket (não na primeira vez), um único refetch recupera eventos perdidos.
  const hasConnectedOnceRef = useRef(false);
  useEffect(() => {
    if (!isConnected) return;
    if (hasConnectedOnceRef.current) fetchBaseData();
    hasConnectedOnceRef.current = true;
  }, [isConnected]);

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    adminService.getSettings().then(setSettings).catch((error) => console.error('Error fetching settings:', error));
  }, []);

  useEffect(() => {
    fetchBaseData();
  }, []);

  // Fetch data that doesn't depend on filters (for structural data)
  async function fetchBaseData() {
    try {
      const [unitsData, servicesData, roomsData, priorityData, workflowsData] = await Promise.all([
        adminService.getUnits(),
        adminService.getServices(),
        adminService.getRooms(),
        adminService.getPriorityTypes(),
        adminService.getWorkflows(),
      ]);
      setUnits(unitsData);
      setServices(servicesData);
      setRooms((prev) => mergeFetchedRooms(prev, roomsData));
      setPriorities(priorityData);
      setWorkflows(workflowsData);
    } catch (error) {
      console.error('Error fetching base data:', error);
    }
  }

  // Fetch stats with current filter state
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const filters = {
          unitId: selectedUnit,
          from: fromDate ? new Date(fromDate + 'T00:00:00').toISOString() : undefined,
          to: toDate ? new Date(toDate + 'T23:59:59').toISOString() : undefined,
        };
        const statsData = await adminService.getStats(filters);
        setStats(statsData);
      } catch (error) {
        console.error('Error fetching stats:', error);
      }
    };
    fetchStats();
  }, [selectedUnit, fromDate, toDate]);

  const handleQuickFilter = (period: 'today' | 'week' | 'month' | 'semester') => {
    const end = new Date();
    const start = new Date();

    if (period === 'today') {
      start.setHours(0, 0, 0, 0);
    } else if (period === 'week') {
      start.setDate(start.getDate() - 7);
    } else if (period === 'month') {
      start.setMonth(start.getMonth() - 1);
    } else if (period === 'semester') {
      start.setMonth(start.getMonth() - 6);
    }

    setFromDate(start.toISOString().split('T')[0]);
    setToDate(end.toISOString().split('T')[0]);
  };

  return (
    <div className="min-h-screen bg-slate-50 md:pl-60 pt-16 md:pt-0 text-slate-800 font-sans relative overflow-hidden select-none">
      {/* Background gradients */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
        <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
      </div>

      <Navbar />
      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-6 sm:py-8 relative z-10">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 sm:mb-8 gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">Painel Administrativo</h2>
            <p className="text-slate-500 text-xs sm:text-sm font-bold uppercase tracking-wider mt-0.5">Gestão e análise de fluxo</p>
          </div>

          <div className={`${activeTab === 'analytics' ? 'hidden ' : ''}w-full lg:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 bg-white/70 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-slate-200/50 shadow-sm`}>
            <div className="flex items-center justify-center sm:justify-start gap-2 px-3 py-1.5 bg-blue-50/50 border border-blue-200/40 rounded-xl shadow-[0_2px_10px_rgba(59,130,246,0.03)] shrink-0">
              <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-red-500'} animate-pulse`} />
              <span className="text-xs font-black text-slate-700 tracking-tight uppercase">
                {isConnected ? 'Online' : 'Desconectado'}
              </span>
            </div>

            <div className="h-4 w-px bg-slate-200 hidden sm:block" />

            <div className="flex flex-wrap items-center gap-2">
              <select
                className="flex-1 sm:flex-none text-xs font-black uppercase bg-slate-50/50 border border-slate-200/80 rounded-lg py-1.5 px-3 focus:outline-none focus:ring-1 focus:ring-blue-500"
                value={selectedUnit || ''}
                onChange={(e) => setSelectedUnit(e.target.value ? Number(e.target.value) : undefined)}
              >
                <option value="">Todas Unidades</option>
                {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>

              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="date"
                  className="flex-1 sm:flex-none text-xs font-black bg-slate-50/50 border border-slate-200/80 rounded-lg py-1.5 px-2.5 sm:px-3 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
                <span className="text-slate-400 text-xs font-bold uppercase tracking-wider">até</span>
                <input
                  type="date"
                  className="flex-1 sm:flex-none text-xs font-black bg-slate-50/50 border border-slate-200/80 rounded-lg py-1.5 px-2.5 sm:px-3 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Quick Filter Buttons — only shown on stats tab */}
        {activeTab === 'stats' && (
          <div className="flex flex-wrap gap-2 mb-4 overflow-x-auto pb-1">
            <button onClick={() => handleQuickFilter('today')} className="text-[10px] font-black uppercase tracking-wider bg-white/75 border border-slate-250 px-3 sm:px-4 py-2 rounded-xl hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all shadow-sm">Hoje</button>
            <button onClick={() => handleQuickFilter('week')} className="text-[10px] font-black uppercase tracking-wider bg-white/75 border border-slate-250 px-3 sm:px-4 py-2 rounded-xl hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all shadow-sm">Semana</button>
            <button onClick={() => handleQuickFilter('month')} className="text-[10px] font-black uppercase tracking-wider bg-white/75 border border-slate-250 px-3 sm:px-4 py-2 rounded-xl hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all shadow-sm">Mês</button>
            <button onClick={() => handleQuickFilter('semester')} className="text-[10px] font-black uppercase tracking-wider bg-white/75 border border-slate-250 px-3 sm:px-4 py-2 rounded-xl hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all shadow-sm">Semestre</button>
            {(fromDate || toDate) && (
              <button
                onClick={() => { setFromDate(''); setToDate(''); setSelectedUnit(undefined); }}
                className="text-[10px] font-black uppercase tracking-wider bg-red-50 border border-red-200 px-3 sm:px-4 py-2 rounded-xl hover:bg-red-100 hover:text-red-700 transition-all shadow-sm"
              >
                Limpar ×
              </button>
            )}
          </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="w-full bg-white/70 backdrop-blur-md border border-slate-200/50 rounded-xl p-1 h-auto min-h-[56px] flex flex-nowrap overflow-x-auto justify-between items-stretch gap-1 custom-scrollbar">
            <TabsTrigger value="stats" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <BarChart3 className="w-4 h-4 mr-2" />Estatísticas
            </TabsTrigger>
            <TabsTrigger value="analytics" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <LineChart className="w-4 h-4 mr-2" />Analytics
            </TabsTrigger>
            <TabsTrigger value="history"className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <Clock className="w-4 h-4 mr-2" />Histórico
            </TabsTrigger>
            <TabsTrigger value="ticket-flow" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <ListOrdered className="w-4 h-4 mr-2" />Fluxo de senhas
            </TabsTrigger>
            <TabsTrigger value="units"className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <Building2 className="w-4 h-4 mr-2" />Unidades
            </TabsTrigger>
            <TabsTrigger value="services" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <Package className="w-4 h-4 mr-2" />Serviços
            </TabsTrigger>
            <TabsTrigger value="workflows" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <GitBranch className="w-4 h-4 mr-2" />Fluxos
            </TabsTrigger>
            <TabsTrigger value="rooms" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <DoorOpen className="w-4 h-4 mr-2" />Salas
            </TabsTrigger>
            <TabsTrigger value="priorities" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <Star className="w-4 h-4 mr-2" />Prioridades
            </TabsTrigger>
            <TabsTrigger value="display" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <Monitor className="w-4 h-4 mr-2" />Painéis
            </TabsTrigger>
            <TabsTrigger value="totem" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <MonitorSmartphone className="w-4 h-4 " />Totens
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex-1 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all text-slate-500">
              <Settings className="w-4 h-4 mr-2" />Configurações
            </TabsTrigger>
          </TabsList>

          <TabsContent value="stats">
            <AdminStats stats={stats} fromDate={fromDate} toDate={toDate} unitId={selectedUnit} />
          </TabsContent>

          <TabsContent value="analytics">
            <AnalyticsPanel units={units} services={services} />
          </TabsContent>

          <TabsContent value="history">
            <AdminTickets unitId={selectedUnit} fromDate={fromDate} toDate={toDate} />
          </TabsContent>

          <TabsContent value="ticket-flow">
            <AdminTicketFlow selectedUnit={selectedUnit} />
          </TabsContent>

          <TabsContent value="units">
            <AdminUnits units={units} onRefresh={fetchBaseData} />
          </TabsContent>

          <TabsContent value="services">
            <AdminServices services={services} units={units} onRefresh={fetchBaseData} />
          </TabsContent>

          <TabsContent value="workflows">
            <AdminWorkflows workflows={workflows} onRefresh={fetchBaseData} />
          </TabsContent>

          <TabsContent value="rooms">
            <AdminRooms rooms={rooms} units={units} onRefresh={fetchBaseData} defaultMaxOperators={settings?.default_max_operators} serverOffsetMs={serverOffsetMs} />
          </TabsContent>

          <TabsContent value="priorities">
            <AdminPriorities priorities={priorities} onRefresh={fetchBaseData} />
          </TabsContent>

          <TabsContent value="display">
            <AdminDisplayPanels />
          </TabsContent>
          <TabsContent value="totem">
            <AdminTotems />
          </TabsContent>

          <TabsContent value="settings">
            <AdminSettings settings={settings} onSaved={setSettings} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
