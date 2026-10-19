import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { KpiCard } from "./KpiCard";
import { variationTone } from "./kpiLogic";
import type { Kpi } from "@/shared/types";

afterEach(cleanup);

const base: Kpi = {
  key: "wait_avg",
  label: "Espera média",
  unit: "min",
  value: 12.5,
  status: "ok",
  polarity: "lower_better",
  formula: "média(1ª chamada - emissão)",
  variationPct: -10,
  sampleSize: 40,
};

describe("variationTone (polaridade)", () => {
  it("lower_better: queda é boa, alta é ruim", () => {
    expect(variationTone("lower_better", -5)).toBe("good");
    expect(variationTone("lower_better", 5)).toBe("bad");
  });
  it("higher_better: alta é boa, queda é ruim", () => {
    expect(variationTone("higher_better", 5)).toBe("good");
    expect(variationTone("higher_better", -5)).toBe("bad");
  });
  it("neutral, zero e nulo são neutros", () => {
    expect(variationTone("neutral", 50)).toBe("neutral");
    expect(variationTone("lower_better", 0)).toBe("neutral");
    expect(variationTone("lower_better", null)).toBe("neutral");
  });
});

describe("KpiCard estados", () => {
  it("ok: valor formatado, variação com tom e fórmula acessível", () => {
    render(<KpiCard kpi={base} label="x" />);
    expect(screen.getByText("12,5 min")).toBeInTheDocument();
    expect(screen.getByText("-10,0%").closest("p")).toHaveAttribute("data-tone", "good");
    expect(screen.getByText(/Fórmula: média/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Como Espera média é calculado/ })).toBeInTheDocument();
  });

  it("variação ruim por polaridade (higher_better caindo)", () => {
    render(<KpiCard kpi={{ ...base, polarity: "higher_better", unit: "pct", value: 80, variationPct: -3 }} label="x" />);
    expect(screen.getByText("-3,0 p.p.").closest("p")).toHaveAttribute("data-tone", "bad");
  });

  it("loading: skeleton com aria-busy e sem valor", () => {
    const { container } = render(<KpiCard label="Espera" loading />);
    expect(container.querySelector("[aria-busy='true']")).toBeTruthy();
    expect(screen.queryByText("0")).toBeNull();
  });

  it("erro: alerta e retry", () => {
    const retry = vi.fn();
    render(<KpiCard label="Espera" error="Falha de rede" onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Falha de rede");
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("sem_dados: mostra traço e motivo, nunca 0", () => {
    render(<KpiCard kpi={{ ...base, status: "sem_dados", value: null, reason: "amostra < 5", variationPct: null }} label="x" />);
    expect(screen.getByText(/Sem dados: amostra < 5/)).toBeInTheDocument();
    expect(screen.queryByText(/min/)).toBeNull();
    expect(screen.queryByText("0")).toBeNull();
  });

  it("indisponível: rótulo distinto de sem dados", () => {
    render(<KpiCard kpi={{ ...base, key: "rating_avg", status: "indisponivel", value: null, reason: "Avaliação não é coletada" }} label="x" />);
    expect(screen.getByText("Indisponível")).toBeInTheDocument();
    expect(screen.getByText("Avaliação não é coletada")).toBeInTheDocument();
    expect(screen.queryByText(/Sem dados/)).toBeNull();
  });

  it("zero legítimo é exibido (status ok)", () => {
    render(<KpiCard kpi={{ ...base, unit: "count", value: 0, variationPct: null }} label="x" />);
    expect(screen.getByText("0")).toBeInTheDocument();
  });
});
