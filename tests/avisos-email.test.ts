import { describe, expect, it } from "vitest";
import { avisoPauta, avisoResultado, diaPorExtenso, regraCurta } from "../lib/avisos-email";

const item = { casa: "camara" as const, data: "2026-12-11", hora: "10:36", sessao: "Sessão Deliberativa", materia: "PEC 287/2016", ementa: "Altera os arts. 37, 40, 109, 149, 167, 195, 201 e 203 da Constituição, para dispor sobre a seguridade social, estabelece regras de transição e dá outras providências.", urlOficial: "https://www.camara.leg.br/evento-legislativo/85725" };

describe("avisos por e-mail (E23zc)", () => {
  it("dia por extenso e regra curta", () => {
    expect(diaPorExtenso("2026-12-11")).toBe("sexta-feira, 11 de dezembro");
    expect(regraCurta("PEC 287/2016", "camara")).toContain("308");
    expect(regraCurta("PLP 1/2026", "senado")).toContain("41");
  });

  it("véspera e dia dizem 'está na pauta', nunca 'vai ser votado'", () => {
    for (const q of ["vespera", "dia"] as const) {
      const e = avisoPauta(q, item, [], "https://x", "https://x/c");
      expect(e.assunto).toBe(`${q === "vespera" ? "Amanhã" : "Hoje"} na pauta da Câmara: PEC 287/2016`);
      expect(e.texto + e.html).not.toMatch(/vai ser votad/);
      expect(e.html).toContain("marcada para 10h36");
    }
  });

  it("resultado: placar do caso real (PEC 287/2016, 2º turno) e o voto de quem não votou", () => {
    const e = avisoResultado({
      casa: "camara", data: "2026-12-11", proposicao: "PEC 287/2016", ementa: item.ementa, resultado: "aprovada", votado: "texto principal, 2º turno",
      contagem: { sim: 362, nao: 121, abstencao: 2, obstrucao: 0, outros: 1, naoVotou: 27 }, necessarios: 308, href: "/votacoes/camara-2119881-454", urlOficial: "https://x/v",
      monitorados: [{ nome: "Guilherme Derrite", partidoUf: "PP-SP", href: "/p/guilherme-derrite-sp", voto: "nao" }, { nome: "Delegada Ione", partidoUf: "PL-MG", href: "/p/delegada-ione-mg", voto: "ausente" }],
      outrasNoDia: 9,
    }, "https://x", "https://x/c");
    expect(e.assunto).toBe("Aprovada na Câmara: PEC 287/2016 (texto principal, 2º turno)");
    expect(e.texto).toContain("Sim 362 · Não 121 · Abstenção 2 · Não votaram 27");
    expect(e.texto).toContain("Precisava de 308 votos Sim; teve 362.");
    expect(e.texto).toContain("- Delegada Ione (PL-MG): não votou");
    expect(e.html).toContain('width="71%"'); // 362 de 513 cadeiras
    expect(e.html).not.toContain("Obstrução");
  });
});
