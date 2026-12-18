import React, { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { formatDateTime } from "@/lib/format";
import { captacaoService } from "@/services/captacaoService";
import { type Agenda, type PersonSearchInput, type PersonSearchResult } from "@/shared/captacao";
import { AppointmentDetailDialog, StatusCell } from "./AppointmentsPanel";
import { apiFields, errorMessage, personSearchError, toPersonSearchInput, type PersonSearchMode } from "./captacaoLogic";
import { errorCls, formLabelCls, hintCls } from "./fieldStyles";

type Mode = PersonSearchMode;

const FALLBACK_TZ = "America/Sao_Paulo";

interface PersonSearchDialogProps {
  open: boolean;
  /** Agendas conhecidas, só para exibir horários no fuso de cada uma. */
  agendas: Agenda[];
  onClose: () => void;
}

/**
 * Busca por titular em TODAS as agendas (pedido de acesso/eliminação, LGPD). O termo vai no corpo do
 * POST (nunca na URL) e é descartado ao fechar; a busca é auditada no back sem o termo.
 */
export const PersonSearchDialog: React.FC<PersonSearchDialogProps> = ({ open, agendas, onClose }) => {
  const [mode, setMode] = useState<Mode>("cpf");
  const [term, setTerm] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState<PersonSearchInput | null>(null);
  const [result, setResult] = useState<PersonSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  /** Número da busca vigente: resposta de busca anterior (ou chegada depois de fechar) é descartada. */
  const reqId = useRef(0);

  // Ao fechar, descarta termo e resultados (dado pessoal não fica em memória da tela) e invalida a busca em curso.
  useEffect(() => {
    if (open) return;
    reqId.current++;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- limpeza ao fechar
    setTerm("");
    setFieldError(null);
    setLastQuery(null);
    setResult(null);
    setError(null);
    setLoading(false);
    setDetailId(null);
  }, [open]);

  const tzOf = (agendaId: number) => agendas.find((a) => a.id === agendaId)?.timezone ?? FALLBACK_TZ;

  const run = async (q: PersonSearchInput) => {
    const req = ++reqId.current;
    const current = () => req === reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await captacaoService.searchByPerson(q);
      if (current()) setResult(res);
    } catch (e) {
      if (!current()) return;
      const fields = apiFields(e);
      const msg = fields.cpf ?? fields.email ?? fields._;
      if (msg) setFieldError(msg);
      setResult(null);
      setError(msg ? null : errorMessage(e, "Não foi possível buscar."));
    } finally {
      if (current()) setLoading(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = personSearchError(mode, term);
    setFieldError(err);
    if (err) {
      document.getElementById("ps-term")?.focus();
      return;
    }
    const q = toPersonSearchInput(mode, term);
    setLastQuery(q);
    void run(q);
  };

  const items = result?.items ?? [];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-[920px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-4 custom-scrollbar">
        <DialogHeader>
          <DialogTitle className="font-black text-slate-800">Buscar agendamentos de um titular</DialogTitle>
          <DialogDescription>
            Para atender pedidos de acesso ou eliminação de dados. Busca em todas as agendas; a consulta é registrada na auditoria.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="space-y-3">
          <RadioGroup aria-label="Buscar por" value={mode} className="flex flex-wrap gap-4"
            onValueChange={(v) => { reqId.current++; setMode(v as Mode); setTerm(""); setFieldError(null); setResult(null); setError(null); setLoading(false); setLastQuery(null); }}>
            {([["cpf", "CPF"], ["email", "E-mail"]] as const).map(([value, label]) => (
              <span key={value} className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
                <RadioGroupItem value={value} id={`ps-mode-${value}`} />
                <Label htmlFor={`ps-mode-${value}`} className="text-sm text-slate-700 font-medium">{label}</Label>
              </span>
            ))}
          </RadioGroup>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[220px] space-y-1.5">
              <Label htmlFor="ps-term" className={formLabelCls}>{mode === "cpf" ? "CPF do titular" : "E-mail do titular"}</Label>
              <Input id="ps-term" value={term} autoComplete="off" spellCheck={false}
                inputMode={mode === "cpf" ? "numeric" : "email"} type={mode === "cpf" ? "text" : "email"}
                placeholder={mode === "cpf" ? "000.000.000-00" : "nome@exemplo.com"} maxLength={mode === "cpf" ? 14 : 254}
                aria-invalid={!!fieldError || undefined} aria-describedby={fieldError ? "ps-term-err" : "ps-term-hint"}
                className={`h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold ${fieldError ? "border-red-500" : ""}`}
                onChange={(e) => { setTerm(e.target.value); if (fieldError) setFieldError(null); }} />
            </div>
            <Button type="submit" disabled={loading} className="min-h-[44px]">
              <Search aria-hidden="true" /> {loading ? "Buscando…" : "Buscar"}
            </Button>
          </div>
          {fieldError
            ? <p id="ps-term-err" className={errorCls}>{fieldError}</p>
            : <p id="ps-term-hint" className={hintCls}>O termo não é guardado: é descartado ao fechar esta janela.</p>}
        </form>

        {(result || loading || error) && (
          <AsyncBlock loading={loading} error={error} onRetry={lastQuery ? () => void run(lastQuery) : undefined} skeletonClassName="h-32"
            empty={!!result && items.length === 0} emptyText="Nenhum agendamento encontrado para este titular. Agendamentos já anonimizados não aparecem.">
            <div aria-live="polite" className="space-y-2">
              <p className="text-xs text-slate-600">
                {items.length} agendamento(s) encontrado(s)
                {result && items.length >= result.limit ? ` · exibindo os ${result.limit} mais recentes` : ""}.
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agenda</TableHead>
                    <TableHead>Horário</TableHead>
                    <TableHead>Doador</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead><span className="sr-only">Ações</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <p className="font-bold text-slate-800 truncate max-w-[200px]">{a.agenda.name}</p>
                        <p className="text-xs font-mono text-slate-600 truncate max-w-[200px]">/{a.agenda.slug}</p>
                      </TableCell>
                      <TableCell className="tabular-nums">{formatDateTime(a.slotStart, tzOf(a.agendaId))}</TableCell>
                      <TableCell>
                        <p className="font-bold text-slate-800 truncate max-w-[200px]">{a.donorName ?? "—"}</p>
                        <p className="text-xs text-slate-600 truncate max-w-[200px]">{a.donorEmail ?? ""}</p>
                      </TableCell>
                      <TableCell><StatusCell item={a} timezone={tzOf(a.agendaId)} /></TableCell>
                      <TableCell className="text-right">
                        <Button type="button" variant="outline" size="sm" onClick={() => setDetailId(a.id)}
                          aria-label={`Detalhes do agendamento de ${formatDateTime(a.slotStart, tzOf(a.agendaId))} em ${a.agenda.name}`}>
                          Detalhes
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </AsyncBlock>
        )}

        <AppointmentDetailDialog
          id={detailId}
          timezone={detailId != null ? tzOf(items.find((i) => i.id === detailId)?.agendaId ?? -1) : FALLBACK_TZ}
          onClose={() => setDetailId(null)}
          onChanged={() => { if (lastQuery) void run(lastQuery); }}
        />
      </DialogContent>
    </Dialog>
  );
};
