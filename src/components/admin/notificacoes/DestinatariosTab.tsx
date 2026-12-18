import React, { useCallback, useState } from "react";
import { Trash2, UserPlus, Users, FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAlert } from "@/hooks/useAlert";
import { notificacoesInternasService } from "@/services/notificacoesInternasService";
import { Card, EmptyState, ErrorState, FormField, LoadingRows, Pager, btnCls, errCls, helpCls, labelCls } from "./shared";
import { ImportCsvDialog } from "./ImportCsvDialog";
import { NomeCell } from "./NomeCell";
import { notifErrorMessage, parseRecipientEntries, sourceLabel, summaryText } from "./notificacoesLogic";
import { useRemote } from "./useRemote";

const PAGE_SIZE = 20;

export const DestinatariosTab: React.FC = () => {
  const [page, setPage] = useState(1);
  const load = useCallback(() => notificacoesInternasService.listRecipients(page, PAGE_SIZE), [page]);
  const list = useRemote(load);
  const { showAlert, confirm, alertModal } = useAlert();
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [onlyAdmins, setOnlyAdmins] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);

  const act = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await fn() });
      list.reload();
    } catch (e) {
      setMessage({ ok: false, text: notifErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    const entries = parseRecipientEntries(raw);
    if (entries.length === 0) { setMessage({ ok: false, text: "Digite ao menos um e-mail." }); return; }
    void act(async () => {
      const r = await notificacoesInternasService.addRecipients(entries);
      setRaw("");
      return summaryText(r);
    });
  };

  const toggleOptOut = async (id: number, optOut: boolean) => {
    try {
      await notificacoesInternasService.updateRecipient(id, { optOut });
      list.reload();
    } catch (e) {
      showAlert({ title: "Erro ao atualizar", description: notifErrorMessage(e), type: "error" });
    }
  };

  const saveNome = async (id: number, nome: string) => {
    try {
      await notificacoesInternasService.updateRecipient(id, { nome });
      list.reload();
    } catch (e) {
      showAlert({ title: "Erro ao salvar o nome", description: notifErrorMessage(e), type: "error" });
      throw e;
    }
  };

  const remove = (id: number, email: string) =>
    confirm("Remover destinatário", `Remover ${email} da lista de avisos?`, () => {
      void act(async () => { await notificacoesInternasService.removeRecipient(id); return "Destinatário removido."; });
    }, "Sim, remover");

  const data = list.data;
  return (
    <div className="flex flex-col gap-4">
      <Card title="Adicionar destinatários" description="Funcionários internos que recebem o alerta de estoque crítico.">
        <FormField id="notif-emails" label="E-mails e nomes" hint="Um por linha, com o nome depois do e-mail: ana@hospital.org, Ana Souza. O nome é opcional: quem tem nome recebe o e-mail começando com “Olá, Ana Souza!”.">
          {(aria) => <Textarea {...aria} rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={"ana@hospital.org, Ana Souza\nbruno@hospital.org, Bruno Lima"} />}
        </FormField>
        <div className="flex flex-wrap items-center gap-3">
          <Button className={btnCls} onClick={add} disabled={busy}><UserPlus /> Adicionar</Button>
          <Button className={btnCls} variant="outline" onClick={() => setCsvOpen(true)} disabled={busy}><FileUp /> Importar CSV</Button>
          <Button className={btnCls} variant="outline" onClick={() => void act(async () => summaryText(await notificacoesInternasService.importUsers(onlyAdmins)))} disabled={busy}><Users /> Importar usuários do sistema</Button>
          <label className={`${labelCls} flex items-center gap-2`}>
            <Switch size="sm" checked={onlyAdmins} onCheckedChange={setOnlyAdmins} aria-label="Importar somente administradores" /> Somente administradores
          </label>
        </div>
        {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-[13px] font-bold text-green-700" : errCls}>{message.text}</p>}
      </Card>
      <Card title="Destinatários cadastrados">
        {list.loading && !data ? <LoadingRows /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : !data || data.items.length === 0 ? (
          <EmptyState>Nenhum destinatário cadastrado ainda.</EmptyState>
        ) : (
          <>
            <Table>
              <TableHeader><TableRow><TableHead>E-mail</TableHead><TableHead>Nome</TableHead><TableHead>Origem</TableHead><TableHead>Descadastrado</TableHead><TableHead className="w-12"><span className="sr-only">Ações</span></TableHead></TableRow></TableHeader>
              <TableBody>
                {data.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap font-semibold">{r.email}</TableCell>
                    <TableCell><NomeCell nome={r.nome} label={r.email} onSave={(n) => saveNome(r.id, n)} /></TableCell>
                    <TableCell className="whitespace-nowrap">{sourceLabel(r.source)}</TableCell>
                    <TableCell><Switch size="sm" checked={r.optOut} onCheckedChange={(v) => void toggleOptOut(r.id, v)} aria-label={`Descadastrado: ${r.email}`} /></TableCell>
                    <TableCell><Button variant="ghost" size="icon-sm" aria-label={`Remover ${r.email}`} onClick={() => remove(r.id, r.email)}><Trash2 /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
        <p className={helpCls}>Descadastrados permanecem na lista mas não recebem avisos.</p>
      </Card>
      <ImportCsvDialog open={csvOpen} onOpenChange={setCsvOpen} onImported={(n) => { setMessage({ ok: true, text: `${n} e-mail(s) importado(s) do CSV.` }); list.reload(); }} />
      {alertModal}
    </div>
  );
};
