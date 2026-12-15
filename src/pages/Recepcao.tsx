import { useEffect, useState } from "react";
import { CalendarCheck, Clock, Ticket } from "lucide-react";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { DayAppointments } from "@/components/captacao/DayAppointments";
import { useReceptionCatalog } from "@/components/recepcao/useReceptionCatalog";
import { WalkInTicketPanel } from "@/components/recepcao/WalkInTicketPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { captacaoAccess } from "@/utils/routePermissions";

const triggerCls = "min-h-[40px] rounded-full px-4 font-bold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground";

/** Data e hora atuais (atualiza a cada 30s) para o operador se situar de relance. */
function NowBadge() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const date = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-input bg-white px-4 py-2 text-sm font-bold text-slate-700">
      <Clock className="w-4 h-4" aria-hidden="true" />
      <span>{date.charAt(0).toUpperCase() + date.slice(1)}</span>
      <span className="font-black tabular-nums text-slate-800">{now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
    </p>
  );
}

/** /recepcao: o operador escolhe se o doador é agendado (check-in) ou demanda espontânea (senha avulsa, atendimento no dia). */
export default function RecepcaoPage() {
  const { units, services, priorityTypes, loading, error } = useReceptionCatalog();
  const access = captacaoAccess();

  const walkIn = <WalkInTicketPanel units={units} services={services} priorityTypes={priorityTypes} />;
  const day = <DayAppointments units={units} canManage={access.management} autoPrintTicket arrivalWarning autoFocusSearch />;

  return (
    <CaptacaoShell title="Recepção" subtitle="Check-in dos agendados e senha avulsa" actions={<NowBadge />}>
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-40">
        {/* O check-in usa as rotas da Captação (nível atendimento): quem só tem /recepcao vê apenas a senha avulsa. */}
        {!access.attendance ? (
          <div className="space-y-3">
            {walkIn}
            <p className="text-sm text-slate-700">O check-in dos agendados do dia não está disponível para o seu perfil. Peça ao administrador a permissão de atendimento.</p>
          </div>
        ) : (
          <Tabs defaultValue="avulsa">
            <p id="recepcao-entrada" className="mb-2 text-sm font-bold text-slate-700">O doador tem agendamento ou veio sem agendar (demanda espontânea)?</p>
            <TabsList aria-label="Modo de atendimento" aria-describedby="recepcao-entrada" className="h-auto rounded-full border border-input bg-white p-[3px]">
              <TabsTrigger value="avulsa" className={triggerCls}><Ticket aria-hidden="true" /> Demanda espontânea <span className="hidden font-semibold sm:inline">(atendimento no dia)</span></TabsTrigger>
              <TabsTrigger value="agendados" className={triggerCls}><CalendarCheck aria-hidden="true" /> Agendado <span className="hidden font-semibold sm:inline">(check-in)</span></TabsTrigger>
            </TabsList>
            <TabsContent value="avulsa" className="pt-2">{walkIn}</TabsContent>
            <TabsContent value="agendados" className="pt-2">{day}</TabsContent>
          </Tabs>
        )}
      </AsyncBlock>
    </CaptacaoShell>
  );
}
