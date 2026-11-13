import React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadText } from "@/lib/downloadFile";
import type { CampaignListItem } from "@/shared/captacaoCampanha";
import { CSV_MIME, campanhaCsvFilename, campanhasToCsvRows, toCsv } from "./campanhaExport";

interface Props {
  items: readonly CampaignListItem[];
  /** Código da campanha no nome do arquivo (exportação de uma só); omitido na lista. */
  code?: string;
  label?: string;
}

/** "Exportar CSV": baixa só os agregados (sem dado pessoal) das campanhas informadas. */
export const CampanhaExportButton: React.FC<Props> = ({ items, code, label }) => {
  const now = () => new Date();
  const run = () => {
    const at = now();
    downloadText(toCsv(campanhasToCsvRows(items, at)), campanhaCsvFilename(code ?? null, at), CSV_MIME);
  };
  return (
    <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={items.length === 0} aria-label={label} onClick={run}>
      <Download aria-hidden="true" /> Exportar CSV
    </Button>
  );
};
