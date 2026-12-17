import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Headphones, Ticket, CalendarCheck, QrCode, Monitor, BarChart2, Phone, type LucideIcon } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { PageHeader } from '@/components/layout/PageHeader';
import { PainelAlertas, PainelFila, PainelKpis, PainelRitmo, PainelSalas } from '@/components/painel/PainelBlocks';
import { AtendimentosPorSala } from '@/components/painel/AtendimentosPorSala';
import { adminService, type Unit } from '@/services/adminService';
import type { Service } from '@/shared/types';
import { liveService, type LiveDashboard } from '@/services/liveService';
import { captacaoService } from '@/services/captacaoService';
import { pendingConfirmationAlert } from '@/components/painel/pendingAlert';
import { readKey } from '@/utils/storage';
import { CAPTACAO_ATTENDANCE_PATH, RECEPCAO_PATH, captacaoAccess, hasRoutePermission, normalizePermissionList } from '@/utils/routePermissions';

const REFRESH_MS = 15_000;

const SHORTCUTS: { label: string; to: string; icon: LucideIcon }[] = [
    { label: 'Atendimento', to: '/operator', icon: Headphones },
    { label: 'Recepção', to: RECEPCAO_PATH, icon: Ticket },
    { label: 'Check-in de agendados', to: CAPTACAO_ATTENDANCE_PATH, icon: CalendarCheck },
    { label: 'Totens', to: '/totem-selection', icon: QrCode },
    { label: 'Painéis de TV', to: '/display', icon: Monitor },
    { label: 'Convocação', to: '/captacao/doadores', icon: Phone },
    { label: 'Analytics', to: '/admin', icon: BarChart2 },
];

const clock = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export default function QuickAccess() {
    const [units, setUnits] = useState<Unit[]>([]);
    const [services, setServices] = useState<Service[]>([]);
    const [unitId, setUnitId] = useState<number | undefined>(undefined);
    const [serviceId, setServiceId] = useState<number | undefined>(undefined);
    const [data, setData] = useState<LiveDashboard | null>(null);
    const [failed, setFailed] = useState(false);
    const [pendingAlert, setPendingAlert] = useState<LiveDashboard['alerts'][number] | null>(null);

    const shortcuts = useMemo(() => {
        const permissions = normalizePermissionList(readKey('_nav_m'));
        return SHORTCUTS.filter((s) => hasRoutePermission(s.to, permissions));
    }, []);

    useEffect(() => {
        adminService.getUnits().then(setUnits).catch(() => setUnits([]));
        adminService.getServices().then(setServices).catch(() => setServices([]));
    }, []);

    useEffect(() => {
        // `cancelled` descarta respostas atrasadas de uma unidade já trocada.
        let cancelled = false;
        const permissions = normalizePermissionList(readKey('_nav_m'));
        const seesAppointments = captacaoAccess(permissions).attendance;
        const load = async () => {
            if (document.hidden) return;
            try {
                const next = await liveService.get(unitId);
                if (cancelled) return;
                setData(next);
                setFailed(false);
            } catch {
                if (!cancelled) setFailed(true);
            }
            // Agendados aguardando confirmação vêm da Captação (só para quem tem acesso); falha aqui não afeta o resto.
            if (!seesAppointments) return;
            try {
                const page = await captacaoService.listDayAppointments({ unitId, status: 'PENDENTE_CONFIRMACAO', page: 1, limit: 20 });
                if (!cancelled) setPendingAlert(pendingConfirmationAlert(page));
            } catch {
                if (!cancelled) setPendingAlert(null);
            }
        };
        void load();
        const timer = setInterval(() => void load(), REFRESH_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [unitId]);

    return (
        <div className="min-h-screen bg-background text-foreground md:pl-[var(--sidebar-w,15rem)] pt-16 md:pt-0">
            <Navbar />
            <main className="mx-auto flex max-w-[1400px] flex-col gap-3.5 px-3 py-6 sm:px-8">
                <PageHeader
                    title="Painel"
                    subtitle={
                        failed
                            ? 'Não foi possível atualizar agora. Tentando novamente…'
                            : data
                              ? `Atendimento em tempo real · atualizado às ${clock(data.generatedAt)}`
                              : 'Carregando…'
                    }
                    actions={
                        <div className="flex items-center gap-2">
                            <select
                                aria-label="Unidade"
                                value={unitId ?? ''}
                                onChange={(e) => { setUnitId(e.target.value ? Number(e.target.value) : undefined); setServiceId(undefined); }}
                                className="h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold"
                            >
                                <option value="">Todas as unidades</option>
                                {units.map((u) => (
                                    <option key={u.id} value={u.id}>{u.name}</option>
                                ))}
                            </select>
                            {(() => {
                                const unitServices = services.filter((s) => s.is_active !== 0 && (unitId == null || s.unit_id == null || s.unit_id === unitId));
                                if (unitServices.length === 0) return null;
                                return (
                                    <select
                                        aria-label="Serviço"
                                        value={serviceId ?? ''}
                                        onChange={(e) => setServiceId(e.target.value ? Number(e.target.value) : undefined)}
                                        className="h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold"
                                    >
                                        <option value="">Todos os serviços</option>
                                        {unitServices.map((s) => (
                                            <option key={s.id} value={s.id}>{s.name}</option>
                                        ))}
                                    </select>
                                );
                            })()}
                        </div>
                    }
                />

                <nav aria-label="Acessos rápidos" className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
                    {shortcuts.map(({ label, to, icon: Icon }) => (
                        <Link key={to} to={to} className="flex h-14 items-center gap-2.5 rounded-[14px] border border-border bg-card px-3.5 text-[13px] font-bold leading-tight hover:border-primary/40">
                            <span className="flex size-[34px] flex-none items-center justify-center rounded-[10px] bg-accent">
                                <Icon className="size-[18px] text-secondary-foreground" aria-hidden="true" />
                            </span>
                            {label}
                        </Link>
                    ))}
                </nav>

                {data && (
                    <>
                        <PainelKpis k={data.kpis} />
                        <div className="grid gap-3.5 lg:grid-cols-[1.7fr_1fr]">
                            <PainelFila stages={data.stages} />
                            <PainelAlertas alerts={pendingAlert ? [...data.alerts, pendingAlert] : data.alerts} />
                        </div>
                        <div className="grid gap-3.5 lg:grid-cols-[1.7fr_1fr]">
                            <PainelSalas rooms={data.rooms} />
                            <PainelRitmo rhythm={data.rhythm} />
                        </div>
                        <AtendimentosPorSala unitId={unitId} serviceId={serviceId} />
                    </>
                )}
            </main>
        </div>
    );
}
