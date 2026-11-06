import { describe, it, expect, vi, afterEach } from "vitest";
import { buildThermalHTML, printThermalHTML, ticketTrackingUrl } from "./thermalTicket";

afterEach(() => { delete window.electronAPI; vi.restoreAllMocks(); document.querySelectorAll("iframe").forEach((f) => f.remove()); });

const base = { ticketNumber: "D007P", serviceName: "Doação", isPriority: true, priorityName: "Agendado · Prioritário", ticketUrl: "", qrSvgHTML: "<svg id='qr'></svg>" };

describe("thermalTicket", () => {
  it("monta o HTML da bobina com senha, prioridade, nome e QR", () => {
    const html = buildThermalHTML({ ...base, customerName: "MARIA" });
    expect(html).toContain("D007P");
    expect(html).toContain("Agendado · Prioritário");
    expect(html).toContain("MARIA");
    expect(html).toContain("<svg id='qr'></svg>");
  });

  it("escapa texto vindo de dados e omite prioridade/nome quando não há", () => {
    const html = buildThermalHTML({ ...base, isPriority: false, customerName: "<img src=x onerror=alert(1)>" });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).not.toContain("priority-badge\">");
  });

  it("monta a URL de acompanhamento", () => {
    expect(ticketTrackingUrl(9)).toBe("https://sga.fsph.se.gov.br/#/ticket/9");
  });

  it("imprime pelo Electron quando existe", async () => {
    const printTicket = vi.fn().mockResolvedValue({ success: true });
    window.electronAPI = { printTicket };
    await expect(printThermalHTML("<html/>")).resolves.toEqual({ success: true });
    expect(printTicket).toHaveBeenCalledWith("<html/>");
  });

  it("sem Electron usa um iframe e a impressão do navegador", async () => {
    const print = vi.fn();
    const orig = document.body.appendChild.bind(document.body);
    vi.spyOn(document.body, "appendChild").mockImplementation((node: Node) => {
      const r = orig(node);
      if (node instanceof HTMLIFrameElement && node.contentWindow) {
        node.contentWindow.print = print;
        node.contentWindow.focus = vi.fn();
        node.onload?.(new Event("load"));
      }
      return r;
    });
    await expect(printThermalHTML("<html/>")).resolves.toEqual({ success: true });
    expect(print).toHaveBeenCalled();
  });
});
