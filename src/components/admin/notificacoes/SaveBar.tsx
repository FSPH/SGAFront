import React from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { btnCls, helpCls } from "./shared";
import type { ConfigForm } from "./useConfigForm";

/** Rodapé de salvar compartilhado pelas abas Geral e Mensagem. */
export const SaveBar: React.FC<{ form: ConfigForm }> = ({ form }) => (
  <div className="flex flex-wrap items-center gap-3">
    <Button className={btnCls} onClick={() => void form.save()} disabled={form.saving || !form.dirty}>
      <Save /> {form.saving ? "Salvando..." : "Salvar configuração"}
    </Button>
    {form.feedback && (
      <p role={form.feedback.tone === "error" ? "alert" : "status"} className={form.feedback.tone === "error" ? "text-[13px] font-bold text-red-700" : "text-[13px] font-bold text-green-700"}>
        {form.feedback.text}
      </p>
    )}
    {form.config?.updatedAt && !form.feedback && <span className={helpCls}>Última alteração: {formatDateTime(form.config.updatedAt)}</span>}
  </div>
);
