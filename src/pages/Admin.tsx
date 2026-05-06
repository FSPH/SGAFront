import { useState, useEffect } from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { useWebSocket } from '@/hooks/useWebSocket';
import { adminService, Unit, Service, Room, Stats, PriorityType, Workflow } from '@/services/adminService';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Building2, Package, DoorOpen, BarChart3, Star, Monitor, GitBranch, Clock } from 'lucide-react';

import { AdminStats } from '@/components/admin/AdminStats';
import { AdminUnits } from '@/components/admin/AdminUnits';
import { AdminServices } from '@/components/admin/AdminServices';
import { AdminRooms } from '@/components/admin/AdminRooms';
import { AdminPriorities } from '@/components/admin/AdminPriorities';
import AdminDisplayPanels from '@/components/admin/AdminDisplayPanels';
import AdminWorkflows from '@/components/admin/AdminWorkflows';
import { AdminTickets } from '@/components/admin/AdminTickets';

export default function Admin() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [priorities, setPriorities] = useState<PriorityType[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [activeTab, setActiveTab] = useState('stats');

  // Filter states
  const [selectedUnit, setSelectedUnit] = useState<number | undefined>();
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const { isConnected } = useWebSocket((message) => {
    if (['units_updated', 'services_updated', 'rooms_updated', 'priorities_updated', 'workflows_updated', 'ticket_called', 'ticket_finished'].includes(message.type)) {
      fetchBaseData();
    }
  });

  useEffect(() => {
    fetchBaseData();
  }, []);

  // Fetch data that doesn't depend on filters (for structural data)
  const fetchBaseData = async () => {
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
      setRooms(roomsData);
      setPriorities(priorityData);
      setWorkflows(workflowsData);
    } catch (error) {
      console.error('Error fetching base data:', error);
    }
  };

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
    <div className="min-h-screen bg-slate-50 md:pl-64 pt-16 md:pt-0">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h2 className="text-3xl font-bold text-slate-800">Painel Administrativo</h2>
            <p className="text-slate-600">Gestão e análise de fluxo</p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white p-3 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex items-center gap-2">
              <div className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
              <span className="text-sm font-medium text-slate-600">
                {isConnected ? 'Online' : 'Desconectado'}
              </span>
            </div>

            <div className="h-4 w-px bg-slate-200 hidden sm:block" />

            <div className="flex flex-wrap items-center gap-2">
              <select
                className="text-sm bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 focus:outline-none focus:ring-2 focus:ring-orange-500"
                value={selectedUnit || ''}
                onChange={(e) => setSelectedUnit(e.target.value ? Number(e.target.value) : undefined)}
              >
                <option value="">Todas Unidades</option>
                {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>

              <input
                type="date"
                className="text-sm bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 focus:outline-none focus:ring-2 focus:ring-orange-500"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <span className="text-slate-400 text-xs">até</span>
              <input
                type="date"
                className="text-sm bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 focus:outline-none focus:ring-2 focus:ring-orange-500"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Quick Filter Buttons — only shown on stats tab */}
        {activeTab === 'stats' && (
          <div className="flex gap-2 mb-4">
            <button onClick={() => handleQuickFilter('today')} className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-full hover:bg-orange-50 hover:border-orange-300 hover:text-orange-600 transition-all font-medium">Hoje</button>
            <button onClick={() => handleQuickFilter('week')} className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-full hover:bg-orange-50 hover:border-orange-300 hover:text-orange-600 transition-all font-medium">Semana</button>
            <button onClick={() => handleQuickFilter('month')} className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-full hover:bg-orange-50 hover:border-orange-300 hover:text-orange-600 transition-all font-medium">Mês</button>
            <button onClick={() => handleQuickFilter('semester')} className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-full hover:bg-orange-50 hover:border-orange-300 hover:text-orange-600 transition-all font-medium">Semestre</button>
            {(fromDate || toDate) && (
              <button
                onClick={() => { setFromDate(''); setToDate(''); setSelectedUnit(undefined); }}
                className="text-xs bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-full hover:bg-red-50 hover:border-red-300 hover:text-red-600 transition-all font-medium"
              >
                Limpar ×
              </button>
            )}
          </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="w-full bg-white border rounded-xl p-1 h-auto min-h-[56px] flex flex-nowrap overflow-x-auto justify-between items-stretch gap-1 custom-scrollbar">
            <TabsTrigger value="stats" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <BarChart3 className="w-4 h-4 mr-2" />Estatísticas
            </TabsTrigger>
            <TabsTrigger value="history" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <Clock className="w-4 h-4 mr-2" />Histórico
            </TabsTrigger>
            <TabsTrigger value="units" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <Building2 className="w-4 h-4 mr-2" />Unidades
            </TabsTrigger>
            <TabsTrigger value="services" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <Package className="w-4 h-4 mr-2" />Serviços
            </TabsTrigger>
            <TabsTrigger value="workflows" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <GitBranch className="w-4 h-4 mr-2" />Fluxos
            </TabsTrigger>
            <TabsTrigger value="rooms" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <DoorOpen className="w-4 h-4 mr-2" />Salas
            </TabsTrigger>
            <TabsTrigger value="priorities" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <Star className="w-4 h-4 mr-2" />Prioridades
            </TabsTrigger>
            <TabsTrigger value="display" className="flex-1 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-600 px-6 py-3 rounded-lg flex-shrink-0 font-bold transition-all">
              <Monitor className="w-4 h-4 mr-2" />Painéis
            </TabsTrigger>
          </TabsList>

          <TabsContent value="stats">
            <AdminStats stats={stats} fromDate={fromDate} toDate={toDate} unitId={selectedUnit} />
          </TabsContent>

          <TabsContent value="history">
            <AdminTickets unitId={selectedUnit} fromDate={fromDate} toDate={toDate} />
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
            <AdminRooms rooms={rooms} units={units} onRefresh={fetchBaseData} />
          </TabsContent>

          <TabsContent value="priorities">
            <AdminPriorities priorities={priorities} onRefresh={fetchBaseData} />
          </TabsContent>

          <TabsContent value="display">
            <AdminDisplayPanels />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
