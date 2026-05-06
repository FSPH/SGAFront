import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Stats, adminService, PerformanceData } from '@/services/adminService';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area 
} from 'recharts';
import { TrendingUp, Users, CheckCircle2, Clock, Calendar } from 'lucide-react';

interface AdminStatsProps {
  stats: Stats | null;
  fromDate?: string;
  toDate?: string;
  unitId?: number;
}

export const AdminStats: React.FC<AdminStatsProps> = ({ stats, fromDate, toDate, unitId }) => {
  const [performanceData, setPerformanceData] = useState<PerformanceData[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const fetchPerformance = async () => {
      setIsLoading(true);
      try {
        const data = await adminService.getPerformanceStats({
          from: fromDate ? new Date(fromDate + 'T00:00:00').toISOString() : undefined,
          to: toDate ? new Date(toDate + 'T23:59:59').toISOString() : undefined,
          unitId
        });
        setPerformanceData(data);
      } catch (error) {
        console.error('Error fetching performance stats:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPerformance();
  }, [fromDate, toDate, unitId]);

  return (
    <div className="space-y-6">
      {/* Resumo em Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-none shadow-sm bg-gradient-to-br from-blue-500 to-blue-600 text-white">
          <CardContent className="pt-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-blue-100 text-sm font-medium">Fila Atual</p>
                <div className="text-3xl font-bold mt-1">{stats?.waiting || 0}</div>
              </div>
              <div className="p-2 bg-white/20 rounded-lg">
                <Users className="w-5 h-5 text-white" />
              </div>
            </div>
            <p className="text-xs text-blue-100 mt-4">Aguardando atendimento</p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-gradient-to-br from-green-500 to-green-600 text-white">
          <CardContent className="pt-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-green-100 text-sm font-medium">Em Atendimento</p>
                <div className="text-3xl font-bold mt-1">{stats?.in_service || 0}</div>
              </div>
              <div className="p-2 bg-white/20 rounded-lg">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
            </div>
            <p className="text-xs text-green-100 mt-4">Sendo atendidos agora</p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-gradient-to-br from-purple-500 to-purple-600 text-white">
          <CardContent className="pt-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-purple-100 text-sm font-medium">Finalizados</p>
                <div className="text-3xl font-bold mt-1">{stats?.finished_today || 0}</div>
              </div>
              <div className="p-2 bg-white/20 rounded-lg">
                <CheckCircle2 className="w-5 h-5 text-white" />
              </div>
            </div>
            <p className="text-xs text-purple-100 mt-4">No período selecionado</p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-gradient-to-br from-orange-500 to-orange-600 text-white">
          <CardContent className="pt-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-orange-100 text-sm font-medium">T. Médio Espera</p>
                <div className="text-3xl font-bold mt-1">
                  {stats?.avg_wait_time ? `${Math.round(stats.avg_wait_time)}m` : '0m'}
                </div>
              </div>
              <div className="p-2 bg-white/20 rounded-lg">
                <Clock className="w-5 h-5 text-white" />
              </div>
            </div>
            <p className="text-xs text-orange-100 mt-4">Média no período</p>
          </CardContent>
        </Card>
      </div>

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-none shadow-sm bg-white">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Calendar className="w-5 h-5 text-blue-500" />
              Tendência de Atendimentos
            </CardTitle>
            <CardDescription>Volume de senhas emitidas vs finalizadas</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full">
              {isLoading ? (
                <div className="w-full h-full bg-slate-50 animate-pulse rounded-lg flex items-center justify-center text-slate-400">
                  Carregando dados...
                </div>
              ) : (
                <div className="h-full w-full min-h-0 overflow-hidden">
                  <ResponsiveContainer width="100%" height="100%" debounce={100}>
                    <AreaChart data={performanceData}>
                      <defs>
                        <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis 
                        dataKey="label" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{fill: '#94a3b8', fontSize: 12}}
                        dy={10}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{fill: '#94a3b8', fontSize: 12}}
                      />
                      <Tooltip 
                        contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                      />
                      <Legend iconType="circle" />
                      <Area 
                        type="monotone" 
                        dataKey="total" 
                        name="Emitidas" 
                        stroke="#3b82f6" 
                        strokeWidth={3}
                        fillOpacity={1} 
                        fill="url(#colorTotal)" 
                      />
                      <Area 
                        type="monotone" 
                        dataKey="finished" 
                        name="Finalizadas" 
                        stroke="#10b981" 
                        strokeWidth={3}
                        fillOpacity={0}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="lost" 
                        name="Perdidas" 
                        stroke="#ef4444" 
                        strokeWidth={3}
                        fillOpacity={0}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-white">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-purple-500" />
              Volume Produtivo
            </CardTitle>
            <CardDescription>Carga de atendimentos completados</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full">
              {isLoading ? (
                <div className="w-full h-full bg-slate-50 animate-pulse rounded-lg" />
              ) : (
                <div className="h-full w-full min-h-0 overflow-hidden">
                  <ResponsiveContainer width="100%" height="100%" debounce={100}>
                    <BarChart data={performanceData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis 
                        dataKey="label" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{fill: '#94a3b8', fontSize: 12}}
                        dy={10}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{fill: '#94a3b8', fontSize: 12}}
                      />
                      <Tooltip 
                        cursor={{fill: '#f8fafc'}}
                        contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                      />
                      <Bar 
                        dataKey="finished" 
                        name="Concluídos" 
                        fill="#10b981" 
                        radius={[6, 6, 0, 0]} 
                        barSize={20}
                      />
                      <Bar 
                        dataKey="lost" 
                        name="Perdidas" 
                        fill="#ef4444" 
                        radius={[6, 6, 0, 0]} 
                        barSize={20}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Card de Total Acumulado */}
      <Card className="border-none shadow-sm bg-white">
        <CardHeader>
          <CardTitle className="text-lg font-bold">Total Acumulado</CardTitle>
          <CardDescription>Registros históricos totais do sistema</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-5xl font-black text-slate-800 tracking-tight">
            {stats?.total_tickets || 0}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
