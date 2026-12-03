import { cn } from "@/lib/utils";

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

const selectCls = "h-11 w-full rounded-xl border border-input bg-white px-3.5 text-sm text-foreground disabled:opacity-50";

function Step({ n, label }: { n: number; label: string }) {
  return (
    <span className="flex items-center gap-2 text-[13px] font-extrabold">
      <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{n}</span>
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

      <div className="flex flex-col items-start gap-4 lg:flex-row">
        <aside className="flex w-full flex-none flex-col gap-4 rounded-2xl border border-border bg-card p-5 lg:w-80">
          <div className="flex flex-col gap-2">
            <Step n={1} label="Unidade" />
            <select aria-label="Unidade" className={selectCls} value={unitId ?? ""} onChange={(e) => onUnit(toId(e.target.value))}>
              <option value="">Escolha a unidade</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Step n={2} label="Serviço" />
            <select aria-label="Serviço" className={selectCls} disabled={!unitId} value={serviceId ?? ""} onChange={(e) => onService(toId(e.target.value))}>
              <option value="">Escolha o serviço</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Step n={3} label="Sala escolhida" />
            <span className="flex h-11 items-center rounded-xl bg-accent px-3.5 text-sm font-extrabold text-secondary-foreground">
              {picked ? picked.name : "Nenhuma sala escolhida"}
            </span>
          </div>
          <button type="button" onClick={onEnter} disabled={!picked || picked.override}
            className="h-11 rounded-full bg-primary text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
            Entrar na sala
          </button>
          {isAdmin && (
            <button type="button" onClick={onEnterAsAdmin} disabled={!picked}
              className="h-10 rounded-full border border-input bg-white text-[13px] font-bold transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
              Entrar como administrador
            </button>
          )}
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
