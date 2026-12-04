import type { AddressValues } from "@/components/captacao/addressLogic";

/** Limites do bloco de endereço da unidade (o endereço é gravado como um texto só). */
export const UNIT_ADDRESS_LIMITS = { addressLine: 200, addressNumber: 20, addressComplement: 60, district: 80, city: 80 } as const;

export const EMPTY_ADDRESS: AddressValues = { addressLine: "", addressNumber: "", addressComplement: "", district: "", city: "", state: "", zip: "" };

/**
 * A unidade guarda o endereço como um texto só. Ao editar, o texto salvo entra inteiro no logradouro (não dá para separar
 * com segurança); se ninguém mexer nos campos, ele volta igual.
 */
export function addressFromText(text: string | null | undefined): AddressValues {
  return { ...EMPTY_ADDRESS, addressLine: (text ?? "").trim() };
}

/** Junta os campos: "Av. X, 120, Bloco A, Bairro, Cidade - SE, CEP 49060-100". Vazio vira `null`. */
export function composeAddress(v: AddressValues): string | null {
  const city = [v.city.trim(), v.state.trim()].filter(Boolean).join(" - ");
  const zip = v.zip.trim() ? `CEP ${v.zip.trim()}` : "";
  const parts = [v.addressLine, v.addressNumber, v.addressComplement, v.district, city, zip].map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

export const LOGO_MAX_FILE_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];

/** Mensagem de erro do arquivo de logo escolhido, ou `null` se serve. */
export function validateLogoFile(file: { type: string; size: number }): string | null {
  if (!LOGO_TYPES.includes(file.type)) return "Use uma imagem PNG, JPG ou SVG.";
  if (file.size > LOGO_MAX_FILE_BYTES) return "A imagem passa de 2 MB. Escolha uma menor.";
  return null;
}

/** A logo é válida se for vazia, um endereço http(s) ou uma imagem embutida gerada pelo envio de arquivo. */
export function validateLogoUrl(value: string): string | null {
  const v = value.trim();
  if (!v || /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v)) return null;
  try {
    const u = new URL(v);
    if (u.protocol === "http:" || u.protocol === "https:") return null;
  } catch { /* cai no erro abaixo */ }
  return "Informe o endereço completo da imagem, começando com https://.";
}

/** Reduz a imagem escolhida a no máximo 160 px e devolve um PNG embutido (poucos KB, sem servidor de arquivos). */
export function fileToLogoDataUrl(file: File, maxSide = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || maxSide, img.naturalHeight || maxSide));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) { reject(new Error("Não foi possível ler a imagem.")); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Não foi possível ler a imagem.")); };
    img.src = url;
  });
}
