import { describe, expect, it } from "vitest";
import { mesclarMonitorando, mesclarQuemVotei, validar } from "../lib/escolhas-conta";
import type { Escolha } from "../lib/quem-votei";

const lula: Escolha = { id: "executivo-presidente", nome: "Lula", tipo: "executivo", eleito: true, fotoUrl: null, partido: "PT", situacao: "Eleito em 2026", href: "/executivos/presidente", numero: "13" };
const kiko: Escolha = { id: "kiko-celeguim-sp", nome: "Kiko Celeguim", tipo: "politico", eleito: true, fotoUrl: "https://www.camara.leg.br/x.jpg", partido: "PT-SP", situacao: "Eleito em 2026", href: "/p/kiko-celeguim-sp" };
const p = (id: string, desde: string, base = false) => ({ id, nome: id, desde, base });

describe("escolhas na conta: o que o servidor aceita", () => {
  const ok = { monitorando: { pessoas: [p("a", "2026-11-01")], vistos: ["voto:1"] }, quemVotei: { 2026: { uf: "SP", escolhas: { presidente: [lula] } } } };
  it("aceita o formato do navegador", () => expect(validar(ok)).not.toBeNull());
  it.each([
    ["sem monitorando", { quemVotei: {} }],
    ["pessoa sem id", { monitorando: { pessoas: [{ nome: "x", desde: "2026-11-01", base: false }], vistos: [] }, quemVotei: {} }],
    ["cargo que não existe", { monitorando: { pessoas: [], vistos: [] }, quemVotei: { 2026: { uf: null, escolhas: { rei: [lula] } } } }],
    ["três senadores", { monitorando: { pessoas: [], vistos: [] }, quemVotei: { 2026: { uf: null, escolhas: { senador: [kiko, kiko, kiko] } } } }],
    ["ano que não é ano", { monitorando: { pessoas: [], vistos: [] }, quemVotei: { abc: { uf: null, escolhas: {} } } }],
    ["grande demais", { monitorando: { pessoas: [], vistos: Array.from({ length: 19000 }, (_, i) => `voto:${"x".repeat(20)}${i}`) }, quemVotei: {} }],
  ])("recusa %s", (_, corpo) => expect(validar(corpo)).toBeNull());
});

describe("escolhas na conta: somar o navegador com a conta (primeira vez no aparelho)", () => {
  it("Monitorando: todas as pessoas, a data mais antiga e tudo o que já foi visto", () => {
    const r = mesclarMonitorando(
      { pessoas: [p("a", "2026-11-10"), p("b", "2026-11-12")], vistos: ["v1", "v2"] },
      { pessoas: [p("a", "2026-11-01", true), p("c", "2026-11-05", true)], vistos: ["v2", "v3"] },
    );
    expect(r.pessoas.map((x) => x.id).sort()).toEqual(["a", "b", "c"]);
    expect(r.pessoas.find((x) => x.id === "a")).toEqual(p("a", "2026-11-01", true));
    expect(r.vistos.sort()).toEqual(["v1", "v2", "v3"]);
  });
  it("Quem votei: a conta vale por cargo; o navegador só preenche o que falta", () => {
    const r = mesclarQuemVotei(
      { 2026: { uf: "RJ", escolhas: { presidente: [lula], deputado_federal: [kiko] } } },
      { 2026: { uf: "SP", escolhas: { presidente: [], deputado_federal: [{ ...kiko, id: "outro" }] } } },
    );
    expect(r[2026]!.uf).toBe("SP");
    expect(r[2026]!.escolhas.presidente).toEqual([lula]);
    expect(r[2026]!.escolhas.deputado_federal![0]!.id).toBe("outro");
  });
  it("sem nada na conta, fica o que estava no navegador", () => {
    const local = { 2026: { uf: "SP", escolhas: { presidente: [lula] } } };
    expect(mesclarQuemVotei(local, {})).toEqual(local);
  });
});
