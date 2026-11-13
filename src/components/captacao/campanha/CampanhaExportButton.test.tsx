import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as dl from "@/lib/downloadFile";
import { CampanhaExportButton } from "./CampanhaExportButton";
import { makeListItem } from "./testFixtures";

describe("CampanhaExportButton", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("baixa o CSV com código e data no nome", () => {
    const spy = vi.spyOn(dl, "downloadText").mockImplementation(() => {});
    render(<CampanhaExportButton items={[makeListItem()]} code="MUTIRAO-VERAO" />);
    fireEvent.click(screen.getByRole("button", { name: /exportar csv/i }));
    const [content, name, mime] = spy.mock.calls[0];
    expect(name).toMatch(/^campanha-MUTIRAO-VERAO-\d{8}\.csv$/);
    expect(mime).toContain("text/csv");
    expect(content.startsWith("﻿Nome;")).toBe(true);
  });

  it("na lista usa nome genérico e fica desabilitado sem itens", () => {
    const spy = vi.spyOn(dl, "downloadText").mockImplementation(() => {});
    const { rerender } = render(<CampanhaExportButton items={[]} />);
    expect(screen.getByRole("button", { name: /exportar csv/i })).toBeDisabled();
    rerender(<CampanhaExportButton items={[makeListItem()]} />);
    fireEvent.click(screen.getByRole("button", { name: /exportar csv/i }));
    expect(spy.mock.calls[0][1]).toMatch(/^campanhas-\d{8}\.csv$/);
  });
});
