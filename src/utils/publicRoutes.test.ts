import { describe, it, expect } from "vitest";
import { isPublicPath } from "./publicRoutes";

describe("isPublicPath", () => {
  it.each(["/agendar", "/agendar/doacao-centro", "/agendar/agendamento/abc", "/ticket/9", "/display", "/totem/1"])(
    "%s é pública",
    (p) => expect(isPublicPath(p)).toBe(true),
  );
  it.each(["/", "/admin", "/captacao/agendas", "/agendarx", "/operator"])("%s exige sessão", (p) => expect(isPublicPath(p)).toBe(false));
});
