import React, { useState, useEffect } from 'react';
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

  const summaryCards = [
    {
      label: 'Fila Atual',
      value: stats?.waiting ?? 0,
      sub: 'Aguardando atendimento',
      icon: Users,
      accent: 'bg-sky-50/60 border-sky-200/50',
      iconBg: 'bg-sky-100',
      iconColor: 'text-sky-600',
      valueColor: 'text-sky-800',
      subColor: 'text-sky-500',
    },
    {
      label: 'Em Atendimento',
      value: stats?.in_service ?? 0,
      sub: 'Sendo atendidos agora',
      icon: TrendingUp,
      accent: 'bg-emerald-50/60 border-emerald-200/50',
      iconBg: 'bg-emerald-100',
      iconColor: 'text-emerald-600',
      valueColor: 'text-emerald-800',
      subColor: 'text-emerald-500',
    },
    {
      label: 'Finalizados',
      value: stats?.finished_today ?? 0,
      sub: 'No período selecionado',
      icon: CheckCircle2,
      accent: 'bg-indigo-50/60 border-indigo-200/50',
      iconBg: 'bg-indigo-100',
      iconColor: 'text-indigo-600',
      valueColor: 'text-indigo-800',
      subColor: 'text-indigo-500',
    },
    {
      label: 'T. Médio Espera',
      value: stats?.avg_wait_time ? `${Math.round(stats.avg_wait_time)}m` : '0m',
      sub: 'Média no período',
      icon: Clock,
      accent: 'bg-amber-50/60 border-amber-200/50',
      iconBg: 'bg-amber-100',
      iconColor: 'text-amber-600',
      valueColor: 'text-amber-800',
      subColor: 'text-amber-500',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className={`bg-white/70 backdrop-blur-md rounded-2xl border shadow-sm p-5 flex items-start justify-between transition-all hover:shadow-md hover:-translate-y-0.5 ${card.accent}`}
          >
            <div>
              <p className={`text-xs font-black uppercase tracking-widest mb-2 ${card.subColor}`}>{card.label}</p>
              <div className={`text-4xl font-black tracking-tighter leading-none mb-1.5 ${card.valueColor}`}>
                {card.value}
              </div>
              <p className={`text-[11px] font-bold ${card.subColor} opacity-70`}>{card.sub}</p>
            </div>
            <div className={`w-10 h-10 ${card.iconBg} rounded-xl flex items-center justify-center flex-shrink-0`}>
              <card.icon className={`w-5 h-5 ${card.iconColor}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Area Chart */}
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-sky-100 rounded-lg flex items-center justify-center">
              <Calendar className="w-4 h-4 text-sky-600" />
            </div>
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">Tendência de Atendimentos</h3>
          </div>
          <p className="text-xs text-slate-400 font-medium mb-5 ml-10">Volume de senhas emitidas vs finalizadas</p>
          <div className="h-[280px] w-full">
            {isLoading ? (
              <div className="w-full h-full bg-slate-50 animate-pulse rounded-xl flex items-center justify-center text-slate-400 text-sm font-medium">
                Carregando dados...
              </div>
            ) : (
              <div className="h-full w-full min-h-0 overflow-hidden">
                <ResponsiveContainer width="100%" height="100%" debounce={100}>
                  <AreaChart data={performanceData}>
                    <defs>
                      <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.12} />
                        <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip contentStyle={{ borderRadius: '14px', border: 'none', boxShadow: '0 8px 24px rgba(0,0,0,0.08)', fontSize: 12 }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="total" name="Emitidas" stroke="#0ea5e9" strokeWidth={2.5} fillOpacity={1} fill="url(#colorTotal)" />
                    <Area type="monotone" dataKey="finished" name="Finalizadas" stroke="#10b981" strokeWidth={2.5} fillOpacity={0} />
                    <Area type="monotone" dataKey="lost" name="Perdidas" stroke="#f43f5e" strokeWidth={2.5} fillOpacity={0} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Bar Chart */}
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
            </div>
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">Volume Produtivo</h3>
          </div>
          <p className="text-xs text-slate-400 font-medium mb-5 ml-10">Carga de atendimentos completados</p>
          <div className="h-[280px] w-full">
            {isLoading ? (
              <div className="w-full h-full bg-slate-50 animate-pulse rounded-xl" />
            ) : (
              <div className="h-full w-full min-h-0 overflow-hidden">
                <ResponsiveContainer width="100%" height="100%" debounce={100}>
                  <BarChart data={performanceData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '14px', border: 'none', boxShadow: '0 8px 24px rgba(0,0,0,0.08)', fontSize: 12 }} />
                    <Bar dataKey="finished" name="Concluídos" fill="#10b981" radius={[6, 6, 0, 0]} barSize={18} />
                    <Bar dataKey="lost" name="Perdidas" fill="#f43f5e" radius={[6, 6, 0, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Accumulated total */}
      <div className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-6 flex items-center justify-between">
        <div>
          <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Total Acumulado</p>
          <p className="text-[11px] text-slate-400 font-medium">Registros históricos totais do sistema</p>
        </div>
        <div className="text-5xl font-black text-slate-800 tracking-tighter leading-none">
          {stats?.total_tickets ?? 0}
        </div>
      </div>
    </div>
  );
};
