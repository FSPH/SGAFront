import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PASSWORD_MIN } from "@/shared/auth";
import { redefinirSenhaSchema, type Usuario } from "@/shared/identidade";
import { inputCls } from "./crud/fieldClasses";
import { Field, Notice } from "./crud/fields";
import { identidadeErrorMessage } from "./identidadeLogic";

interface ResetPasswordDialogProps {
  user: Usuario | null;
  /** Faz a chamada; rejeita com o erro do back. */
  onSubmit: (user: Usuario, novaSenha: string) => Promise<void>;
  onClose: () => void;
}

/** Redefinição administrativa: senha provisória + confirmação; a troca é obrigatória no próximo acesso e as sessões do usuário caem. */
export const ResetPasswordDialog: React.FC<ResetPasswordDialogProps> = ({ user, onSubmit, onClose }) => (
  <Dialog open={user !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
    <DialogContent className="rounded-2xl sm:max-w-md">
      {user && <ResetPasswordBody key={user.id} user={user} onSubmit={onSubmit} onClose={onClose} />}
    </DialogContent>
  </Dialog>
);

const ResetPasswordBody: React.FC<{ user: Usuario; onSubmit: ResetPasswordDialogProps["onSubmit"]; onClose: () => void }> = ({ user, onSubmit, onClose }) => {
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const parsed = redefinirSenhaSchema.safeParse({ novaSenha, confirmar });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const i of parsed.error.issues) { const k = String(i.path[0]); if (!found[k]) found[k] = i.message; }
      setErrors(found);
      document.getElementById(found.novaSenha ? "reset-nova" : "reset-confirmar")?.focus();
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(user, parsed.data.novaSenha);
    } catch (err) {
      setErrors({ form: identidadeErrorMessage(err, "Não foi possível redefinir a senha.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3.5">
      <DialogHeader>
        <DialogTitle className="text-lg font-extrabold">Redefinir senha</DialogTitle>
        <DialogDescription>Defina uma senha provisória para <strong>{user.nome}</strong>. Ele será desconectado e troca a senha no próximo acesso.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <Field id="reset-nova" label="Nova senha provisória *" wide error={errors.novaSenha} hint={`Mínimo de ${PASSWORD_MIN} caracteres.`}>
          {(aria) => <Input {...aria} type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} autoComplete="new-password" className={inputCls} />}
        </Field>
        <Field id="reset-confirmar" label="Confirmar senha *" wide error={errors.confirmar}>
          {(aria) => <Input {...aria} type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} autoComplete="new-password" className={inputCls} />}
        </Field>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onClose} className="h-10 rounded-full px-5 font-bold">Cancelar</Button>
        <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-10 rounded-full px-5 font-bold">{saving ? "Redefinindo…" : "Redefinir senha"}</Button>
      </DialogFooter>
    </form>
  );
};
