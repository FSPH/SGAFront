import type { ReactNode } from "react";
import { BookOpen, Wifi, WifiOff } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";

interface OperatorTopbarProps {
  roomName: string;
  /** Ex.: "Doação de sangue · HEMOSE". */
  context: string;
  connected: boolean;
  notice?: ReactNode;
  onChangeRoom: () => void;
}

const pillBtn = "flex h-10 items-center rounded-full border border-input bg-white px-4 text-[13px] font-bold text-foreground transition-colors hover:bg-muted";

/** Cabeçalho do Atendimento: sala, contexto, status da conexão, Guia rápido e Trocar local. */
export function OperatorTopbar({ roomName, context, connected, notice, onChangeRoom }: OperatorTopbarProps) {
  return (
    <div className="flex flex-wrap items-end gap-2.5">
      <div className="mr-auto flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold sm:text-[28px]">{roomName}</h1>
          <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase", connected ? "bg-green-100 text-green-800" : "animate-pulse bg-red-100 text-red-800")}>
            {connected ? <Wifi className="size-3" aria-hidden="true" /> : <WifiOff className="size-3" aria-hidden="true" />}
            {connected ? "Conectado" : "Offline"}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">{context} · você chama as senhas desta sala, na ordem definida pelo fluxo e pelas prioridades</p>
        {notice}
      </div>

      <Dialog>
        <DialogTrigger asChild><button type="button" className={pillBtn}>Guia rápido</button></DialogTrigger>
        <DialogContent className="max-h-[80vh] max-w-[920px] overflow-y-auto">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2 text-xl font-extrabold"><BookOpen className="size-5 text-primary" aria-hidden="true" /> Guia rápido do operador</DialogTitle>
            <DialogDescription>Como usar o painel de atendimento.</DialogDescription>
          </DialogHeader>
          <ol className="flex flex-col gap-3 text-sm text-slate-700">
            <li><strong>Chamar próximo:</strong> chama a senha mais prioritária da fila. Para chamar outra, use o megafone e informe o motivo.</li>
            <li><strong>Iniciar, Pausar, Retomar:</strong> controlam o tempo do atendimento. Ao retomar, informe o motivo da pausa.</li>
            <li><strong>Rechamar:</strong> mostra a senha de novo no painel de TV. <strong>Ausente:</strong> a pessoa não apareceu.</li>
            <li><strong>Encaminhar atendimento:</strong> envia a senha para a próxima etapa ou finaliza com um motivo.</li>
            <li><strong>Atalhos:</strong> Ctrl+N chama o próximo, Ctrl+I inicia, Ctrl+F encaminha.</li>
          </ol>
        </DialogContent>
      </Dialog>
      <button type="button" onClick={onChangeRoom} className={pillBtn}>Trocar local</button>
    </div>
  );
}

interface OperatorKpisProps {
  waiting: number;
  priority: number;
  mine: number;
  avg: string;
  absent: number;
}

/** Cinco indicadores do operador; "Ausentes" ganha destaque de alerta quando houver. */
export function OperatorKpis({ waiting, priority, mine, avg, absent }: OperatorKpisProps) {
  return (
    <section aria-label="Indicadores do atendimento" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <StatCard label="Em espera" value={waiting} />
      <StatCard label="Prioritários" value={priority} />
      <StatCard label="Meus atendimentos" value={mine} />
      <StatCard label="Tempo médio" value={avg} />
      <StatCard label="Ausentes" value={absent} alert={absent > 0} />
    </section>
  );
}
