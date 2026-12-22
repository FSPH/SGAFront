import { Building2, DoorOpen, HeartPulse, LogIn, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type RoomTone = "livre" | "uso" | "ocup" | "inat";

export interface RoomCardVM {
  id: number;
  name: string;
  badge: string;
  tone: RoomTone;
  services: string;
  /** Linha de apoio: senha em curso ou nomes de quem ocupa. */
  extra: string;
  occupancy: string;
  /** Não pode ser escolhida (inativa, ou cheia para quem não é administrador). */
  blocked: boolean;
  /** Cheia, mas um administrador pode entrar. */
  override: boolean;
}

export interface RoomGroupVM {
  label: string;
  rooms: RoomCardVM[];
}

interface RoomPickerProps {
  units: { id: number; name: string }[];
  services: { id: number; name: string }[];
  unitId: number | null;
  serviceId: number | null;
  onUnit: (id: number | null) => void;
  onService: (id: number | null) => void;
  groups: RoomGroupVM[];
  pickedId: number | null;
  onPick: (id: number) => void;
  isAdmin: boolean;
  onEnter: () => void;
  onEnterAsAdmin: () => void;
}

const TONE: Record<RoomTone, string> = {
  livre: "bg-green-100 text-green-800",
  uso: "bg-amber-100 text-amber-800",
  ocup: "bg-red-100 text-red-800",
  inat: "bg-slate-200 text-slate-700",
};

/** Gatilho do select: alto, arredondado e com foco visível (legível a distância, bom para toque). */
const triggerCls =
  "!h-12 w-full rounded-xl border-slate-200 bg-white px-4 text-[15px] font-semibold text-slate-800 shadow-sm transition-all hover:border-primary/50 hover:bg-slate-50 focus-visible:border-primary focus-visible:ring-primary/25 data-[state=open]:border-primary data-[state=open]:ring-[3px] data-[state=open]:ring-primary/20";
const itemCls = "cursor-pointer rounded-lg py-3 text-[15px] font-semibold focus:bg-accent focus:text-secondary-foreground data-[state=checked]:bg-accent/70 data-[state=checked]:text-secondary-foreground";

function Step({ n, label, done }: { n: number; label: string; done?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 text-sm font-extrabold text-slate-800">
      <span className={cn("flex size-7 items-center justify-center rounded-full text-[13px] transition-colors", done ? "bg-green-600 text-white" : "bg-primary text-primary-foreground")}>{n}</span>
      {label}
    </span>
  );
}

/** Escolha do local de atendimento: passos (unidade, serviço, sala) à esquerda e salas agrupadas por etapa à direita. */
export function RoomPicker({ units, services, unitId, serviceId, onUnit, onService, groups, pickedId, onPick, isAdmin, onEnter, onEnterAsAdmin }: RoomPickerProps) {
  const picked = groups.flatMap((g) => g.rooms).find((r) => r.id === pickedId) ?? null;
  const toId = (v: string) => (v ? Number(v) : null);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold sm:text-[28px]">Onde você vai atender?</h1>
        <p className="text-sm text-muted-foreground">Escolha a unidade, o serviço e a sala. A sala fica reservada para você enquanto estiver ativo.</p>
      </div>

      <div className="flex flex-col items-stretch gap-5 lg:flex-row">
        <aside className="flex w-full flex-none flex-col gap-6 rounded-3xl border border-border bg-card p-6 shadow-sm lg:w-[22rem] lg:self-stretch lg:p-7">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-primary"><DoorOpen className="size-6" aria-hidden="true" /></span>
            <div className="flex flex-col leading-tight">
              <strong className="text-base font-extrabold">Seu local de atendimento</strong>
              <span className="text-xs text-muted-foreground">Siga os 3 passos abaixo</span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <Step n={1} label="Unidade" done={!!unitId} />
            <Select value={unitId ? String(unitId) : ""} onValueChange={(v) => onUnit(toId(v))}>
              <SelectTrigger aria-label="Unidade" className={triggerCls}>
                <span className="flex min-w-0 items-center gap-2.5"><Building2 className="!size-5 text-primary" aria-hidden="true" /><SelectValue placeholder="Escolha a unidade" /></span>
              </SelectTrigger>
              <SelectContent className="rounded-xl p-1">
                {units.map((u) => <SelectItem key={u.id} value={String(u.id)} className={itemCls}>{u.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2.5">
            <Step n={2} label="Serviço" done={!!serviceId} />
            <Select value={serviceId ? String(serviceId) : ""} onValueChange={(v) => onService(toId(v))} disabled={!unitId}>
              <SelectTrigger aria-label="Serviço" className={triggerCls}>
                <span className="flex min-w-0 items-center gap-2.5"><HeartPulse className="!size-5 text-primary" aria-hidden="true" /><SelectValue placeholder="Escolha o serviço" /></span>
              </SelectTrigger>
              <SelectContent className="rounded-xl p-1">
                {services.map((s) => <SelectItem key={s.id} value={String(s.id)} className={itemCls}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2.5">
            <Step n={3} label="Sala escolhida" done={!!picked} />
            <span className={cn("flex min-h-12 items-center gap-2.5 rounded-xl border px-4 text-[15px] font-extrabold transition-colors",
              picked ? "border-primary/30 bg-accent text-secondary-foreground" : "border-dashed border-slate-300 bg-slate-50 text-slate-500")}>
              <DoorOpen className="size-5 shrink-0" aria-hidden="true" />
              {picked ? picked.name : "Nenhuma sala escolhida"}
            </span>
          </div>

          <div className="mt-auto flex flex-col gap-3 pt-2">
            <button type="button" onClick={onEnter} disabled={!picked || picked.override}
              className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-base font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
              <LogIn className="size-5" aria-hidden="true" /> Entrar na sala
            </button>
            {isAdmin && (
              <button type="button" onClick={onEnterAsAdmin} disabled={!picked}
                className="flex h-11 items-center justify-center gap-2 rounded-full border border-input bg-white text-sm font-bold transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                <ShieldCheck className="size-4" aria-hidden="true" /> Entrar como administrador
              </button>
            )}
          </div>
        </aside>

        <section aria-label="Salas" className="flex min-w-0 flex-1 flex-col gap-4">
          {!serviceId && <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">Escolha a unidade e o serviço para ver as salas.</p>}
          {serviceId && groups.every((g) => g.rooms.length === 0) && (
            <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">Nenhuma sala configurada para este serviço.</p>
          )}
          {serviceId && groups.filter((g) => g.rooms.length > 0).map((g, gi) => (
            <div key={`${g.label}-${gi}`} className="flex flex-col gap-2.5">
              {g.label && <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">{g.label}</span>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.rooms.map((r) => {
                  const on = r.id === pickedId;
                  return (
                    <button key={r.id} type="button" aria-pressed={on} disabled={r.blocked} onClick={() => onPick(r.id)}
                      className={cn(
                        "flex flex-col gap-2 rounded-[14px] p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                        on ? "border-2 border-primary bg-accent/60" : "border border-border bg-card hover:border-primary/40",
                      )}>
                      <span className="flex items-center justify-between gap-2">
                        <strong className="text-[15px]">{r.name}</strong>
                        <span className={cn("whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold", TONE[r.tone])}>{r.badge}</span>
                      </span>
                      <span className="text-[12.5px] text-muted-foreground">{r.services}</span>
                      <span className="flex items-center justify-between text-[12.5px] text-slate-700">
                        <span className="truncate pr-2">{r.override ? "Só administrador" : r.extra}</span>
                        <strong className="whitespace-nowrap">{r.occupancy} operadores</strong>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
