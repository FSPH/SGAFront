import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, History, RotateCw, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { FormattedTextarea } from '@/components/ui/formatted-textarea';
import { ApiError } from '@/lib/apiClient';
import { formatDateTime } from '@/lib/format';
import { useAlert } from '@/hooks/useAlert';
import { captacaoService } from '@/services/captacaoService';
import { CONSENT_FIELDS, LIMITS, type ConsentConfig } from '@/shared/captacao';
import { apiFields, consentErrorMessage, errorMessage } from '@/components/captacao/captacaoLogic';
import {
  CONSENT_FIELD_META,
  isConsentDirty,
  toConsentDraft,
  toConsentInput,
  validateApprovalRef,
  validateConsentDraft,
  type ConsentDraft,
  type ConsentErrors,
} from './consentSettingsLogic';

const errCls = 'text-red-700 text-[11px] font-bold ml-1';
const hintCls = 'text-[11px] text-slate-600 font-medium ml-1';

/**
 * Admin > Configurações > Consentimento (LGPD): aviso de privacidade, consentimento de dados de saúde e autorização
 * do responsável legal, globais para todas as agendas da Captação. Só para administrador (a rota do back é só-admin;
 * quem monta este componente já filtra por `isAdminUser`).
 *
 * Concorrência: o PUT leva `ifVersion` (a versão que esta tela viu). Em 409 o rascunho local é mantido e o admin escolhe
 * recarregar a versão vigente (sem perder o que digitou) ou descartar o rascunho.
 */
export const AdminConsentSettings: React.FC = () => {
  const [config, setConfig] = useState<ConsentConfig | null>(null);
  const [draft, setDraft] = useState<ConsentDraft>(toConsentDraft(null));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<ConsentErrors>({});
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  /** Outra pessoa salvou antes (409): mostra o aviso de conflito e, após recarregar, o texto vigente para comparar. */
  const [conflict, setConflict] = useState(false);
  const [compareWithServer, setCompareWithServer] = useState(false);
  /** Referência da aprovação jurídica (opcional): vai como `approvalRef` e é omitida quando vazia. */
  const [approvalRef, setApprovalRef] = useState('');
  const [approvalRefServerError, setApprovalRefServerError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { showAlert, alertModal } = useAlert();

  /** Carrega o vigente. `keepDraft` mantém o que o admin digitou (usado ao resolver um conflito 409). */
  const load = useCallback(async (keepDraft: boolean) => {
    setLoading(true);
    setLoadError(null);
    try {
      const fresh = await captacaoService.getConsentConfig();
      setConfig(fresh);
      if (!keepDraft) setDraft(toConsentDraft(fresh));
      return fresh;
    } catch (e) {
      setLoadError(errorMessage(e, 'Não foi possível carregar o consentimento.'));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar (padrão do projeto)
  useEffect(() => { void load(false); }, [load]);

  if (loading && !config) {
    return <p className="text-sm text-slate-400 font-medium">Carregando consentimento...</p>;
  }
  if (!config) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 space-y-2">
        <p>{loadError ?? 'Não foi possível carregar o consentimento.'}</p>
        <Button type="button" variant="outline" className="bg-white" onClick={() => void load(false)}>
          <RotateCw className="w-4 h-4 mr-2" aria-hidden="true" /> Tentar novamente
        </Button>
      </div>
    );
  }

  const limits = config.limits;
  const localErrors = validateConsentDraft(draft, limits);
  const errors: ConsentErrors = { ...serverErrors, ...localErrors };
  const dirty = isConsentDirty(draft, config);
  const hasLocalErrors = Object.keys(localErrors).length > 0;

  const change = (key: keyof ConsentDraft, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setServerErrors((s) => ({ ...s, [key]: undefined }));
    setServerMessage(null);
  };

  const approvalRefError = validateApprovalRef(approvalRef);
  const blocked = !dirty || hasLocalErrors || approvalRefError !== null;

  const save = async () => {
    if (blocked) return;
    setConfirmOpen(false);
    setSaving(true);
    setServerErrors({});
    setServerMessage(null);
    setApprovalRefServerError(null);
    try {
      const saved = await captacaoService.updateConsentConfig(toConsentInput(draft, config.consentVersion, approvalRef));
      const versionChanged = saved.consentVersion !== config.consentVersion;
      setConfig(saved);
      setDraft(toConsentDraft(saved));
      setApprovalRef('');
      setConflict(false);
      setCompareWithServer(false);
      showAlert({
        title: 'Consentimento salvo',
        description: versionChanged
          ? `Nova versão vigente: ${saved.consentVersion}. Novos agendamentos passam a registrar esta versão.`
          : 'Nenhum texto mudou; a versão vigente foi mantida.',
        type: 'success',
      });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CONSENT_CONFIG_CONFLICT') {
        setConflict(true);
      } else if (e instanceof ApiError && (e.code === 'CONSENT_REQUIRED_BY_ACTIVE_AGENDAS' || (e.status === 400 && Object.keys(apiFields(e)).length > 0))) {
        // 400/422 com `fields`: cada mensagem vai para o campo citado (texto do back, por campo).
        const fields = apiFields(e);
        const mapped = CONSENT_FIELDS.filter((k) => fields[k]);
        setServerErrors(Object.fromEntries(mapped.map((k) => [k, fields[k]])) as ConsentErrors);
        setApprovalRefServerError(fields.approvalRef ?? null);
        const unmapped = mapped.length === 0 && !fields.approvalRef;
        setServerMessage(unmapped ? Object.values(fields).join('. ') : e.message);
      } else {
        showAlert({
          title: 'Erro ao salvar',
          description: consentErrorMessage(e) ?? errorMessage(e, 'Não foi possível salvar o consentimento.'),
          type: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  /** Conflito: traz a versão vigente (e o impacto) sem tocar no rascunho local. */
  const reloadKeepingDraft = async () => {
    if (await load(true)) {
      setConflict(false);
      setCompareWithServer(true);
    }
  };

  const discardDraft = () => {
    setDraft(toConsentDraft(config));
    setApprovalRef('');
    setApprovalRefServerError(null);
    setServerErrors({});
    setServerMessage(null);
    setCompareWithServer(false);
  };

  const { impact } = config;

  return (
    <section aria-labelledby="consent-h" className="flex max-w-[900px] flex-col gap-4 rounded-2xl border border-border bg-card p-6">
      <div className="flex items-start gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <h2 id="consent-h" className="text-lg font-extrabold">Consentimento da captação</h2>
          <p className="text-[13px] text-slate-600">Textos globais da Captação, exibidos ao doador em todas as agendas. Não há texto por agenda.</p>
        </div>
        <span className="whitespace-nowrap rounded-full bg-[#EAF1FF] px-3 py-1.5 text-[12.5px] font-extrabold text-[#1D4ED8]">Versão vigente: {config.consentVersion ?? 'nenhuma'}</span>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white/70 p-3 text-sm text-slate-700 space-y-1">
        <p>
          Versão vigente:{' '}
          {config.consentVersion
            ? <strong>{config.consentVersion}</strong>
            : <strong>nenhuma</strong>}
          {!config.consentVersion && ' (consentimento vazio: nenhuma agenda é oferecida ao público)'}
        </p>
        {config.updatedAt && (
          <p>
            Atualizado{config.updatedBy ? <> por <strong>{config.updatedBy.name}</strong></> : null} em {formatDateTime(config.updatedAt)}
          </p>
        )}
        <p data-testid="consent-impact">
          Impacto: <strong>{impact.activeAgendas}</strong> agenda(s) ativa(s) dependem do aviso de privacidade;{' '}
          <strong>{impact.activeWithQuestionnaire}</strong> com questionário dependem do consentimento de saúde;{' '}
          <strong>{impact.activeAcceptingMinors}</strong> que aceitam menores dependem da autorização do responsável.
        </p>
      </div>

      <p role="note" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <History className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Mudar qualquer texto gera uma <strong>nova versão</strong> (única para os três textos). Novos agendamentos registram a nova versão;
          os agendamentos pendentes de confirmação seguem a versão que o doador aceitou, e os já feitos a mantêm.
        </span>
      </p>

      {conflict && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 space-y-2">
          <p className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Outra pessoa alterou o consentimento depois que você abriu esta tela. Seu rascunho foi mantido. Recarregue a versão
              vigente para comparar e salvar de novo (isso substitui o texto atual pelo seu).
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="bg-white" onClick={() => void reloadKeepingDraft()} disabled={loading}>
              <RotateCw className="w-4 h-4 mr-2" aria-hidden="true" /> Recarregar versão vigente (manter meu rascunho)
            </Button>
            <Button type="button" variant="ghost" onClick={async () => { if (await load(false)) { setConflict(false); setCompareWithServer(false); } }}>
              Descartar meu rascunho
            </Button>
          </div>
        </div>
      )}

      {serverMessage && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {serverMessage}
        </p>
      )}

      <form
        className="space-y-5"
        onSubmit={(e) => { e.preventDefault(); if (!blocked) setConfirmOpen(true); }}
        noValidate
      >
        {CONSENT_FIELD_META.map(({ key, label, hint, rows }) => {
          const id = `consent-${key}`;
          const err = errors[key];
          const length = draft[key].trim().length;
          const serverText = config[key];
          return (
            <div key={key} className="space-y-2">
              <Label htmlFor={id} className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">{label}</Label>
              <FormattedTextarea
                id={id}
                rows={rows}
                value={draft[key]}
                maxLength={limits.textMax}
                allowLinks
                onValueChange={(v) => change(key, v)}
                aria-invalid={err ? true : undefined}
                aria-describedby={`${id}-hint${err ? ` ${id}-err` : ''}`}
                className={`rounded-xl border-slate-200 bg-slate-50 ${err ? 'border-red-400' : ''}`}
              />
              {err && <p id={`${id}-err`} role="alert" className={errCls}>{err}</p>}
              <p id={`${id}-hint`} className={hintCls}>
                {hint}
                {key === 'privacyNotice' && (
                  <> Mínimo de {limits.privacyNoticeMin} caracteres ({length < limits.privacyNoticeMin ? `${length}/${limits.privacyNoticeMin}` : `${length} caracteres, ok`}).</>
                )}
                {' '}Use a barra para negrito, itálico, lista e link. Vazio = sem texto.
              </p>
              {compareWithServer && (serverText ?? '') !== draft[key] && (
                <details className="ml-1 text-xs text-slate-700">
                  <summary className="cursor-pointer font-bold">Ver texto vigente ({config.consentVersion ?? 'vazio'})</summary>
                  <pre className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2 font-sans">{serverText ?? '(sem texto)'}</pre>
                </details>
              )}
            </div>
          );
        })}

        <div className="space-y-2">
          <Label htmlFor="consent-approvalRef" className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">
            Referência da aprovação jurídica (ticket/data)
          </Label>
          <Input
            id="consent-approvalRef"
            value={approvalRef}
            maxLength={LIMITS.approvalRefMax}
            onChange={(e) => { setApprovalRef(e.target.value); setApprovalRefServerError(null); }}
            aria-invalid={approvalRefError || approvalRefServerError ? true : undefined}
            aria-describedby="consent-approvalRef-hint"
            className={`rounded-xl border-slate-200 bg-slate-50 ${approvalRefError || approvalRefServerError ? 'border-red-400' : ''}`}
          />
          {(approvalRefError || approvalRefServerError) && (
            <p role="alert" className={errCls}>{approvalRefError ?? approvalRefServerError}</p>
          )}
          <p id="consent-approvalRef-hint" className={hintCls}>
            Opcional, até {LIMITS.approvalRefMax} caracteres. Registrada na trilha de auditoria desta mudança (ex.: JUR-123, 04/11/2026).
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={discardDraft} disabled={saving || !dirty}>Descartar alterações</Button>
          <Button
            type="submit"
            disabled={saving || blocked}
            className="h-11 rounded-full px-6 text-sm font-bold"
          >
            <Save className="w-4 h-4 mr-2" aria-hidden="true" />
            {saving ? 'Salvando...' : 'Salvar nova versão'}
          </Button>
        </div>
      </form>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar nova versão do consentimento?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-left">
                <p>
                  Versão vigente: <strong>{config.consentVersion ?? 'nenhuma'}</strong>. Salvar gera uma nova versão (única para os três textos).
                </p>
                <p data-testid="consent-confirm-impact">
                  Afeta <strong>{impact.activeAgendas}</strong> agenda(s) ativa(s), sendo <strong>{impact.activeWithQuestionnaire}</strong> com
                  questionário e <strong>{impact.activeAcceptingMinors}</strong> que aceitam menores.
                </p>
                <p className="font-bold text-amber-800">
                  A mudança vale imediatamente para novos agendamentos. Os já feitos mantêm a versão aceita.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void save()}>Confirmar e salvar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {alertModal}
    </section>
  );
};
