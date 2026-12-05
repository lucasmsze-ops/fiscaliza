import { describe, expect, it } from "vitest";
import { desafio, voltaSegura } from "../lib/conta";

describe("login com o Google", () => {
  it("desafio PKCE S256 (vetor do RFC 7636, apêndice B)", () => {
    expect(desafio("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
  it.each([
    ["/monitorando", "/monitorando"], ["/p/kiko-celeguim-sp?aba=votos", "/p/kiko-celeguim-sp?aba=votos"],
    ["//evil.com", "/"], ["/\\evil.com", "/"], ["https://evil.com", "/"], ["/auth/sair", "/"], [null, "/"], ["", "/"],
  ])("volta depois de entrar: %s → %s", (v, esperado) => {
    expect(voltaSegura(v)).toBe(esperado);
  });
});
