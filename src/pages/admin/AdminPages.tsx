import { useState } from 'react';
import { Navigate } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { useAdminData } from '@/hooks/useAdminData';
import { AnalyticsPanel } from '@/components/analytics/AnalyticsPanel';
import { AdminUnits } from '@/components/admin/AdminUnits';
import { AdminServices } from '@/components/admin/AdminServices';
import { AdminRooms } from '@/components/admin/AdminRooms';
import { AdminSettings } from '@/components/admin/AdminSettings';
import { AdminPriorities } from '@/components/admin/AdminPriorities';
import AdminDisplayPanels from '@/components/admin/AdminDisplayPanels';
import AdminWorkflows from '@/components/admin/AdminWorkflows';
import { AdminTickets } from '@/components/admin/AdminTickets';
import { AdminTicketFlow } from '@/components/admin/AdminTicketFlow';
import AdminTotems from '@/pages/AdminTotems';
import { adminPathForTab } from '@/lib/adminRoutes';
import type { Unit } from '@/services/adminService';

const pillSelect = 'h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold';

/** Filtro de unidade das telas de acompanhamento (pílula do protótipo). */
function UnitSelect({ units, value, onChange }: { units: Unit[]; value?: number; onChange: (id?: number) => void }) {
  return (
    <select aria-label="Unidade" className={pillSelect} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}>
      <option value="">Todas as unidades</option>
      {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
    </select>
  );
}

/** /admin (e links antigos "?tab="): leva para a tela própria de cada antiga aba. */
export function AdminIndexRedirect() {
  const tab = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab');
  return <Navigate to={adminPathForTab(tab)} replace />;
}

export function AdminFluxoPage() {
  const { units, services } = useAdminData();
  const [unit, setUnit] = useState<number | undefined>();
  const [total, setTotal] = useState<number | null>(null);
  // A lista exige uma unidade: já abre na primeira (como o protótipo).
  const chosen = unit ?? units[0]?.id;
  return (
    <AppShell
      title="Fluxo de senhas"
      titleAside={total !== null ? <span className="rounded-full bg-accent px-3 py-1 text-[13px] font-extrabold text-secondary-foreground">{total} {total === 1 ? 'senha ativa' : 'senhas ativas'}</span> : null}
      subtitle="Segure e arraste uma senha para outra etapa do fluxo. Se preferir, use Voltar e Pular no cartão."
    >
      <AdminTicketFlow selectedUnit={chosen} units={units} services={services} onUnitChange={setUnit} onTotal={setTotal} />
    </AppShell>
  );
}

export function AdminHistoricoPage() {
  const { units } = useAdminData();
  const [unit, setUnit] = useState<number | undefined>();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  return (
    <AppShell title="Histórico" subtitle="Todas as senhas do período, com quem iniciou e quem finalizou cada atendimento." actions={<UnitSelect units={units} value={unit} onChange={setUnit} />}>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Data inicial" type="date" className={pillSelect} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        <span className="text-xs font-bold text-muted-foreground">até</span>
        <input aria-label="Data final" type="date" className={pillSelect} value={toDate} onChange={(e) => setToDate(e.target.value)} />
      </div>
      <AdminTickets unitId={unit} fromDate={fromDate} toDate={toDate} />
    </AppShell>
  );
}

export function AdminAnalyticsPage() {
  const { units, services } = useAdminData();
  return (
    <AppShell title="Analytics" subtitle="Volume, tempos, demanda e cumprimento das metas de espera.">
      <AnalyticsPanel units={units} services={services} />
    </AppShell>
  );
}

export function AdminUnidadesPage() {
  const { units, refresh } = useAdminData();
  return <AppShell title="Unidades" subtitle="Hemocentros e hemonúcleos onde o atendimento acontece."><AdminUnits units={units} onRefresh={refresh} /></AppShell>;
}

export function AdminServicosPage() {
  const { units, services, refresh } = useAdminData();
  return <AppShell title="Serviços" subtitle="O que é atendido, com sigla da senha e meta de espera."><AdminServices services={services} units={units} onRefresh={refresh} /></AppShell>;
}

export function AdminFluxosPage() {
  const { workflows, refresh } = useAdminData();
  return <AppShell title="Fluxos de atendimento" subtitle="As etapas que cada senha percorre, e as salas de cada etapa."><AdminWorkflows workflows={workflows} onRefresh={refresh} /></AppShell>;
}

export function AdminSalasPage() {
  const { units, rooms, settings, serverOffsetMs, refresh } = useAdminData();
  return (
    <AppShell title="Salas e guichês" subtitle="Onde os operadores atendem, com capacidade e serviços de cada sala.">
      <AdminRooms rooms={rooms} units={units} onRefresh={refresh} defaultMaxOperators={settings?.default_max_operators} serverOffsetMs={serverOffsetMs} />
    </AppShell>
  );
}

export function AdminPrioridadesPage() {
  const { priorities, refresh } = useAdminData();
  return <AppShell title="Prioridades" subtitle="Tipos de atendimento prioritário e seus critérios."><AdminPriorities priorities={priorities} onRefresh={refresh} /></AppShell>;
}

export function AdminTotensPage() {
  return <AppShell title="Totens" subtitle="Totens de autoatendimento de cada unidade e seus serviços."><AdminTotems /></AppShell>;
}

export function AdminPaineisPage() {
  return <AppShell title="Painéis de TV" subtitle="Painéis de chamada, com serviços, salas e mídia."><AdminDisplayPanels /></AppShell>;
}

export function AdminConfiguracoesPage() {
  const { settings, setSettings } = useAdminData();
  return <AppShell title="Configurações" subtitle="Parâmetros do sistema, ocupação de salas e consentimento."><AdminSettings settings={settings} onSaved={setSettings} /></AppShell>;
}

