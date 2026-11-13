import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { clearCepCache } from "@/services/cepService";
import { resetGeocodeState } from "@/services/geocodeService";
import { services, units } from "../testFixtures";
import { LocationStep, PeriodStep } from "./CampanhaSteps";
import { useCampanhaForm } from "./useCampanhaForm";

// jsdom não implementa estes métodos usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const VIACEP = { cep: "01310-100", logradouro: "Avenida Paulista", bairro: "Bela Vista", localidade: "São Paulo", uf: "SP" };
const GEO_HOUSE = [{ lat: "-23.5614", lon: "-46.6559", place_rank: 30 }];

const Harness: React.FC = () => {
  const { form, errors, patch } = useCampanhaForm(null);
  return <LocationStep form={form} errors={errors} patch={patch} units={units} services={services} />;
};

let fetchMock: ReturnType<typeof vi.fn>;
const routes = (cep: () => Response | Promise<Response>, geo: () => Response | Promise<Response> = () => json(GEO_HOUSE)) => {
  fetchMock.mockImplementation(async (url: string) => (url.startsWith("https://viacep.com.br/") ? cep() : geo()));
};
const urls = () => fetchMock.mock.calls.map((c) => c[0] as string);
const field = (label: string | RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string | RegExp, value: string) => fireEvent.change(field(label), { target: { value } });
const status = () => document.getElementById("campanha-zip-status")!;

beforeEach(() => {
  clearCepCache();
  resetGeocodeState();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("etapa Local: endereço com CEP (ViaCEP) e mapa", () => {
  it("não tem mais latitude/longitude; tem Complemento e os campos de endereço", () => {
    render(<Harness />);
    expect(screen.queryByLabelText(/Latitude/)).toBeNull();
    expect(screen.queryByLabelText(/Longitude/)).toBeNull();
    for (const l of ["CEP", "Logradouro", "Número", "Complemento", "Bairro", "Cidade", "UF"]) expect(field(l)).toBeInTheDocument();
    type("Complemento", "Sala 2");
    expect(field("Complemento").value).toBe("Sala 2");
  });

  it("máscara 00000-000 e nenhuma consulta antes dos 8 dígitos", () => {
    render(<Harness />);
    type("CEP", "0131010");
    expect(field("CEP").value).toBe("01310-10");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("8 dígitos: consulta o ViaCEP, preenche os campos vazios, avisa na região aria-live e leva o foco ao Número", async () => {
    routes(() => json(VIACEP));
    render(<Harness />);
    field("CEP").focus();
    type("CEP", "01310100");
    expect(status()).toHaveAttribute("aria-live", "polite");
    await waitFor(() => expect(field("Logradouro").value).toBe("Avenida Paulista"));
    expect(field("Bairro").value).toBe("Bela Vista");
    expect(field("Cidade").value).toBe("São Paulo");
    expect(field("UF").value).toBe("SP");
    expect(status()).toHaveTextContent(/Endereço atualizado pelo CEP/);
    expect(document.activeElement).toBe(field("Número"));
    expect(urls()[0]).toBe("https://viacep.com.br/ws/01310100/json/");
    // fim da busca de CEP localiza no mapa (uma requisição ao Nominatim)
    expect(await screen.findByTitle(/Mapa do OpenStreetMap/)).toBeInTheDocument();
    expect(urls().filter((u) => u.includes("nominatim"))).toHaveLength(1);
  });

  it("trocar o CEP atualiza logradouro, bairro, cidade e UF (campanha já com endereço) e mantém número/complemento", async () => {
    routes(() => json(VIACEP));
    render(<Harness />);
    type("Cidade", "Campinas");
    type("Logradouro", "Rua Antiga");
    type("Número", "77");
    type("CEP", "01310-100");
    await waitFor(() => expect(field("Logradouro").value).toBe("Avenida Paulista"));
    expect(field("Cidade").value).toBe("São Paulo");
    expect(field("Bairro").value).toBe("Bela Vista");
    expect(field("UF").value).toBe("SP");
    expect(field("Número").value).toBe("77");
    expect(status()).toHaveTextContent(/Endereço atualizado pelo CEP \(Logradouro, Bairro, Cidade, UF\)/);
    // a busca de CEP localiza no mapa com o endereço NOVO
    await screen.findByTitle(/Mapa do OpenStreetMap/);
    expect(urls().filter((u) => u.includes("nominatim"))[0]).toContain(encodeURIComponent("Avenida Paulista").replace(/%20/g, "+"));
  });

  it("valor igual ao do CEP (mesmo sem acento/caixa) não é reescrito", async () => {
    routes(() => json(VIACEP));
    render(<Harness />);
    type("Cidade", "sao paulo");
    type("CEP", "01310100");
    await waitFor(() => expect(field("Bairro").value).toBe("Bela Vista"));
    expect(field("Cidade").value).toBe("sao paulo");
    expect(status()).not.toHaveTextContent(/Cidade\)/);
  });

  it("CEP genérico de cidade (sem logradouro): preenche cidade/UF, pede o logradouro e foca nele; campos seguem editáveis", async () => {
    routes(() => json({ localidade: "Itu", uf: "SP", logradouro: "", bairro: "" }), () => json([]));
    render(<Harness />);
    field("CEP").focus();
    type("CEP", "13300000");
    await waitFor(() => expect(field("Cidade").value).toBe("Itu"));
    expect(status()).toHaveTextContent(/informe o logradouro/);
    expect(document.activeElement).toBe(field("Logradouro"));
    type("Logradouro", "Rua X");
    expect(field("Logradouro").value).toBe("Rua X");
  });

  it("CEP inexistente ({erro:true}): mensagem, nada preenchido, sem mapa, foco permanece no CEP", async () => {
    routes(() => json({ erro: true }));
    render(<Harness />);
    field("CEP").focus();
    type("CEP", "99999999");
    await waitFor(() => expect(status()).toHaveTextContent(/CEP não encontrado/));
    expect(field("Logradouro").value).toBe("");
    expect(document.activeElement).toBe(field("CEP"));
    expect(urls().some((u) => u.includes("nominatim"))).toBe(false);
  });

  it("falha de rede: mensagem de erro e tudo continua editável", async () => {
    routes(() => { throw new TypeError("Failed to fetch"); });
    render(<Harness />);
    type("CEP", "01310100");
    await waitFor(() => expect(status()).toHaveTextContent(/Não foi possível consultar o CEP agora/));
    type("Cidade", "Manual");
    expect(field("Cidade").value).toBe("Manual");
  });

  it("botão Buscar CEP: com CEP incompleto avisa (sem rede); com CEP completo digitado de colar/autopreencher consulta", async () => {
    routes(() => json(VIACEP));
    render(<Harness />);
    type("CEP", "0131");
    fireEvent.click(screen.getByRole("button", { name: /Buscar CEP/ }));
    await waitFor(() => expect(status()).toHaveTextContent(/Informe os 8 dígitos do CEP/));
    expect(fetchMock).not.toHaveBeenCalled();
    type("CEP", "01310100");
    await waitFor(() => expect(field("Logradouro").value).toBe("Avenida Paulista"));
    type("Logradouro", "");
    fireEvent.click(screen.getByRole("button", { name: /Buscar CEP/ }));
    await waitFor(() => expect(field("Logradouro").value).toBe("Avenida Paulista"));
  });

  it("apagar dígitos limpa a mensagem do CEP", async () => {
    routes(() => json({ erro: true }));
    render(<Harness />);
    type("CEP", "99999999");
    await waitFor(() => expect(status()).toHaveTextContent(/CEP não encontrado/));
    type("CEP", "9999999");
    expect(status()).toBeEmptyDOMElement();
  });

  it("mapa: só geocodifica ao clicar em Ver no mapa (digitar não consulta o Nominatim)", async () => {
    routes(() => json(VIACEP));
    render(<Harness />);
    type("Cidade", "São Paulo");
    type("UF", "SP");
    type("Logradouro", "Rua A");
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ver no mapa" }));
    expect(await screen.findByTitle(/Mapa do OpenStreetMap/)).toBeInTheDocument();
    expect(urls()).toHaveLength(1);
    expect(urls()[0]).toContain("nominatim.openstreetmap.org");
  });
});

const unitsAddr = [{ id: 1, name: "Hemocentro", address: "Rua A, 100 - Centro" }, { id: 2, name: "Unidade Norte" }];
const InheritHarness: React.FC<{ onMount?: boolean }> = ({ onMount = true }) => {
  const { form, errors, patch } = useCampanhaForm(null, { unitId: 1 });
  return <LocationStep form={form} errors={errors} patch={patch} units={unitsAddr} services={services} inheritOnMount={onMount} />;
};

describe("etapa Local: endereço herdado da unidade", () => {
  it("unidade fixa com endereço vazio herda o da unidade, mostra a nota e deixa editar", () => {
    render(<InheritHarness />);
    expect(field("Logradouro").value).toBe("Rua A, 100 - Centro");
    expect(screen.getByText("Endereço herdado da unidade Hemocentro (edite se necessário).")).toBeInTheDocument();
    type("Logradouro", "Rua B");
    expect(screen.queryByText(/Endereço herdado da unidade/)).toBeNull();
    expect(field("Logradouro").value).toBe("Rua B");
  });

  it("sem inheritOnMount (edição) não mexe no endereço", () => {
    render(<InheritHarness onMount={false} />);
    expect(field("Logradouro").value).toBe("");
  });
});

describe("etapa Período: data e horário", () => {
  const Period: React.FC = () => {
    const { form, errors, patch } = useCampanhaForm(null);
    return <PeriodStep form={form} errors={errors} patch={patch} />;
  };

  it("agrupa em Período da campanha e Período das inscrições, com horário fixo em início/fim", () => {
    render(<Period />);
    expect(screen.getByRole("group", { name: "Período da campanha" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Período das inscrições" })).toBeInTheDocument();
    expect(field(/Horário: início/)).toHaveValue("00:00");
    expect(field(/Horário: início/)).toHaveAttribute("readonly");
    expect(field(/Horário: fim/)).toHaveValue("23:59");
  });

  it("inscrições: hora só habilita com data; data sem hora vale 00:00 e a hora altera o valor", () => {
    render(<Period />);
    expect(field(/Horário: abertura/)).toBeDisabled();
    type("Abertura das inscrições", "2026-11-05");
    expect(field(/Horário: abertura/)).toHaveValue("00:00");
    type(/Horário: abertura/, "08:30");
    expect(field("Abertura das inscrições").value).toBe("2026-11-05");
    expect(field(/Horário: abertura/)).toHaveValue("08:30");
    type("Abertura das inscrições", "");
    expect(field(/Horário: abertura/)).toBeDisabled();
  });
});
