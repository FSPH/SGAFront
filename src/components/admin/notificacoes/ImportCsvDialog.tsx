import React, { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NOTIF_LIMITS, type CsvImportResult, type NotifChannel } from "@/shared/notificacoesInternas";
import { btnCls, errCls, helpCls } from "./shared";
import { channelApi } from "./channels";
import { isXlsx, xlsxToCsv } from "./planilha";
import { CSV_REASON_TEXT, csvTooBig, notifErrorMessage } from "./notificacoesLogic";

interface Props {
  channel?: NotifChannel;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Chamado após confirmar a importação (para recarregar a lista). */
  onImported: (accepted: number) => void;
}

const PreviewSummary: React.FC<{ r: CsvImportResult; whatsapp: boolean }> = ({ r, whatsapp }) => (
  <div data-testid="csv-preview" className="flex flex-col gap-2 rounded-xl bg-slate-50 p-4 text-[13px]">
    <p className="font-bold">{r.totalLines} linha(s) analisada(s)</p>
    <ul className="list-disc pl-5">
      <li>{r.accepted} {whatsapp ? "telefone(s)" : "e-mail(s)"} novo(s) aceito(s)</li>
      <li>{r.duplicates.alreadyRegistered} já cadastrado(s)</li>
      <li>{r.duplicates.lines.length} duplicado(s) no arquivo{r.duplicates.lines.length > 0 && ` (linhas ${r.duplicates.lines.join(", ")})`}</li>
      <li>{r.rejected.length} rejeitado(s)</li>
    </ul>
    {r.rejected.length > 0 && (
      <ul aria-label="Linhas rejeitadas" className="max-h-40 overflow-auto text-red-700">
        {r.rejected.map((x) => <li key={`${x.line}-${x.reason}`}>Linha {x.line}: {CSV_REASON_TEXT[x.reason]}</li>)}
      </ul>
    )}
  </div>
);

export const ImportCsvDialog: React.FC<Props> = ({ channel = "email", open, onOpenChange, onImported }) => {
  const whatsapp = channel === "whatsapp";
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<CsvImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => { setCsv(""); setPreview(null); setError(null); setBusy(false); };
  const change = (o: boolean) => { if (!o) reset(); onOpenChange(o); };

  const edit = (value: string) => { setCsv(value); setPreview(null); setError(null); };

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (isXlsx(file)) {
      xlsxToCsv(file).then(edit, () => setError("Não foi possível ler a planilha. Use um arquivo .xlsx válido (ou salve como CSV)."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => edit(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => setError("Não foi possível ler o arquivo.");
    reader.readAsText(file);
  };

  const run = async (modo: "previa" | "confirmar") => {
    if (!csv.trim()) { setError("Cole o conteúdo ou escolha um arquivo (.csv ou .xlsx)."); return; }
    if (csvTooBig(csv)) { setError(`O CSV excede ${NOTIF_LIMITS.csvBytes / 1024} KB.`); return; }
    setBusy(true);
    setError(null);
    try {
      const r = await channelApi(channel).importCsv(csv, modo);
      if (modo === "previa") { setPreview(r); return; }
      onImported(r.accepted);
      change(false);
    } catch (e) {
      setError(notifErrorMessage(e, "Não foi possível processar o CSV.", channel));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Importar CSV ou planilha</DialogTitle>
          <DialogDescription>Aceita CSV ou planilha Excel (.xlsx, 1ª aba). Um destinatário por linha, com colunas <strong>{whatsapp ? "telefone" : "email"}</strong> e, opcionalmente, <strong>nome</strong> (cabeçalho na 1ª linha; sem cabeçalho, 1ª coluna {whatsapp ? "telefone" : "e-mail"} e 2ª nome). Limites: {NOTIF_LIMITS.csvLines} linhas e {NOTIF_LIMITS.csvBytes / 1024} KB. Veja a prévia antes de confirmar.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label htmlFor="notif-csv" className="text-[13px] font-semibold text-slate-700">Conteúdo do CSV</label>
          <Textarea id="notif-csv" rows={6} value={csv} onChange={(e) => edit(e.target.value)} aria-describedby="notif-csv-hint" />
          <p id="notif-csv-hint" className={helpCls}>Ex.: {whatsapp ? "telefone;nome ⏎ 82999998888;Ana Souza" : "email;nome ⏎ ana@hospital.org;Ana Souza"}. Cole o conteúdo ou escolha um arquivo .csv ou .xlsx.</p>
          <input ref={fileRef} type="file" accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" aria-label="Escolher arquivo CSV ou planilha" tabIndex={-1} onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
          <div><Button type="button" variant="outline" className={btnCls} onClick={() => fileRef.current?.click()}><FileUp /> Escolher arquivo (.csv, .xlsx)</Button></div>
          {error && <p role="alert" className={errCls}>{error}</p>}
          {preview && <PreviewSummary r={preview} whatsapp={whatsapp} />}
        </div>
        <DialogFooter>
          <Button variant="outline" className={btnCls} onClick={() => change(false)}>Cancelar</Button>
          <Button variant="outline" className={btnCls} onClick={() => void run("previa")} disabled={busy}>Prévia</Button>
          <Button className={btnCls} onClick={() => void run("confirmar")} disabled={busy || !preview || preview.accepted === 0}>Confirmar importação</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
