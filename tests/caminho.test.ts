import { describe, expect, it } from "vitest";
import { caminho, materiaVotada, type Tramitacao } from "../lib/caminho";

const base: Tramitacao = { materia: "PL 2338/2023", origem: "senado", conclusiva: false, regime: "Urgência (Art. 155, RICD)", norma: null, voltou: false };
const resumo = (ps: ReturnType<typeof caminho>) => ps!.map((p) => `${p.estado}: ${p.titulo}${p.detalhe ? ` (${p.detalhe})` : ""}`);

describe("caminho da matéria (E23zc)", () => {
  it("PL 2338/2023 (do Senado) na pauta da Câmara de 21/12", () => {
    expect(resumo(caminho(base, { casa: "camara", tipo: "pauta", data: "2026-12-21" }))).toEqual([
      "feito: Senado: comissões e Plenário",
      "agora: Câmara: revisão, em comissões e no Plenário (Na pauta do Plenário de 21/12, em regime de urgência.)",
      "talvez: Se a Câmara mudar o texto, as mudanças voltam ao Senado",
      "falta: Presidente da República: sanciona ou veta, em até 15 dias úteis (Se vetar, o Congresso decide se mantém o veto (art. 66).)",
      "falta: Vira lei, publicada no Diário Oficial",
    ]);
  });

  it("aprovado na Casa de origem: o próximo é a revisão", () => {
    const ps = caminho({ ...base, materia: "PLP 226/2025", origem: "camara", regime: null }, { casa: "camara", tipo: "votacao", data: "2026-12-16", resultado: "aprovada", principal: true, turno: null })!;
    expect(ps.map((p) => p.estado)).toEqual(["feito", "proximo", "talvez", "falta", "falta"]);
    expect(ps[0]!.detalhe).toBe("Aprovada no Plenário em 16/12.");
  });

  it("PEC: 1º turno aprovado ainda é a etapa atual; rejeição encerra o caminho", () => {
    const pec = { ...base, materia: "PEC 26/2026", origem: "camara" as const };
    expect(caminho(pec, { casa: "camara", tipo: "votacao", data: "2026-12-10", resultado: "aprovada", principal: true, turno: 1 })![0]).toMatchObject({ estado: "agora", detalhe: "1º turno aprovado em 10/12; falta o 2º turno." });
    const rej = caminho(pec, { casa: "camara", tipo: "votacao", data: "2026-12-10", resultado: "rejeitada", principal: true, turno: 1 })!;
    expect(rej).toHaveLength(1);
    expect(rej[0]!.estado).toBe("parou");
  });

  it("já virou norma: tudo feito, com a norma no fim (EC 143, a PEC 26/2026)", () => {
    const ps = caminho({ ...base, materia: "PEC 26/2026", norma: "Emenda Constitucional nº 143 de 11/12/2026" }, { casa: "camara", tipo: "votacao", data: "2026-12-11", resultado: "aprovada", principal: true, turno: 2 })!;
    expect(ps.every((p) => p.estado === "feito")).toBe(true);
    expect(ps.at(-1)!.detalhe).toBe("Emenda Constitucional nº 143 de 11/12/2026");
  });

  it("a revisora mudou e devolveu: a etapa atual é a volta", () => {
    const ps = caminho({ ...base, origem: "camara", voltou: true }, { casa: "camara", tipo: "pauta", data: "2026-12-21" })!;
    expect(resumo(ps).slice(0, 3)).toEqual([
      "feito: Câmara: comissões e Plenário",
      "feito: Senado: revisão, em comissões e no Plenário",
      "agora: Câmara: vota as mudanças feitas pelo Senado (Na pauta do Plenário de 21/12, em regime de urgência.)",
    ]);
  });

  it("sem origem conhecida, sem caminho; tipos sem regra fixa também não", () => {
    expect(caminho({ ...base, origem: null }, { casa: "camara", tipo: "pauta", data: "2026-12-21" })).toBeNull();
    expect(caminho({ ...base, materia: "REQ 4705/2026" }, { casa: "camara", tipo: "pauta", data: "2026-12-21" })).toBeNull();
  });

  it("matéria votada: a apensada que a descrição oficial nomeia", () => {
    expect(materiaVotada("Aprovada, em segundo turno, a Proposta de Emenda à Constituição nº 26, de 2026. Sim: 362; Não: 121", "PEC 287/2016")).toBe("PEC 26/2026");
    expect(materiaVotada("Aprovado o Projeto de Lei nº 1.087, de 2025. Sim: 300", "PL 1087/2025")).toBe("PL 1087/2025");
    expect(materiaVotada("Rejeitado o Requerimento. Sim: 107; Não: 285", "PEC 287/2016")).toBe("PEC 287/2016");
  });
});
