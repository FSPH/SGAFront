import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadBlob, downloadText } from "./downloadFile";

describe("downloadFile", () => {
  afterEach(() => vi.restoreAllMocks());

  it("cria o link, clica, remove e libera a URL depois de um atraso", () => {
    vi.useFakeTimers();
    const create = vi.fn(() => "blob:abc");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("a.txt");
      expect(this.href).toContain("blob:abc");
    });
    downloadBlob(new Blob(["x"]), "a.txt");
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith("blob:abc");
    expect(document.querySelector("a[download]")).toBeNull();
    vi.useRealTimers();
  });

  it("downloadText embrulha o texto em Blob com o MIME", () => {
    const create = vi.fn((_b: Blob) => "blob:t");
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadText("oi", "b.csv", "text/csv");
    expect(create.mock.calls[0][0].type).toBe("text/csv");
  });
});
