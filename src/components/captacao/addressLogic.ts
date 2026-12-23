/** Lógica pura do bloco de endereço (campanha e parceiro): CEP em exibição, mescla do resultado do CEP, comparação e validação. */
import { formatCep, type CepAddress } from "@/services/cepService";
import { BRAZIL_UFS } from "@/shared/captacaoCampanha";

/** Campos de endereço de um formulário (tudo texto, como nos campos controlados). */
export interface AddressValues {
  addressLine: string;
  addressNumber: string;
  addressComplement: string;
  district: string;
  city: string;
  state: string;
  zip: string;
}

export const ADDRESS_KEYS = ["addressLine", "addressNumber", "addressComplement", "district", "city", "state", "zip"] as const satisfies readonly (keyof AddressValues)[];

/** Limites de texto do endereço (os mesmos da campanha e do parceiro no back). */
export interface AddressLimits {
  addressLine: number;
  addressNumber: number;
  addressComplement: number;
  district: number;
  city: number;
}

const UF_SET: ReadonlySet<string> = new Set(BRAZIL_UFS);

/** Sigla de uma das 27 UFs (sem diferenciar maiúsculas/minúsculas; espaços nas pontas são ignorados). */
export const isBrazilUf = (s: string): boolean => UF_SET.has(s.trim().toUpperCase());

/** Erros do bloco de endereço (todos os campos são opcionais): tamanho dos textos, UF entre as 27 siglas e CEP com 8 dígitos. */
export function addressErrors(f: AddressValues, limits: AddressLimits): Partial<Record<keyof AddressValues, string>> {
  const e: Partial<Record<keyof AddressValues, string>> = {};
  for (const key of ["addressLine", "addressNumber", "addressComplement", "district", "city"] as const) {
    if (f[key].trim().length > limits[key]) e[key] = `Até ${limits[key]} caracteres`;
  }
  if (f.state.trim() && !isBrazilUf(f.state)) e.state = "Informe uma UF válida (ex.: SP, SE)";
  if (f.zip.trim() && f.zip.replace(/\D/g, "").length !== 8) e.zip = "CEP deve ter 8 dígitos";
  return e;
}

/** CEP em exibição: 12345-678 (só dígitos, até 8). */
export const formatZip = formatCep;

const foldText = (v: string): string => v.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

const CEP_FIELDS = [
  { key: "addressLine", label: "Logradouro", from: "street" },
  { key: "district", label: "Bairro", from: "district" },
  { key: "city", label: "Cidade", from: "city" },
  { key: "state", label: "UF", from: "state" },
] as const;

/**
 * Aplica o resultado do CEP: logradouro, bairro, cidade e UF passam a ser os do CEP (quem informa/troca o CEP ou clica em
 * "Buscar CEP" quer o endereço dele). Campo que o CEP não traz (CEP geral de cidade, sem logradouro) NÃO é apagado, e
 * número e complemento nunca são tocados. `filled` lista só o que de fato mudou (valor igual, sem acento/caixa, não conta).
 */
export function mergeCepAddress(form: AddressValues, address: CepAddress): { changes: Partial<AddressValues>; filled: string[] } {
  const changes: Partial<AddressValues> = {};
  const filled: string[] = [];
  for (const { key, label, from } of CEP_FIELDS) {
    const found = address[from];
    if (!found) continue;
    if (foldText(form[key]) === foldText(found)) continue;
    changes[key] = found;
    filled.push(label);
  }
  return { changes, filled };
}

/** Texto do aviso após uma busca de CEP bem-sucedida (vai para a região aria-live). */
export function describeCepFill(address: CepAddress, filled: readonly string[]): string {
  const parts: string[] = [filled.length ? `Endereço atualizado pelo CEP (${filled.join(", ")}). Confira os dados.` : "CEP encontrado."];
  if (!address.street) parts.push("CEP geral da cidade, sem logradouro: informe o logradouro.");
  return parts.join(" ");
}

/** Nenhum campo de endereço preenchido (espaços não contam). */
export const isAddressBlank = (a: AddressValues): boolean => ADDRESS_KEYS.every((k) => a[k].trim() === "");

/** Mesmo endereço (sem acento/caixa/espaços extras; CEP só pelos dígitos). */
export const sameAddress = (a: AddressValues, b: AddressValues): boolean =>
  ADDRESS_KEYS.every((k) => (k === "zip" ? a.zip.replace(/\D/g, "") === b.zip.replace(/\D/g, "") : foldText(a[k]) === foldText(b[k])));

/** Endereço (campos opcionais, `null`/ausente) -> valores de formulário (CEP com máscara, UF em maiúsculas). */
export function toAddressValues(src: { [K in keyof AddressValues]?: string | null | undefined }): AddressValues {
  return {
    addressLine: src.addressLine ?? "",
    addressNumber: src.addressNumber ?? "",
    addressComplement: src.addressComplement ?? "",
    district: src.district ?? "",
    city: src.city ?? "",
    state: (src.state ?? "").toUpperCase(),
    zip: formatZip(src.zip ?? ""),
  };
}
