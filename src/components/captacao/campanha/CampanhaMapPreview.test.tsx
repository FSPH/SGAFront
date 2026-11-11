import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { resetGeocodeState, type AddressParts } from "@/services/geocodeService";
import { CampanhaMapPreview } from "./CampanhaMapPreview";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const FULL: AddressParts = { street: "Avenida Paulista", number: "1000", district: "Bela Vista", city: "São Paulo", state: "SP", zip: "01310-100" };
/** Só cidade/UF: gera uma única consulta (sem esperar o intervalo entre fallbacks). */
const CITY_ONLY: AddressParts = { street: "", number: "", district: "", city: "São Paulo", state: "SP", zip: "" };
const HOUSE = [{ lat: "-23.5614", lon: "-46.6559", place_rank: 30 }];
const CITY = [{ lat: "-23.55", lon: "-46.63", place_rank: 16 }];

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetGeocodeState();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const click = () => fireEvent.click(screen.getByRole("button", { name: /Ver no mapa|Atualizar mapa/ }));

describe("CampanhaMapPreview", () => {
  it("antes de qualquer ação: só o botão e o texto de ajuda; nenhuma requisição, nenhum iframe", () => {
    render(<CampanhaMapPreview address={FULL} />);
    expect(screen.getByText("O mapa é só para conferir o endereço; as coordenadas não são salvas.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver no mapa" })).toHaveAttribute("type", "button");
    expect(screen.queryByTitle(/Mapa do OpenStreetMap/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("endereço insuficiente: avisa e não chama a rede", () => {
    render(<CampanhaMapPreview address={{ ...CITY_ONLY, city: "", state: "" }} />);
    click();
    expect(screen.getByText(/Informe o CEP ou, no mínimo, a cidade e a UF/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sucesso: iframe do OpenStreetMap com title acessível, atribuição e link seguro; sem aviso de aproximação", async () => {
    fetchMock.mockImplementation(async () => json(HOUSE));
    render(<CampanhaMapPreview address={FULL} />);
    click();
    const frame = await screen.findByTitle(/Mapa do OpenStreetMap/);
    const src = new URL(frame.getAttribute("src")!);
    expect(src.origin + src.pathname).toBe("https://www.openstreetmap.org/export/embed.html");
    expect(src.searchParams.get("marker")).toBe("-23.561400,-46.655900");
    expect(frame.getAttribute("sandbox")).not.toMatch(/allow-top-navigation|allow-forms/);
    expect(screen.getByText("© OpenStreetMap contributors")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Abrir no OpenStreetMap/ });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.openstreetmap\.org\/\?mlat=-23\.561400&mlon=-46\.655900/);
    expect(screen.queryByText(/Localização aproximada/)).toBeNull();
    expect(screen.getByRole("button", { name: "Atualizar mapa" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("resultado de baixa precisão: mostra o mapa com o aviso de localização aproximada", async () => {
    fetchMock.mockImplementation(async () => json(CITY));
    render(<CampanhaMapPreview address={CITY_ONLY} />);
    click();
    expect(await screen.findByTitle(/Mapa do OpenStreetMap/)).toBeInTheDocument();
    expect(screen.getByText(/Localização aproximada/)).toBeInTheDocument();
  });

  it("sem resultado: pede para revisar o endereço e não mostra mapa", async () => {
    fetchMock.mockImplementation(async () => json([]));
    render(<CampanhaMapPreview address={CITY_ONLY} />);
    click();
    expect(await screen.findByText(/Revise o logradouro, o número, o bairro e o CEP/)).toBeInTheDocument();
    expect(screen.queryByTitle(/Mapa do OpenStreetMap/)).toBeNull();
  });

  it("erro de rede: mensagem amigável e dá para tentar de novo", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<CampanhaMapPreview address={CITY_ONLY} />);
    click();
    expect(await screen.findByText(/Não foi possível consultar o mapa agora/)).toBeInTheDocument();
    fetchMock.mockImplementation(async () => json(HOUSE));
    click();
    // a nova tentativa respeita o intervalo mínimo (1 req/s) da política do Nominatim
    expect(await screen.findByTitle(/Mapa do OpenStreetMap/, {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it("durante a busca: status 'Localizando…' na região aria-live e clique repetido não duplica a requisição", async () => {
    let release!: (r: Response) => void;
    fetchMock.mockImplementation(() => new Promise<Response>((r) => { release = r; }));
    render(<CampanhaMapPreview address={CITY_ONLY} />);
    click();
    expect(await screen.findByText("Localizando o endereço…")).toBeInTheDocument();
    expect(screen.getByText("Localizando o endereço…").parentElement).toHaveAttribute("aria-live", "polite");
    fireEvent.click(screen.getByRole("button", { name: /Ver no mapa/ }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release(json(CITY));
    await screen.findByTitle(/Mapa do OpenStreetMap/);
  });

  it("endereço alterado depois da busca: avisa que o mapa está desatualizado, sem geocodificar sozinho", async () => {
    fetchMock.mockImplementation(async () => json(HOUSE));
    const { rerender } = render(<CampanhaMapPreview address={FULL} />);
    click();
    await screen.findByTitle(/Mapa do OpenStreetMap/);
    rerender(<CampanhaMapPreview address={{ ...FULL, number: "1500" }} />);
    expect(screen.getByText(/O endereço foi alterado depois desta busca/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("locateSignal (fim da busca de CEP) localiza uma vez; mudar o endereço não dispara nada", async () => {
    fetchMock.mockImplementation(async () => json(HOUSE));
    const { rerender } = render(<CampanhaMapPreview address={FULL} locateSignal={0} />);
    rerender(<CampanhaMapPreview address={{ ...FULL, number: "2" }} locateSignal={0} />);
    expect(fetchMock).not.toHaveBeenCalled();
    rerender(<CampanhaMapPreview address={FULL} locateSignal={1} />);
    await screen.findByTitle(/Mapa do OpenStreetMap/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    rerender(<CampanhaMapPreview address={FULL} locateSignal={1} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it("não usa dangerouslySetInnerHTML: texto de endereço malicioso vira só texto na consulta codificada", async () => {
    fetchMock.mockImplementation(async () => json([]));
    render(<CampanhaMapPreview address={{ ...CITY_ONLY, city: '"><script>alert(1)</script>' }} />);
    click();
    await screen.findByText(/Revise o logradouro/);
    expect(document.querySelector("script")).toBeNull();
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin).toBe("https://nominatim.openstreetmap.org");
    expect(url.searchParams.get("q")).toContain("<script>");
  });
});
