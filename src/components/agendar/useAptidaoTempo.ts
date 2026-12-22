import { useEffect, useRef, useState } from "react";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import { isValidCpf, type AptidaoTempo, type AptidaoTempoInput } from "@/shared/captacao";

export const APTIDAO_DEBOUNCE_MS = 600;
const BIRTH_RE = /^\d{4}-\d{2}-\d{2}$/;

interface Params {
  name: string;
  birthDate: string;
  /** CPF mascarado ou só dígitos. */
  cpf: string;
  /** A agenda tem o campo CPF: então ele precisa estar válido para consultar. */
  cpfField: boolean;
}

/** Entrada da consulta, ou null se algo ainda não está preenchido/válido (nunca consulta com dado incompleto). */
export function buildAptidaoInput({ name, birthDate, cpf, cpfField }: Params): AptidaoTempoInput | null {
  const nome = name.trim().replace(/\s+/g, " ");
  if (nome.split(" ").length < 2) return null;
  if (!BIRTH_RE.test(birthDate) || Number.isNaN(Date.parse(`${birthDate}T00:00:00Z`))) return null;
  if (!cpfField) return { nome, birthDate };
  if (!isValidCpf(cpf)) return null;
  return { nome, birthDate, cpf: cpf.replace(/\D/g, "") };
}

/**
 * Aviso de aptidão por tempo: consulta com debounce, cancela a anterior ao editar e não repete a mesma consulta.
 * É só informativo: erro, timeout ou resposta fora do contrato = null (silêncio). Nada de nome/CPF em log ou storage.
 */
export function useAptidaoTempo(params: Params): AptidaoTempo | null {
  const input = buildAptidaoInput(params);
  const key = input ? JSON.stringify(input) : null;
  const [done, setDone] = useState<{ key: string; data: AptidaoTempo } | null>(null);
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    if (!key || !input || key === lastKey.current) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      lastKey.current = key;
      Promise.resolve().then(() => captacaoPublicService.aptidaoTempo(input, controller.signal)).then(
        (data) => { if (data && !controller.signal.aborted) setDone({ key, data }); },
        () => { if (!controller.signal.aborted) lastKey.current = null; },
      );
    }, APTIDAO_DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
    // `input` deriva de `key`; só a chave decide quando refazer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return done && done.key === key ? done.data : null;
}
