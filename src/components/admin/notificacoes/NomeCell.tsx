import React, { useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NOME_MAX } from "@/shared/notificacoesInternas";

interface Props {
  nome: string | null | undefined;
  /** Rótulo acessível do destinatário (ex.: o e-mail). */
  label: string;
  /** Grava o nome (vazio limpa). Deve lançar em caso de erro (a célula mantém a edição aberta). */
  onSave: (nome: string) => Promise<void>;
}

/** Nome do destinatário com edição no lugar (o e-mail abre com "Olá, <nome>!"). */
export const NomeCell: React.FC<Props> = ({ nome, label, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);

  const start = () => { setValue(nome ?? ""); setEditing(true); };
  const cancel = () => setEditing(false);
  const save = async () => {
    setSaving(true);
    try {
      await onSave(value.trim());
      setEditing(false);
    } catch {
      /* o erro é mostrado por quem chama; mantém a edição aberta */
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex items-center gap-1">
        <span className={nome ? "whitespace-nowrap" : "whitespace-nowrap text-slate-500"}>{nome || "Sem nome"}</span>
        <Button variant="ghost" size="icon-sm" aria-label={`Editar nome: ${label}`} onClick={start}><Pencil /></Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <Input
        value={value}
        maxLength={NOME_MAX}
        autoFocus
        aria-label={`Nome: ${label}`}
        className="h-9 w-48"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") void save(); else if (e.key === "Escape") cancel(); }}
      />
      <Button variant="ghost" size="icon-sm" aria-label={`Salvar nome: ${label}`} onClick={() => void save()} disabled={saving}><Check /></Button>
      <Button variant="ghost" size="icon-sm" aria-label="Cancelar edição do nome" onClick={cancel} disabled={saving}><X /></Button>
    </div>
  );
};
