/**
 * Geocodificação sob demanda no Nominatim (OpenStreetMap) + montagem das URLs do mapa embutido. As coordenadas só servem
 * para exibir o mapa: NÃO são gravadas nem enviadas ao SGA. Só o endereço digitado sai do navegador; nada é logado.
 *
 * Política de uso do Nominatim (https://operations.osmfoundation.org/policies/nominatim/): no máximo 1 requisição por
 * segundo, sem geocodificar a cada tecla, com identificação da aplicação. No browser não dá para mudar o User-Agent; a
 * identificação é o Referer (origem do SGA, via Referrer-Policy strict-origin-when-cross-origin). Aqui garantimos:
 * chamada só por ação do usuário (quem chama decide), 1 requisição por vez (trava de reentrada), intervalo mínimo entre
 * requisições e cache em memória por consulta.
 */
import { z } from "zod";

export const GEOCODE_TIMEOUT_MS = 5000;
/** Intervalo mínimo entre duas requisições ao Nominatim (política: 1 req/s). */
const GEOCODE_MIN_INTERVAL_MS = 1100;
const MAX_ATTEMPTS = 3;

export interface AddressParts {
  street: string;
  number: string;
  district: string;
  city: string;
  /** UF (2 letras). */
  state: string;
  /** CEP com ou sem máscara. */
  zip: string;
}

const clean = (v: string): string => v.replace(/\s+/g, " ").trim();
const zipDigits = (v: string): string => v.replace(/\D/g, "");
const zipLabel = (v: string): string => {
  const d = zipDigits(v);
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : "";
};

/** Basta o CEP, ou cidade + UF, ou logradouro + cidade. */
export function isAddressSufficient(a: AddressParts): boolean {
  const city = clean(a.city);
  return zipDigits(a.zip).length === 8 || (city !== "" && clean(a.state) !== "") || (clean(a.street) !== "" && city !== "");
}

/** Chave estável do endereço (para saber se o mapa mostrado ainda corresponde ao formulário). */
export const addressKey = (a: AddressParts): string =>
  [a.street, a.number, a.district, a.city, a.state, zipDigits(a.zip)].map((p) => clean(p).toLowerCase()).join("|");

/**
 * Consultas em ordem de precisão: endereço completo; só CEP (+ cidade/UF); só cidade/UF. Sem duplicadas; vazio se o
 * endereço é insuficiente.
 */
export function buildGeocodeQueries(a: AddressParts): string[] {
  if (!isAddressSufficient(a)) return [];
  const street = clean(a.street);
  const number = clean(a.number);
  const city = clean(a.city);
  const state = clean(a.state).toUpperCase();
  const zip = zipLabel(a.zip);
  const join = (parts: string[]) => parts.filter(Boolean).join(", ");
  const queries: string[] = [];
  if (street) queries.push(join([number ? `${street}, ${number}` : street, clean(a.district), city, state, zip, "Brasil"]));
  if (zip) queries.push(join([zip, city, state, "Brasil"]));
  if (city) queries.push(join([city, state, "Brasil"]));
  return [...new Set(queries)].slice(0, MAX_ATTEMPTS);
}

const NominatimSchema = z.array(
  z.object({
    lat: z.string(),
    lon: z.string(),
    place_rank: z.number().optional(),
  }),
);

export interface GeoPoint {
  lat: number;
  lon: number;
  /** Largura (graus) do recorte do mapa, conforme a precisão do resultado. */
  span: number;
  /** true quando o resultado não é de nível de endereço (rua/bairro/cidade) ou veio de uma consulta de fallback. */
  approximate: boolean;
}

export type GeocodeResult =
  | { status: "ok"; point: GeoPoint }
  | { status: "insufficient" }
  | { status: "empty" }
  | { status: "busy" }
  | { status: "error" };

const validCoord = (lat: number, lon: number): boolean =>
  Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;

/** place_rank do Nominatim: 30 = edifício/número; 26 = rua; menor = bairro/cidade/região. */
const spanFor = (rank: number | undefined): number => (rank !== undefined && rank >= 30 ? 0.004 : rank !== undefined && rank >= 26 ? 0.008 : 0.04);

const cache = new Map<string, GeoPoint | null>();
const CACHE_MAX = 100;
let inFlight = false;
let lastStartedAt = 0;

/** Zera cache e travas (testes). */
export function resetGeocodeState(): void {
  cache.clear();
  inFlight = false;
  lastStartedAt = 0;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });

export interface GeocodeOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  minIntervalMs?: number;
}

type Fetched = { ok: true; point: GeoPoint | null } | { ok: false };

async function fetchQuery(query: string, fallback: boolean, { signal, timeoutMs = GEOCODE_TIMEOUT_MS }: GeocodeOptions): Promise<Fetched> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal?.aborted) return { ok: false };
  signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const params = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "br", "accept-language": "pt-BR", q: query });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      credentials: "omit",
      referrerPolicy: "strict-origin-when-cross-origin",
    });
    if (!res.ok) return { ok: false };
    const parsed = NominatimSchema.safeParse(await res.json());
    if (!parsed.success) return { ok: false };
    const first = parsed.data[0];
    if (!first) return { ok: true, point: null };
    const lat = Number(first.lat);
    const lon = Number(first.lon);
    if (!validCoord(lat, lon)) return { ok: true, point: null };
    return { ok: true, point: { lat, lon, span: spanFor(first.place_rank), approximate: fallback || first.place_rank === undefined || first.place_rank < 30 } };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * Localiza o endereço. Tenta as consultas em ordem até achar; resultado de fallback sempre vem como `approximate`.
 * 1 execução por vez (`busy` se já houver uma). Nunca lança. Sucesso e "sem resultado" ficam em cache; erro não.
 */
export async function geocodeAddress(address: AddressParts, opts: GeocodeOptions = {}): Promise<GeocodeResult> {
  const queries = buildGeocodeQueries(address);
  if (queries.length === 0) return { status: "insufficient" };
  if (inFlight) return { status: "busy" };
  inFlight = true;
  try {
    const interval = opts.minIntervalMs ?? GEOCODE_MIN_INTERVAL_MS;
    for (const [i, query] of queries.entries()) {
      const fallback = i > 0;
      if (cache.has(query)) {
        const hit = cache.get(query) ?? null;
        if (hit) return { status: "ok", point: { ...hit, approximate: hit.approximate || fallback } };
        continue;
      }
      await sleep(lastStartedAt + interval - Date.now(), opts.signal);
      if (opts.signal?.aborted) return { status: "error" };
      lastStartedAt = Date.now();
      const r = await fetchQuery(query, fallback, opts);
      if (!r.ok) return { status: "error" };
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
      cache.set(query, r.point);
      if (r.point) return { status: "ok", point: r.point };
    }
    return { status: "empty" };
  } finally {
    inFlight = false;
  }
}

// ─── URLs do mapa (montadas só com números validados) ──────────────────────

const coord = (n: number): string => n.toFixed(6);

/** URL do iframe de embed do OpenStreetMap com marcador; null se as coordenadas forem inválidas. */
export function buildEmbedUrl(point: Pick<GeoPoint, "lat" | "lon" | "span">): string | null {
  const { lat, lon, span } = point;
  if (!validCoord(lat, lon) || !Number.isFinite(span) || span <= 0 || span > 5) return null;
  const params = new URLSearchParams({
    bbox: [lon - span, lat - span / 2, lon + span, lat + span / 2].map(coord).join(","),
    layer: "mapnik",
    marker: `${coord(lat)},${coord(lon)}`,
  });
  return `https://www.openstreetmap.org/export/embed.html?${params.toString()}`;
}

/** Link "Abrir no OpenStreetMap"; null se as coordenadas forem inválidas. */
export function buildOsmLink(point: Pick<GeoPoint, "lat" | "lon">): string | null {
  const { lat, lon } = point;
  if (!validCoord(lat, lon)) return null;
  return `https://www.openstreetmap.org/?mlat=${coord(lat)}&mlon=${coord(lon)}#map=17/${coord(lat)}/${coord(lon)}`;
}
