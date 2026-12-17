import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { FormattedText } from "./safeMarkdown";

afterEach(cleanup);

const html = (text: string, allowLinks = false) => render(<FormattedText text={text} allowLinks={allowLinks} />).container.innerHTML;

describe("FormattedText", () => {
  it("negrito, itálico e aninhamento", () => {
    expect(html("a **forte** e *leve*")).toContain("<strong>forte</strong>");
    expect(html("a **forte** e *leve*")).toContain("<em>leve</em>");
    expect(html("**negrito com *itálico* dentro**")).toContain("<strong>negrito com <em>itálico</em> dentro</strong>");
  });

  it("texto antigo (sem marcações) fica igual, preservando quebras de linha e parágrafos", () => {
    const { container } = render(<FormattedText text={"linha 1\nlinha 2\n\nsegundo parágrafo"} />);
    expect(container.querySelectorAll("p")).toHaveLength(2);
    expect(container.querySelectorAll("br")).toHaveLength(1);
    expect(container).toHaveTextContent("linha 1linha 2segundo parágrafo");
  });

  it("asteriscos soltos, multiplicação e marcador sem fechamento não formatam", () => {
    expect(html("2 * 3 * 4")).not.toContain("<em>");
    expect(html("preço * valor")).not.toContain("<em>");
    expect(html("**aberto sem fechar")).not.toContain("<strong>");
  });

  it("lista com '- item' vira <ul>; mistura com parágrafo", () => {
    const { container } = render(<FormattedText text={"Antes\n- um\n- **dois**\nDepois"} />);
    expect(container.querySelectorAll("li")).toHaveLength(2);
    expect(container.querySelector("li strong")?.textContent).toBe("dois");
    expect(container).toHaveTextContent("AntesumdoisDepois");
  });

  it("nunca renderiza HTML cru (script, img com onerror, entidades)", () => {
    const evil = '<script>alert(1)</script><img src=x onerror="alert(2)"> **<b>x</b>**';
    const { container } = render(<FormattedText text={evil} allowLinks />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toContain("<script>alert(1)</script>");
  });

  it("links só quando permitido e só http(s); javascript:/data: ficam como texto", () => {
    expect(html("[site](https://fsph.example/a?b=1)", true)).toContain('href="https://fsph.example/a?b=1"');
    cleanup();
    render(<FormattedText text="[site](https://fsph.example)" allowLinks />);
    const a = screen.getByRole("link", { name: "site" });
    expect(a).toHaveAttribute("target", "_blank");
    expect(a.getAttribute("rel")).toContain("noopener");
    cleanup();
    expect(html("[site](https://fsph.example)", false)).not.toContain("<a");
    expect(html("[x](javascript:alert(1))", true)).not.toContain("<a");
    expect(html("[x](data:text/html,<b>)", true)).not.toContain("<a");
  });

  it("texto vazio não quebra", () => {
    expect(html("")).toBe('<div></div>');
  });
});
