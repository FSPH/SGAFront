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
import AdminTotems from '@/components/admin/AdminTotems';
import { ADMIN_ROUTES, adminPathForTab } from '@/lib/adminRoutes';
import { isLocalAuth } from '@/lib/authMode';
import { hasRoutePermission } from '@/utils/routePermissions';
import { HISTORY_PERIODS, customRange, periodRange, type HistoryPeriod } from '@/lib/historyPeriod';
import type { Unit } from '@/services/adminService';
import { AdminRoles } from '@/components/admin/AdminRoles';
import { AdminUsers } from '@/components/admin/AdminUsers';
import type { IdentidadeScope } from '@/components/admin/identidadeLogic';

/** Papéis e usuários da empresa do próprio usuário (modo local). O super-admin usa /plataforma/papeis e /plataforma/usuarios. */
const EMPRESA_SCOPE: IdentidadeScope = { kind: 'empresa' };
export const AdminPapeisPage = () => <AdminRoles scope={EMPRESA_SCOPE} />;
export const AdminUsuariosPage = () => <AdminUsers scope={EMPRESA_SCOPE} />;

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
  const target = adminPathForTab(tab);
  // Modo local: se o usuário não tem a tela padrão, vai à primeira tela de administração que ele pode abrir.
  const allowed = !isLocalAuth() || hasRoutePermission(target) ? target : Object.values(ADMIN_ROUTES).find((r) => hasRoutePermission(r)) ?? target;
  return <Navigate to={allowed} replace />;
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
  const { units, services } = useAdminData();
  const [unit, setUnit] = useState<number | undefined>();
  const [service, setService] = useState<number | undefined>();
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<HistoryPeriod>('today');
  const [custom, setCustom] = useState({ fromDate: '', fromTime: '00:00', toDate: '', toTime: '23:59' });
  const [applied, setApplied] = useState<{ from: string; to: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  // O intervalo dos presets é calculado ao escolher (não a cada render, para não refazer a busca).
  const [range, setRange] = useState(() => periodRange('today'));

  const pick = (p: HistoryPeriod) => {
    setPeriod(p);
    if (p !== 'custom') setRange(periodRange(p));
  };
  // Período inválido (incompleto ou fim antes do início) não é aplicado: avisa e mantém o último período válido.
  const apply = () => {
    const next = customRange(custom.fromDate, custom.fromTime, custom.toDate, custom.toTime);
    setInvalid(!next);
    if (next) setApplied(next);
  };
  // Personalizado ainda não aplicado segue no último preset escolhido (nunca busca sem filtro de data).
  const effective = period === 'custom' ? applied ?? range : range;
  const unitServices = services.filter((sv) => unit == null || sv.unit_id == null || sv.unit_id === unit);

  return (
    <AppShell title="Histórico" subtitle="Todas as senhas do período, com quem iniciou e quem finalizou cada atendimento. Clique numa linha para ver o caminho completo da senha pelas etapas.">
      <p className="-mt-2 text-xs text-muted-foreground"><strong>Espera:</strong> da emissão ao chamado. <strong>Atendimento:</strong> do chamado ao encaminhamento ou finalização.</p>
      <div className="flex flex-wrap items-center gap-2.5">
        <UnitSelect units={units} value={unit} onChange={(id) => { setUnit(id); setService(undefined); }} />
        <select aria-label="Serviço" className={pillSelect} value={service ?? ''} onChange={(e) => setService(e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">Todos os serviços</option>
          {unitServices.map((sv) => <option key={sv.id} value={sv.id}>{sv.name}</option>)}
        </select>
        <input type="search" aria-label="Buscar por senha, usuário ou serviço" placeholder="Buscar por senha, usuário ou serviço..." value={search}
          onChange={(e) => setSearch(e.target.value)} className="h-10 min-w-[220px] flex-1 rounded-full border border-input bg-white px-4 text-[13.5px]" />
        <div role="group" aria-label="Período" className="flex rounded-full border border-input bg-white p-[3px]">
          {HISTORY_PERIODS.map((p) => (
            <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => pick(p.key)}
              className={`h-8 whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold ${period === p.key ? 'bg-primary text-primary-foreground' : 'text-slate-700'}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {period === 'custom' && (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {invalid ? (
            <span role="alert" className="mr-auto text-[12.5px] font-semibold text-[#92400E]">Informe um intervalo válido (a data inicial não pode ser depois da final). A lista segue no último período aplicado.</span>
          ) : (
            <span className="mr-auto text-[12.5px] text-muted-foreground">{applied ? 'Período personalizado aplicado.' : 'Escolha as datas e clique em Aplicar. Até lá, a lista segue no período anterior.'}</span>
          )}
          <span className="flex h-9 items-center gap-2 rounded-full border border-input bg-white px-3 text-[13px] font-bold">
            De
            <input aria-label="Data inicial" type="date" value={custom.fromDate} onChange={(e) => setCustom({ ...custom, fromDate: e.target.value })} className="border-none bg-transparent" />
            <input aria-label="Hora inicial" type="time" value={custom.fromTime} onChange={(e) => setCustom({ ...custom, fromTime: e.target.value })} className="border-none bg-transparent" />
            até
            <input aria-label="Data final" type="date" value={custom.toDate} onChange={(e) => setCustom({ ...custom, toDate: e.target.value })} className="border-none bg-transparent" />
            <input aria-label="Hora final" type="time" value={custom.toTime} onChange={(e) => setCustom({ ...custom, toTime: e.target.value })} className="border-none bg-transparent" />
          </span>
          <button type="button" onClick={apply} className="h-9 rounded-full bg-slate-900 px-3.5 text-[12.5px] font-bold text-white">Aplicar</button>
        </div>
      )}
      <AdminTickets unitId={unit} serviceId={service} search={search} from={effective.from} to={effective.to} />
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
  const { units, loaded, refresh } = useAdminData();
  return <AdminUnits units={units} loading={!loaded} onRefresh={refresh} />;
}

export function AdminServicosPage() {
  const { units, services, rooms, priorities, loaded, refresh } = useAdminData();
  return <AdminServices loading={!loaded} services={services} units={units} rooms={rooms} priorities={priorities} onRefresh={refresh} />;
}

export function AdminFluxosPage() {
  const { workflows, services, rooms, loaded, refresh } = useAdminData();
  return <AdminWorkflows loading={!loaded} workflows={workflows} services={services} rooms={rooms} onRefresh={refresh} />;
}

export function AdminSalasPage() {
  const { units, rooms, workflows, settings, serverOffsetMs, loaded, refresh } = useAdminData();
  return <AdminRooms loading={!loaded} rooms={rooms} units={units} workflows={workflows} onRefresh={refresh} defaultMaxOperators={settings?.default_max_operators} serverOffsetMs={serverOffsetMs} />;
}

export function AdminPrioridadesPage() {
  const { priorities, services, loaded, refresh } = useAdminData();
  return <AdminPriorities loading={!loaded} priorities={priorities} services={services} onRefresh={refresh} />;
}

export function AdminTotensPage() {
  return <AdminTotems />;
}

export function AdminPaineisPage() {
  return <AdminDisplayPanels />;
}

export function AdminConfiguracoesPage() {
  const { settings, setSettings } = useAdminData();
  return <AppShell title="Configurações" subtitle="Parâmetros de ocupação das salas e textos de consentimento da captação."><AdminSettings settings={settings} onSaved={setSettings} /></AppShell>;
}

