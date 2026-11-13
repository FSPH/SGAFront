import { CalendarCheck, Ticket } from "lucide-react";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { DayAppointments } from "@/components/captacao/DayAppointments";
import { useReceptionCatalog } from "@/components/recepcao/useReceptionCatalog";
import { WalkInTicketPanel } from "@/components/recepcao/WalkInTicketPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { captacaoAccess } from "@/utils/routePermissions";

const triggerCls = "min-h-[44px] px-4 font-bold";

/** /recepcao: senha avulsa e check-in dos agendados do dia (impressão automática da senha). */
export default function RecepcaoPage() {
  const { units, services, priorityTypes, loading, error } = useReceptionCatalog();
  const access = captacaoAccess();
  return (
    <CaptacaoShell title="Recepção" subtitle="Senha avulsa e check-in dos agendados">
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-40">
        <Tabs defaultValue="avulsa">
          <TabsList aria-label="Modo de atendimento" className="h-auto">
            <TabsTrigger value="avulsa" className={triggerCls}><Ticket aria-hidden="true" /> Senha avulsa</TabsTrigger>
            {/* O check-in usa as rotas da Captação (nível atendimento): quem só tem /recepcao não vê esta aba. */}
            {access.attendance && <TabsTrigger value="agendados" className={triggerCls}><CalendarCheck aria-hidden="true" /> Agendados do dia</TabsTrigger>}
          </TabsList>
          <TabsContent value="avulsa" className="pt-2">
            <WalkInTicketPanel units={units} services={services} priorityTypes={priorityTypes} />
          </TabsContent>
          {access.attendance && (
            <TabsContent value="agendados" className="pt-2">
              <DayAppointments units={units} canManage={access.management} autoPrintTicket arrivalWarning autoFocusSearch />
            </TabsContent>
          )}
        </Tabs>
        {!access.attendance && (
          <p className="mt-3 text-sm text-slate-700">O check-in dos agendados do dia não está disponível para o seu perfil. Peça ao administrador a permissão de atendimento.</p>
        )}
      </AsyncBlock>
    </CaptacaoShell>
  );
}
