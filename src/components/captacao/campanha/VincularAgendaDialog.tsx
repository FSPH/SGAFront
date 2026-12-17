import React, { useCallback, useEffect, useState } from "react";
import { Link2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { captacaoService } from "@/services/captacaoService";
import type { Agenda } from "@/shared/captacao";
import type { CampaignDto } from "@/shared/captacaoCampanha";
import { AgendaStatusBadge } from "../AgendaStatusBadge";
import { errorMessage } from "../captacaoLogic";
import { LINK_WARNING, agendaLinkError, eligibleAgendas, linkErrorNeedsReload, linkNeedsWarning } from "./campanhaAgendaLink";

interface VincularAgendaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campanha: Pick<CampaignDto, "id" | "name" | "unitId" | "serviceId" | "timezone" | "effectiveStatus">;
  /** Vínculo feito (ou estado desatualizado detectado): o pai recarrega a campanha. */
  onChanged: (linked?: Agenda) => void;
}

/** Escolhe uma agenda comum elegível (sem campanha, mesma unidade/serviço/fuso) e a vincula, com aviso quando ficará invisível. */
export const VincularAgendaDialog: React.FC<VincularAgendaDialogProps> = ({ open, onOpenChange, campanha, onChanged }) => {
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { id: campanhaId, unitId, serviceId, timezone, effectiveStatus } = campanha;

  const loadAgendas = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await captacaoService.listAgendas({ unitId, serviceId, semCampanha: true });
      setAgendas(eligibleAgendas(rows, { unitId, serviceId, timezone, effectiveStatus }));
    } catch (e) {
      setLoadError(errorMessage(e, "Não foi possível carregar as agendas."));
    } finally {
      setLoading(false);
    }
  }, [unitId, serviceId, timezone, effectiveStatus]);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia o estado e busca ao abrir (padrão do projeto)
    setSelectedId(null); setConfirming(false); setError(null);
    void loadAgendas();
  }, [open, loadAgendas]);

  const selected = agendas.find((a) => a.id === selectedId) ?? null;
  const needsWarning = selected ? linkNeedsWarning(selected, { effectiveStatus }) : false;

  const link = async () => {
    if (!selected) return;
    if (needsWarning && !confirming) { setConfirming(true); return; }
    setSaving(true);
    setError(null);
    try {
      const res = await captacaoService.linkCampanhaAgenda(campanhaId, selected.id);
      onOpenChange(false);
      onChanged(res.agenda);
    } catch (e) {
      setError(agendaLinkError(e));
      setConfirming(false);
      if (linkErrorNeedsReload(e)) { setSelectedId(null); void loadAgendas(); onChanged(); }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-[760px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
        <DialogHeader>
          <DialogTitle className="font-black text-slate-800">Vincular agenda existente</DialogTitle>
          <DialogDescription>
            Escolha uma agenda sem campanha, da mesma unidade, serviço e fuso de &quot;{campanha.name}&quot;.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Carregando agendas...</p>
        ) : loadError ? (
          <div role="alert" className="space-y-2 text-sm text-red-700">
            <p>{loadError}</p>
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void loadAgendas()}>Tentar de novo</Button>
          </div>
        ) : agendas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-600">
            Nenhuma agenda elegível. Só aparecem agendas que não pertencem a nenhuma campanha e têm a mesma unidade, serviço e fuso desta campanha.
            Para trocar uma agenda de campanha, desvincule-a da atual primeiro.
          </div>
        ) : (
          <fieldset className="space-y-2" disabled={saving}>
            <legend className="text-sm font-bold text-slate-700 mb-1">Agendas disponíveis</legend>
            {agendas.map((a) => (
              <label key={a.id} className={`flex items-center gap-3 rounded-xl border p-3 min-h-[44px] cursor-pointer focus-within:ring-2 focus-within:ring-blue-500 ${selectedId === a.id ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white/80"}`}>
                <input type="radio" name="agenda-vincular" className="h-4 w-4 shrink-0" checked={selectedId === a.id}
                  onChange={() => { setSelectedId(a.id); setConfirming(false); setError(null); }} aria-label={`Vincular agenda ${a.name}`} />
                <span className="min-w-0 flex-1">
                  <span className="block font-black text-sm text-slate-800 break-words">{a.name}</span>
                  <span className="block text-xs font-mono text-slate-600 truncate">/{a.slug}</span>
                </span>
                <AgendaStatusBadge status={a.status} />
              </label>
            ))}
          </fieldset>
        )}

        {confirming && selected && (
          <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-bold">Confirmar vínculo de &quot;{selected.name}&quot;?</p>
            <p>{LINK_WARNING}</p>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        <DialogFooter>
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={saving} onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="button" className="min-h-[44px] sm:min-h-9" disabled={!selected || saving} onClick={() => void link()}>
            {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />}
            {confirming ? "Confirmar e vincular" : "Vincular"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
