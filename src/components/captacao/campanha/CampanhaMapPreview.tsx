import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, Info, Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  addressKey, buildEmbedUrl, buildOsmLink, geocodeAddress, isAddressSufficient, type AddressParts, type GeoPoint,
} from "@/services/geocodeService";

interface CampanhaMapPreviewProps {
  address: AddressParts;
  /**
   * Incrementado pelo pai quando uma busca de CEP termina com sucesso: dispara uma localização (ação do usuário, permitida
   * pela política do Nominatim). 0 = nunca. Mudanças no endereço NÃO geocodificam sozinhas.
   */
  locateSignal?: number;
}

type View =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; point: GeoPoint; key: string }
  | { kind: "empty" | "error" | "busy" | "insufficient" };

const MESSAGES = {
  empty: "Não encontramos este endereço no mapa. Revise o logradouro, o número, o bairro e o CEP e tente de novo. Já tentamos também só com o CEP e com a cidade.",
  error: "Não foi possível consultar o mapa agora. Verifique a conexão e tente de novo em instantes.",
  busy: "Já há uma consulta ao mapa em andamento. Aguarde e tente de novo.",
  insufficient: "Informe o CEP ou, no mínimo, a cidade e a UF para localizar no mapa.",
} as const;

/**
 * Mapa de conferência do endereço (OpenStreetMap). Geocodifica SOB DEMANDA (botão ou fim da busca de CEP) via Nominatim e
 * mostra o embed do OpenStreetMap. As coordenadas ficam só em memória: não entram no formulário nem são gravadas.
 */
export const CampanhaMapPreview: React.FC<CampanhaMapPreviewProps> = ({ address, locateSignal = 0 }) => {
  const [view, setView] = useState<View>({ kind: "idle" });
  const addressRef = useRef(address);
  useEffect(() => { addressRef.current = address; });
  const controller = useRef<AbortController | null>(null);
  const loading = useRef(false);

  useEffect(() => () => controller.current?.abort(), []);

  const locate = useCallback(async () => {
    if (loading.current) return;
    const current = addressRef.current;
    if (!isAddressSufficient(current)) {
      setView({ kind: "insufficient" });
      return;
    }
    loading.current = true;
    const c = new AbortController();
    controller.current = c;
    setView({ kind: "loading" });
    const result = await geocodeAddress(current, { signal: c.signal });
    loading.current = false;
    if (c.signal.aborted) return;
    setView(result.status === "ok" ? { kind: "ok", point: result.point, key: addressKey(current) } : { kind: result.status });
  }, []);

  const lastSignal = useRef(locateSignal);
  useEffect(() => {
    if (locateSignal !== lastSignal.current) {
      lastSignal.current = locateSignal;
      if (locateSignal > 0) void locate();
    }
  }, [locateSignal, locate]);

  const embed = view.kind === "ok" ? buildEmbedUrl(view.point) : null;
  const link = view.kind === "ok" ? buildOsmLink(view.point) : null;
  const stale = view.kind === "ok" && view.key !== addressKey(address);
  const isLoading = view.kind === "loading";

  return (
    <section aria-labelledby="campanha-map-title" className="md:col-span-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="campanha-map-title" className="text-sm font-black text-slate-800">Conferir no mapa</p>
        <Button type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold" aria-disabled={isLoading || undefined}
          onClick={() => void locate()}>
          {isLoading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <MapPin aria-hidden="true" />}
          {view.kind === "ok" ? "Atualizar mapa" : "Ver no mapa"}
        </Button>
      </div>
      <p className="text-[11px] text-slate-600">O mapa é só para conferir o endereço; as coordenadas não são salvas.</p>

      <div aria-live="polite" aria-busy={isLoading || undefined} className="space-y-2">
        {isLoading && <p className="text-sm text-slate-700">Localizando o endereço…</p>}
        {(view.kind === "empty" || view.kind === "error" || view.kind === "busy" || view.kind === "insufficient") && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {MESSAGES[view.kind]}
          </p>
        )}
        {view.kind === "ok" && view.point.approximate && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> Localização aproximada: confira se o ponto está no lugar certo e, se preciso, revise o endereço.
          </p>
        )}
        {stale && (
          <p className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-2 text-sm text-sky-900">
            <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> O endereço foi alterado depois desta busca. Use &quot;Atualizar mapa&quot;.
          </p>
        )}
      </div>

      {embed && link && (
        <div className="space-y-2">
          <iframe
            title="Mapa do OpenStreetMap com a localização do endereço informado"
            src={embed}
            loading="lazy"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            className="w-full h-64 rounded-lg border border-slate-200 bg-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span>© OpenStreetMap contributors</span>
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-blue-700 underline min-h-[44px] sm:min-h-0">
              Abrir no OpenStreetMap <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </section>
  );
};
