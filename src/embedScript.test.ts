import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// O embed.js é servido como arquivo estático (public/); aqui roda dentro do jsdom como um site que o incorpora.
const code = readFileSync(resolve(__dirname, "../public/embed.js"), "utf-8");

// O script registra um listener de "message" por execução; removemos ao fim de cada teste para não acumular.
const added: Array<[string, EventListenerOrEventListenerObject]> = [];
const realAdd = window.addEventListener.bind(window);
vi.spyOn(window, "addEventListener").mockImplementation((t: string, l: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => {
  if (t === "message") added.push([t, l]);
  realAdd(t, l, o);
});

function run(attrs: Record<string, string>, html = '<div id="sga-agendamento"></div>') {
  document.body.innerHTML = html;
  const el = document.createElement("script");
  el.src = "https://sga.exemplo.gov.br/embed.js";
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(`data-${k}`, v);
  Object.defineProperty(document, "currentScript", { value: el, configurable: true });
  new Function(code)();
}
const frames = () => [...document.querySelectorAll("iframe")];

afterEach(() => { for (const [t, l] of added.splice(0)) window.removeEventListener(t, l); document.body.innerHTML = ""; Object.defineProperty(document, "currentScript", { value: null, configurable: true }); });

describe("embed.js", () => {
  it("quadro: cria o iframe no alvo, com a rota de hash e os parâmetros validados", () => {
    run({ alvo: "#sga-agendamento", formato: "quadro", cor: "#0f766e", cantos: "retos", consulta: "nao", inicio: "servico:7", largura: "420", fonte: "padrao" });
    const [f] = frames();
    expect(f.closest("#sga-agendamento")).not.toBeNull();
    const url = new URL(f.src.replace("/#/", "/"));
    expect(f.src.startsWith("https://sga.exemplo.gov.br/#/agendar/embed?")).toBe(true);
    const q = new URLSearchParams(f.src.split("?")[1]);
    expect(Object.fromEntries(q)).toMatchObject({ cor: "0f766e", cantos: "retos", consulta: "nao", inicio: "servico:7", fonte: "padrao" });
    expect(q.has("ff")).toBe(false);
    expect(f.style.width).toBe("420px");
    expect(url.hostname).toBe("sga.exemplo.gov.br");
  });
  it("valores inválidos caem no padrão (nada de HTML ou CSS do atributo vai para a URL)", () => {
    run({ alvo: "#sga-agendamento", formato: "quadro", cor: "red;}x{", cantos: "<b>", inicio: "http://evil", largura: "99999999" });
    const q = new URLSearchParams(frames()[0].src.split("?")[1]);
    expect(q.get("cor")).toBe("2563EB");
    expect(q.get("cantos")).toBe("suaves");
    expect(q.get("inicio")).toBe("todos");
    expect(frames()[0].style.width).toBe("100%");
  });
  it("alvo inexistente ou seletor inválido não quebra a página", () => {
    expect(() => run({ alvo: "#nao-existe", formato: "quadro" })).not.toThrow();
    expect(() => run({ alvo: "###", formato: "quadro" })).not.toThrow();
    expect(frames()).toHaveLength(0);
  });
  it("flutuante: botão fixo com o texto (como texto) e posição; abre a janela e fecha com Esc", () => {
    run({ formato: "flutuante", "texto-botao": "<img src=x onerror=alert(1)>Agendar", posicao: "esquerda", cor: "#7C3AED" }, "");
    const btn = document.querySelector("button")!;
    expect(btn.textContent).toBe("<img src=x onerror=alert(1)>Agendar");
    expect(btn.querySelector("img")).toBeNull();
    expect(btn.style.left).toBe("24px");
    btn.click();
    const dlg = document.getElementById("sga-agendamento-janela")!;
    expect(dlg.getAttribute("role")).toBe("dialog");
    expect(dlg.querySelector("iframe")).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.getElementById("sga-agendamento-janela")).toBeNull();
  });
  it("botão do próprio site: abre ao clicar em [data-sga-agendar]", () => {
    run({ formato: "botao" }, '<button data-sga-agendar><span>Agendar</span></button>');
    document.querySelector("span")!.click();
    expect(document.getElementById("sga-agendamento-janela")).not.toBeNull();
  });
  it("só confia em mensagens da origem do SGA: ajusta a altura (com limites) e repassa o aviso de conclusão", () => {
    run({ alvo: "#sga-agendamento", formato: "quadro" });
    const f = frames()[0];
    const send = (origin: string, data: unknown, source: unknown = f.contentWindow) => window.dispatchEvent(new MessageEvent("message", { origin, data, source: source as Window }));
    send("https://sga.exemplo.gov.br", { type: "sga:altura", height: 900 });
    expect(f.style.height).toBe("900px");
    send("https://evil.com", { type: "sga:altura", height: 100 });
    expect(f.style.height).toBe("900px");
    send("https://sga.exemplo.gov.br", { type: "sga:altura", height: 1 });
    expect(f.style.height).toBe("320px");
    send("https://sga.exemplo.gov.br", { type: "sga:altura", height: 1e9 });
    expect(f.style.height).toBe("5000px");
    const seen: unknown[] = [];
    const on = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener("sga:agendamento-concluido", on);
    send("https://sga.exemplo.gov.br", { type: "sga:agendamento-concluido", servico: "Doação", agenda: "HEMOSE", data: "2026-12-04", cpf: "123" });
    send("https://evil.com", { type: "sga:agendamento-concluido", servico: "x", agenda: "y", data: "z" });
    window.removeEventListener("sga:agendamento-concluido", on);
    expect(seen).toEqual([{ servico: "Doação", agenda: "HEMOSE", data: "2026-12-04" }]); // só os 3 campos; nada além
  });
  it("evento desligado (data-evento=nao): não repassa", () => {
    run({ alvo: "#sga-agendamento", formato: "quadro", evento: "nao" });
    const seen: unknown[] = [];
    const on = (e: Event) => seen.push(e);
    window.addEventListener("sga:agendamento-concluido", on);
    window.dispatchEvent(new MessageEvent("message", { origin: "https://sga.exemplo.gov.br", data: { type: "sga:agendamento-concluido" }, source: frames()[0].contentWindow as Window }));
    window.removeEventListener("sga:agendamento-concluido", on);
    expect(seen).toHaveLength(0);
  });
});
