import React from "react";
import { elapsedSince, formatElapsed } from "@/utils/serverTime";
import { RowButton } from "./crud/RowActions";
import { initialsOf, occupantName, occupancyText, sinceTime } from "./roomLogic";
import type { Room } from "@/shared/types";

interface RoomOccupantsProps {
  room: Room;
  nowMs: number;
  serverOffsetMs: number;
  defaultMaxOperators: number;
  onRelease: (operatorId: number, name: string) => void;
  onReleaseAll: () => void;
}

/** Lista "Ocupantes agora" que abre abaixo da linha da sala: quem está nela, desde quando, e o botão Derrubar. */
export const RoomOccupants: React.FC<RoomOccupantsProps> = ({ room, nowMs, serverOffsetMs, defaultMaxOperators, onRelease, onReleaseAll }) => {
  const occupants = room.occupants ?? [];
  return (
    <section aria-label={`Ocupantes de ${room.name}`} className="mx-1.5 mb-2.5 flex flex-col gap-2 rounded-xl border border-border bg-slate-50 px-3.5 py-3">
      <div className="flex items-center gap-2.5">
        <strong className="flex-1 text-[13px]">Ocupantes agora · {occupancyText(room, defaultMaxOperators)}</strong>
        {occupants.length > 1 && <RowButton tone="danger" className="bg-white" onClick={onReleaseAll}>Derrubar todos</RowButton>}
      </div>
      {occupants.length === 0 && <span className="text-[12.5px] text-slate-500">Nenhum operador nesta sala agora.</span>}
      {occupants.map((o) => {
        const name = occupantName(o);
        const since = sinceTime(o.claimed_at);
        const held = elapsedSince(o.claimed_at, nowMs, serverOffsetMs);
        const online = o.connected ?? o.online;
        return (
          <div key={o.operator_id} className="flex items-center gap-2.5 rounded-[10px] border border-slate-100 bg-white px-2.5 py-2">
            <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-full bg-[#EAF1FF] text-xs font-extrabold text-[#1D4ED8]">{initialsOf(name)}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <strong className="truncate text-[13px]">{name}</strong>
              <span className="text-xs text-slate-600">
                {since ? `Na sala desde ${since}` : "Na sala"}{held !== null ? ` · há ${formatElapsed(held)}` : ""}
                {online === undefined ? "" : online ? " · online" : " · offline"}{o.idle ? " · ocioso" : ""}
              </span>
            </span>
            <button type="button" aria-label={`Derrubar ${name}`} onClick={() => onRelease(o.operator_id, name)} className="h-[30px] whitespace-nowrap rounded-full bg-destructive px-3 text-xs font-bold text-white hover:bg-destructive/90">Derrubar</button>
          </div>
        );
      })}
    </section>
  );
};
