import React, { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCepLookup, type CepStatus } from "@/hooks/useCepLookup";
import { describeCepFill, formatZip, mergeCepAddress, type AddressValues } from "./addressLogic";
import { FormField, inputCls } from "./FormField";

/** Limites de texto do endereço (os mesmos da campanha e do parceiro no back). */
export interface AddressLimits {
  addressLine: number;
  addressNumber: number;
  addressComplement: number;
  district: number;
  city: number;
}

interface AddressFieldsProps {
  values: AddressValues;
  errors: Record<string, string>;
  patch: (changes: Partial<AddressValues>) => void;
  /** Prefixo dos ids (`<prefixo>-zip`, `<prefixo>-addressLine`...): único por formulário aberto na tela. */
  idPrefix: string;
  limits: AddressLimits;
  /** Chamado depois de um CEP encontrado e aplicado (ex.: reposicionar o mapa). */
  onCepApplied?: () => void;
  /** Estilo do rótulo (os painéis laterais de cadastro usam rótulo sem caixa alta). */
  labelClassName?: string;
}

const ZIP_STATUS: Partial<Record<CepStatus, { tone: "ok" | "bad"; text: string }>> = {
  loading: { tone: "ok", text: "Buscando CEP…" },
  invalid: { tone: "bad", text: "Informe os 8 dígitos do CEP." },
  not_found: { tone: "bad", text: "CEP não encontrado. Confira o número ou preencha o endereço manualmente." },
  error: { tone: "bad", text: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente ou tente de novo." },
};

/**
 * Bloco de endereço com busca de CEP (ViaCEP): CEP, logradouro, número, complemento, bairro, cidade e UF. Renderiza os
 * campos como filhos diretos do grid do pai (fragmento de `md:grid-cols-2`). Mesmo comportamento na campanha e no parceiro.
 */
export const AddressFields: React.FC<AddressFieldsProps> = ({ values, errors, patch, idPrefix, limits, onCepApplied, labelClassName }) => {
  const cep = useCepLookup();
  const valuesRef = useRef(values);
  useEffect(() => { valuesRef.current = values; });
  const [cepMessage, setCepMessage] = useState("");
  const id = (key: string) => `${idPrefix}-${key}`;

  const runCep = async (zip: string) => {
    setCepMessage("");
    const result = await cep.search(zip);
    if (result?.status !== "ok") return;
    const { changes, filled } = mergeCepAddress(valuesRef.current, result.address);
    if (Object.keys(changes).length > 0) patch(changes);
    setCepMessage(describeCepFill(result.address, filled));
    // Foco coerente: só se o usuário ainda está no CEP; vai ao próximo campo que falta (logradouro ou número).
    const active = document.activeElement?.id;
    if (active === id("zip") || active === id("zip-search")) {
      const hasStreet = (changes.addressLine ?? valuesRef.current.addressLine).trim() !== "";
      document.getElementById(id(hasStreet ? "addressNumber" : "addressLine"))?.focus();
    }
    onCepApplied?.();
  };

  const onZipChange = (value: string) => {
    const zip = formatZip(value);
    patch({ zip });
    if (zip.replace(/\D/g, "").length === 8 && zip !== values.zip) void runCep(zip);
    else {
      cep.reset();
      setCepMessage("");
    }
  };

  const zipStatus = ZIP_STATUS[cep.status] ?? (cep.status === "ok" && cepMessage ? { tone: "ok" as const, text: cepMessage } : null);

  const text = (key: Exclude<keyof AddressValues, "zip" | "state">, label: string, o: { max: number; className?: string; placeholder?: string }) => (
    <FormField id={id(key)} label={label} error={errors[key]} className={o.className} labelClassName={labelClassName}>
      {(aria) => (
        <Input {...aria} value={values[key]} maxLength={o.max} placeholder={o.placeholder} className={inputCls(errors[key])}
          onChange={(e) => patch({ [key]: e.target.value })} />
      )}
    </FormField>
  );

  return (
    <>
      <FormField id={id("zip")} label="CEP" error={errors.zip} className="md:col-span-2" labelClassName={labelClassName}
        hint="Ao completar os 8 dígitos, logradouro, bairro, cidade e UF são atualizados pelo CEP (número e complemento ficam como estão).">
        {(aria) => (
          <div className="flex gap-2">
            <Input {...aria} aria-describedby={[aria["aria-describedby"], id("zip-status")].filter(Boolean).join(" ")} inputMode="numeric" maxLength={9}
              autoComplete="postal-code" placeholder="00000-000" value={values.zip} className={`${inputCls(errors.zip)} max-w-[12rem]`}
              onChange={(e) => onZipChange(e.target.value)} />
            <Button type="button" variant="outline" id={id("zip-search")} className="min-h-[44px] rounded-xl font-bold" aria-disabled={cep.status === "loading" || undefined}
              onClick={() => void runCep(values.zip)}>
              {cep.status === "loading" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Search aria-hidden="true" />} Buscar CEP
            </Button>
          </div>
        )}
      </FormField>
      <div id={id("zip-status")} aria-live="polite" aria-busy={cep.status === "loading" || undefined} className="md:col-span-2 -mt-2 text-sm empty:hidden">
        {zipStatus && <p className={zipStatus.tone === "bad" ? "text-red-700 font-medium" : "text-slate-700"}>{zipStatus.text}</p>}
      </div>
      {text("addressLine", "Logradouro", { max: limits.addressLine, className: "md:col-span-2", placeholder: "Rua, avenida, praça…" })}
      {text("addressNumber", "Número", { max: limits.addressNumber })}
      {text("addressComplement", "Complemento", { max: limits.addressComplement, placeholder: "Bloco, sala, andar…" })}
      {text("district", "Bairro", { max: limits.district })}
      {text("city", "Cidade", { max: limits.city })}
      <FormField id={id("state")} label="UF" error={errors.state} labelClassName={labelClassName}>
        {(aria) => (
          <Input {...aria} value={values.state} maxLength={2} placeholder="SP" className={`${inputCls(errors.state)} font-mono`}
            onChange={(e) => patch({ state: e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase() })} />
        )}
      </FormField>
    </>
  );
};
