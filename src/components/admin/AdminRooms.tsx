import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, DoorOpen, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useAlert } from "@/hooks/useAlert";
import { getOccupiedCount } from "@/hooks/roomEvents";
import { adminService, type Room, type Unit, type Workflow } from "@/services/adminService";
import { cn } from "@/lib/utils";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { usePendingAction } from "@/hooks/usePendingAction";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListSkeleton } from "./crud/ListSkeleton";
import { ListTable, type Column } from "./crud/ListTable";
import { RowActions, RowButton } from "./crud/RowActions";
import { ActiveChip } from "./crud/StatusChip";
import { RoomForm } from "./RoomForm";
import { RoomOccupants } from "./RoomOccupants";
import { occupancyText, occupantsButtonLabel, roomTypeLabel } from "./roomLogic";

interface AdminRoomsProps {
  rooms: Room[];
  units: Unit[];
  workflows?: Workflow[];
  onRefresh: () => void;
  /** Primeira carga em andamento: mostra skeleton em vez do estado vazio. */
  loading?: boolean;
  /** Padrão global de operadores por sala. */
  defaultMaxOperators?: number;
  /** Relógio local - relógio do servidor (ms), para o tempo na sala. */
  serverOffsetMs?: number;
}

type Panel = { room: Room | null; session: number } | null;
type Confirm = { kind: "one"; room: Room; operatorId: number; name: string } | { kind: "all"; room: Room } | { kind: "delete"; room: Room } | null;

const pill = "h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold";

/** Salas e guichês: tabela com ocupantes ao vivo (Derrubar), painel lateral de edição, ativar/desativar e excluir. */
export const AdminRooms: React.FC<AdminRoomsProps> = ({ rooms, units, workflows, loading = false, onRefresh, defaultMaxOperators = 1, serverOffsetMs = 0 }) => {
  const [panel, setPanel] = useState<Panel>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [filterService, setFilterService] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { showAlert, alertModal } = useAlert();
  const { pending, track } = usePendingAction();

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 10000);
    return () => clearInterval(t);
  }, []);

  const open = (room: Room | null) => { setSession((n) => n + 1); setNotice(null); setPanel({ room, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });

  const services = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of rooms) for (const s of (r.services ?? []) as { id: number; name: string }[]) map.set(s.id, s.name);
    return [...map].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [rooms]);
  const shown = useMemo(() => rooms.filter((r) => !filterService || ((r.services ?? []) as { id: number }[]).some((s) => s.id === filterService)), [rooms, filterService]);

  const toggle = async (r: Room) => {
    if (r.id === undefined) return;
    try {
      await track(() => adminService.toggleRoom(r.id as number));
      setNotice(r.is_active === 1 ? `A sala ${r.name} foi desativada.` : `A sala ${r.name} foi ativada.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const run = async () => {
    const c = confirm;
    setConfirm(null);
    if (!c || c.room.id === undefined) return;
    try {
      if (c.kind === "delete") {
        await track(() => adminService.deleteRoom(c.room.id as number));
        if (panel?.room?.id === c.room.id) setPanel(null);
        setNotice(`A sala ${c.room.name} foi excluída.`);
      } else {
        await track(() => adminService.releaseRoomOccupant(c.room.id as number, c.kind === "one" ? c.operatorId : undefined));
        setNotice(c.kind === "one" ? `${c.name} foi removido(a) da sala ${c.room.name}.` : `Todos os operadores foram removidos da sala ${c.room.name}.`);
      }
      onRefresh();
    } catch (e) { failed(e); }
  };

  const columns: Column<Room>[] = [
    {
      key: "name", header: "Sala", width: "minmax(0,1.1fr)",
      render: (r) => (
        <span className="flex flex-col gap-0.5">
          <button type="button" onClick={() => open(r)} aria-label={`Abrir sala ${r.name}`} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline">{r.name}</button>
          {r.can_finalize === 1 && <span className="text-[11px] font-extrabold uppercase text-[#1D4ED8]">Finaliza geral</span>}
        </span>
      ),
    },
    { key: "type", header: "Tipo", width: "minmax(0,0.8fr)", render: (r) => <span className="text-slate-700">{roomTypeLabel(r.room_type)}</span> },
    {
      key: "services", header: "Serviços", width: "minmax(0,1.4fr)", hideWhenPanel: true,
      render: (r) => {
        const names = ((r.services ?? []) as { name: string }[]).map((s) => s.name);
        return names.length ? <span className="truncate text-slate-700" title={names.join(", ")}>{names.join(", ")}</span> : <span className="font-bold text-red-700">Sem serviço</span>;
      },
    },
    {
      key: "occupancy", header: "Ocupantes", width: "minmax(0,0.9fr)",
      render: (r) => {
        const n = getOccupiedCount(r);
        const over = n > (r.max_operators ?? defaultMaxOperators);
        return <span role={over ? "status" : undefined} className={cn("text-[12.5px] font-bold", n === 0 ? "text-slate-500" : over ? "text-red-700" : "text-foreground")}>{occupancyText(r, defaultMaxOperators)}{over ? " (acima do limite)" : ""}</span>;
      },
    },
    { key: "status", header: "Situação", width: "minmax(0,0.7fr)", render: (r) => <ActiveChip active={r.is_active === 1} /> },
    {
      key: "actions", header: "Ações", width: "400px", align: "center",
      render: (r) => {
        const n = getOccupiedCount(r);
        const on = expanded === r.id;
        return (
          <RowActions
            subject={`sala ${r.name}`} disabled={pending} onEdit={() => open(r)} active={r.is_active === 1} onToggle={() => void toggle(r)} onDelete={() => setConfirm({ kind: "delete", room: r })}
            before={
              <RowButton tone="neutral" aria-expanded={on} aria-label={`${occupantsButtonLabel(n)} da sala ${r.name}`} onClick={() => setExpanded(on ? null : (r.id ?? null))}
                className={cn("gap-1 pl-3 pr-2.5", on && "border-foreground bg-foreground text-white hover:bg-foreground/90")}>
                {occupantsButtonLabel(n)}<ChevronDown className={cn("size-3", on && "rotate-180")} aria-hidden="true" />
              </RowButton>
            }
          />
        );
      },
    },
  ];

  const confirmCopy = (() => {
    if (!confirm) return null;
    const sala = confirm.room.name;
    if (confirm.kind === "one") return { title: `Derrubar ${confirm.name}?`, body: `O operador será desconectado da sala ${sala}. Se estiver atendendo, a senha volta para a fila da etapa.`, label: "Derrubar" };
    if (confirm.kind === "all") return { title: "Derrubar todos os ocupantes?", body: `Os ${confirm.room.occupants?.length ?? 0} operadores serão desconectados da sala ${sala}. Senhas em atendimento voltam para a fila da etapa.`, label: "Derrubar todos" };
    return { title: "Excluir sala?", body: `A sala ${sala} será excluída. Só é possível excluir salas sem histórico de atendimentos. Se ela já foi usada, use Desativar.`, label: "Excluir sala" };
  })();

  return (
    <AppShell
      title="Salas e guichês"
      subtitle="Locais de atendimento, quem está em cada um e quais serviços atendem."
      actions={<Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Nova sala</Button>}
    >
      <section aria-label="Filtros" className="flex items-center gap-2.5">
        <select aria-label="Filtrar por serviço" className={pill} value={filterService ?? ""} onChange={(e) => setFilterService(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Todos os serviços</option>
          {services.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </section>
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {loading ? <ListSkeleton label="salas" /> : shown.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><DoorOpen className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhuma sala encontrada</h2>
              <p className="mb-6 text-sm text-slate-600">{filterService ? "Nenhuma sala atende o serviço escolhido." : "Cadastre a primeira sala ou guichê."}</p>
              <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar sala</Button>
            </div>
          ) : (
            <ListTable
              label="Salas e guichês" rows={shown} rowKey={(r) => r.id ?? r.name} columns={columns} panelOpen={panel !== null} selectedKey={panel?.room?.id ?? null} dimmed={(r) => r.is_active !== 1}
              onRowClick={(r) => open(r)}
              expanded={(r) => (expanded === r.id ? (
                <RoomOccupants room={r} nowMs={nowMs} serverOffsetMs={serverOffsetMs} defaultMaxOperators={defaultMaxOperators}
                  onRelease={(operatorId, name) => setConfirm({ kind: "one", room: r, operatorId, name })} onReleaseAll={() => setConfirm({ kind: "all", room: r })} />
              ) : null)}
            />
          )}
        </div>
        {panel && (
          <AsidePanel title={panel.room ? "Editar sala" : "Nova sala"} subtitle="Configure o local de atendimento e os serviços que ele atende." widthClass="lg:w-[400px]" onClose={() => setPanel(null)}>
            <RoomForm key={panel.session} room={panel.room} units={units} workflows={workflows} defaultMaxOperators={defaultMaxOperators} onCancel={() => setPanel(null)} onSaved={() => { setNotice("Sala salva."); setPanel(null); onRefresh(); }} />
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog open={confirm !== null} title={confirmCopy?.title ?? ""} confirmLabel={confirmCopy?.label ?? ""} onClose={() => setConfirm(null)} onConfirm={() => void run()}
        alternative={confirm?.kind === "delete" && confirm.room.is_active === 1 ? { label: "Desativar em vez disso", onClick: () => { const r = confirm.room; setConfirm(null); void toggle(r); } } : undefined}>
        {confirmCopy?.body}
      </ConfirmDialog>
      {alertModal}
    </AppShell>
  );
};
