import React, { useCallback, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { HISTORY_STATUSES, type HistoryStatus, type NotifChannel } from "@/shared/notificacoesInternas";
import { Card, EmptyState, ErrorState, LoadingRows, Pager, btnCls, errCls, labelCls } from "./shared";
import { channelApi } from "./channels";
import { STATUS_LABEL, notifErrorMessage } from "./notificacoesLogic";
import { useRemote } from "./useRemote";

const PAGE_SIZE = 20;
const STATUS_VARIANT: Record<HistoryStatus, "default" | "secondary" | "destructive" | "outline"> = {
  PENDING: "outline", SENDING: "secondary", SENT: "default", FAILED: "destructive",
};

export const HistoricoTab: React.FC<{ channel?: NotifChannel }> = ({ channel = "email" }) => {
  const api = channelApi(channel);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<HistoryStatus | "">("");
  const load = useCallback(() => api.listHistory(page, PAGE_SIZE, status || undefined), [api, page, status]);
  const list = useRemote(load);
  const [resendingId, setResendingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resend = async (id: number) => {
    setResendingId(id);
    setError(null);
    try {
      await api.resend(id);
      list.reload();
    } catch (e) {
      setError(notifErrorMessage(e, "Não foi possível reenviar.", channel));
    } finally {
      setResendingId(null);
    }
  };

  const data = list.data;
  return (
    <Card title="Histórico de envios" description={`${channel === "whatsapp" ? "Mensagens enviadas" : "E-mails enviados"} e na fila. Os destinatários aparecem mascarados.`}>
      <div className="flex items-center gap-2">
        <label htmlFor="notif-status" className={labelCls}>Status</label>
        <select id="notif-status" value={status} onChange={(e) => { setStatus(e.target.value as HistoryStatus | ""); setPage(1); }} className="h-10 rounded-[10px] border border-input bg-white px-3 text-sm">
          <option value="">Todos</option>
          {HISTORY_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>
      {error && <p role="alert" className={errCls}>{error}</p>}
      {list.loading && !data ? <LoadingRows /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : !data || data.items.length === 0 ? (
        <EmptyState>Nenhum envio encontrado.</EmptyState>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Destinatário</TableHead><TableHead>Status</TableHead><TableHead>Tentativas</TableHead><TableHead>Erro</TableHead>
                <TableHead>Criado em</TableHead><TableHead>Enviado em</TableHead><TableHead>Próxima tentativa</TableHead><TableHead><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="whitespace-nowrap font-semibold">{h.to}</TableCell>
                  <TableCell><Badge variant={STATUS_VARIANT[h.status]}>{STATUS_LABEL[h.status]}</Badge></TableCell>
                  <TableCell className="tabular-nums">{h.attempts}</TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-[13px]">{h.lastError ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateTime(h.createdAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateTime(h.sentAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateTime(h.nextAttemptAt)}</TableCell>
                  <TableCell>
                    {h.status === "FAILED" && (
                      <Button variant="outline" size="sm" className="rounded-[10px]" disabled={resendingId === h.id} onClick={() => void resend(h.id)} aria-label={`Reenviar para ${h.to}`}>
                        <RotateCw /> Reenviar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
        </>
      )}
      <div><Button variant="ghost" className={btnCls} onClick={list.reload}>Atualizar</Button></div>
    </Card>
  );
};
