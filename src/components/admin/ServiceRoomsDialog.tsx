import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Room, Service } from "@/services/adminService";
import { roomTypeLabel } from "./roomLogic";
import { Segmented } from "./crud/fields";
import { roomsOfService } from "./serviceLogic";

interface ServiceRoomsDialogProps {
  service: Service | null;
  /** Todas as salas (cada uma com os serviços que já atende). */
  rooms: Room[];
  onClose: () => void;
  /** Recebe os ids das salas marcadas; devolve erro em texto (mantém aberto) ou `null`. */
  onSave: (roomIds: number[]) => Promise<string | null>;
}

type Filter = "todas" | "sem" | "marcadas";

/** "Gerenciar salas" do serviço: marque as salas e guichês da unidade onde ele é atendido. */
export const ServiceRoomsDialog: React.FC<ServiceRoomsDialogProps> = ({ service, rooms, onClose, onSave }) => {
  const [checked, setChecked] = useState<number[]>([]);
  const [filter, setFilter] = useState<Filter>("todas");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const serviceId = service?.id;
  useEffect(() => {
    if (serviceId === undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChecked(roomsOfService(rooms, serviceId).map((r) => r.id as number));
    setFilter("todas");
    setError(null);
    // Só ao abrir para outro serviço: atualizações em tempo real da lista de salas não podem desmarcar o que a pessoa escolheu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId]);

  // Só salas da unidade do serviço (impede vínculo entre unidades).
  const unitRooms = rooms.filter((r) => !service?.unit_id || r.unit_id === service.unit_id);
  const others = (room: Room) => ((room.services ?? []) as { id: number; name: string }[]).filter((s) => s.id !== serviceId).map((s) => s.name);
  const shown = unitRooms.filter((r) => filter === "todas" || (filter === "sem" && others(r).length === 0 && !checked.includes(r.id as number)) || (filter === "marcadas" && checked.includes(r.id as number)));

  if (!service) return null;
  const toggle = (id: number) => setChecked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const save = async () => {
    setSaving(true);
    const problem = await onSave(checked);
    setSaving(false);
    if (problem) setError(problem);
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent showCloseButton={false} className="flex min-h-[480px] max-h-[90vh] w-[94vw] flex-col gap-0 rounded-[20px] p-0 sm:max-w-[640px]">
        <div className="flex items-start gap-3 border-b border-slate-100 px-6 py-5">
          <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-xl text-[13px] font-extrabold text-white" style={{ background: service.color || "#2563EB" }}>{service.prefix}</span>
          <div className="flex flex-1 flex-col gap-0.5">
            <DialogTitle className="text-[19px] font-extrabold">Salas do serviço: {service.name}</DialogTitle>
            <DialogDescription className="text-[13px] text-slate-600">Marque as salas e guichês onde este serviço é atendido. O operador só verá este serviço ao entrar numa dessas salas.</DialogDescription>
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} className="flex size-[34px] flex-none items-center justify-center rounded-full bg-background hover:bg-muted"><X className="size-4" aria-hidden="true" /></button>
        </div>
        <div className="flex items-center gap-2 px-6 pt-3.5">
          <Segmented kind="pressed" label="Filtrar salas" value={filter} onChange={setFilter} options={[{ value: "todas", label: "Todos os locais" }, { value: "sem", label: "Sem serviço vinculado" }, { value: "marcadas", label: "Selecionadas" }]} />
          <span className="ml-auto text-[12.5px] font-bold text-[#1D4ED8]">{checked.length} selecionada(s)</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-6 py-3">
          {shown.length === 0 && <p className="rounded-xl border-2 border-dashed border-border p-6 text-center text-sm font-semibold text-slate-500">Nenhuma sala corresponde ao filtro.</p>}
          {shown.map((r) => {
            const on = checked.includes(r.id as number);
            const o = others(r);
            return (
              <button key={r.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(r.id as number)}
                className={cn("flex items-center gap-3 rounded-xl px-3.5 py-3 text-left", on ? "border-2 border-primary bg-[#F5F8FF]" : "border border-border bg-white")}>
                <span aria-hidden="true" className={cn("flex size-[22px] flex-none items-center justify-center rounded-md", on ? "bg-primary" : "border-2 border-slate-400")}>
                  {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>}
                </span>
                <span className="flex flex-1 flex-col gap-0.5"><strong className="text-sm">{r.name}</strong><span className="text-xs text-slate-600">{roomTypeLabel(r.room_type)} · também atende: {o.length ? o.join(", ") : "nenhum outro serviço"}</span></span>
                {r.is_active !== 1 && <span className="rounded-full bg-slate-100 px-[9px] py-[3px] text-[11.5px] font-extrabold text-slate-700">Inativa</span>}
              </button>
            );
          })}
        </div>
        {error && <p role="alert" className="mx-6 mb-2 rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#92400E]">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="h-[42px] rounded-full px-[18px] font-bold">Cancelar</Button>
          <Button type="button" onClick={() => void save()} disabled={saving} className="h-[42px] rounded-full px-5 font-bold">{saving ? "Salvando…" : "Salvar salas"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
