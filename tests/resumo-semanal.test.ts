import { describe, expect, it } from "vitest";
import { MAXIMO_POR_TIPO, montarEmail, nomeLegivel, periodoPorExtenso, semanaAnterior, type BlocoPessoa } from "../lib/resumo-semanal";
import { cabecalhoUtf8, montarMensagem } from "../lib/smtp";

const bloco = (over: Partial<BlocoPessoa> = {}): BlocoPessoa => ({ nome: "Guilherme Derrite", partidoUf: "PP-SP", href: "/p/guilherme-derrite-sp", votos: [], propostas: [], noticias: [], atos: [], ...over });
const voto = { data: "2026-12-02", materia: "PEC 34/2024", ementa: "Altera o art. 227 da Constituição Federal, para incluir a primeira infância", descricao: "Aprovado o Substitutivo. Sim: 400; Não: 10", voto: "sim" as const, resultado: "aprovada" as const, href: "/votacoes/camara-1-1" };

describe("resumo semanal", () => {
  it.each([["2026-12-07", "2026-11-30", "2026-12-06"], ["2026-12-09", "2026-11-30", "2026-12-06"], ["2026-12-06", "2026-11-23", "2026-11-29"]])(
    "semana anterior a %s: %s a %s (segunda a domingo)", (hoje, ini, fim) => expect(semanaAnterior(hoje)).toEqual({ ini, fim }));

  it("semana sem nada de ninguém não gera e-mail", () => {
    expect(montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco()], "https://x", "https://x/c")).toBeNull();
  });

  it("monta o voto com a matéria, o título curto, o voto e o link absoluto; quem não fez nada fica no fim", () => {
    const e = montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco({ votos: [voto] }), bloco({ nome: "André do Prado", href: "/p/andre-do-prado-sp" })], "https://fiscaliza-rho.vercel.app", "https://fiscaliza-rho.vercel.app/api/resumo/descadastrar?t=abc");
    expect(e!.assunto).toBe("Fiscaliza: a semana de 30/11 a 06/12 de quem você monitora");
    expect(e!.texto).toContain("- 02/12 · PEC 34/2024: ");
    expect(e!.texto).toContain("(votou Sim · aprovada)");
    const comRotulo = montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco({ votos: [{ ...voto, votado: "destaque" }] })], "https://x", "https://x/c")!;
    expect(comRotulo.texto).toContain("(destaque: votou Sim · aprovada)");
    expect(e!.texto).toContain("https://fiscaliza-rho.vercel.app/votacoes/camara-1-1");
    expect(e!.texto).toContain("Sem votações nominais, propostas ou notícias na semana: André do Prado.");
    expect(e!.html).toContain("api/resumo/descadastrar?t=abc");
  });

  it(`no máximo ${MAXIMO_POR_TIPO} itens por tipo, com o link para o resto`, () => {
    const votos = Array.from({ length: MAXIMO_POR_TIPO + 3 }, (_, i) => ({ ...voto, materia: `PL ${i}/2026`, href: `/votacoes/camara-${i}` }));
    const e = montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco({ votos })], "https://x", "https://x/c")!;
    expect(e.texto).toContain(`Votações no Plenário (${MAXIMO_POR_TIPO + 3}):`);
    expect(e.texto).toContain("e mais 3 matérias votadas na página de Guilherme Derrite");
  });

  it("várias votações da mesma matéria no dia viram uma linha, com o texto principal por inteiro", () => {
    const vs = [
      { ...voto, votado: "requerimento", voto: "nao" as const, href: "/votacoes/camara-1-0" },
      { ...voto, votado: "texto principal, 1º turno", href: "/votacoes/camara-1-1" },
      { ...voto, votado: "destaque", voto: "nao" as const, resultado: null, href: "/votacoes/camara-1-2" },
      { ...voto, votado: "emenda", resultado: "rejeitada" as const, href: "/votacoes/camara-1-3" },
    ];
    const e = montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco({ votos: vs })], "https://x", "https://x/c")!;
    expect(e.texto).toContain("Votações no Plenário (4):");
    expect(e.texto.match(/PEC 34\/2024/g)).toHaveLength(1);
    expect(e.texto).toContain("(texto principal, 1º turno: votou Sim · aprovada; e mais 3 votações de emendas, destaques ou requerimentos)");
    expect(e.texto).toContain("https://x/votacoes/camara-1-1");
  });

  it("ementa que a manchete não encurta é cortada em 150 caracteres", () => {
    const longa = montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco({ votos: [{ ...voto, ementa: `Institui ${"a contribuição ".repeat(20)}` }] })], "https://x", "https://x/c")!;
    expect(longa.texto).toMatch(/Institui [^\n]{130,145}…/);
  });

  it("nome em caixa normal, período por extenso e os atos do presidente limitados a 5", () => {
    expect(nomeLegivel("GUILHERME DERRITE")).toBe("Guilherme Derrite");
    expect(nomeLegivel("ANDRÉ DO PRADO")).toBe("André do Prado");
    expect(nomeLegivel("Rosangela Moro")).toBe("Rosangela Moro");
    expect(periodoPorExtenso({ ini: "2026-12-07", fim: "2026-12-13" })).toBe("07 a 13 de dezembro");
    expect(periodoPorExtenso({ ini: "2026-11-30", fim: "2026-12-06" })).toBe("30 de novembro a 06 de dezembro");
    const atos = Array.from({ length: 8 }, (_, i) => ({ data: `2026-12-0${i + 1}`, materia: `Decreto 1320${i}`, ementa: "Altera o Decreto 1/2020.", href: `https://x/${i}` }));
    const e = montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco({ nome: "LULA", href: "/executivos/presidente", atos })], "https://x", "https://x/c")!;
    expect(e.html).toContain(">Lula</a>");
    expect(e.html).toContain("e mais 3 atos na página de Lula");
    expect(e.html.match(/Decreto 1320/g)).toHaveLength(5);
  });

  it("escapa o HTML vindo das fontes", () => {
    const e = montarEmail({ ini: "2026-11-30", fim: "2026-12-06" }, [bloco({ noticias: [{ data: "2026-12-01", titulo: "<script>x</script> & cia", fonte: "camara", href: "https://camara.leg.br/n" }] })], "https://x", "https://x/c")!;
    expect(e.html).toContain("&lt;script&gt;x&lt;/script&gt; &amp; cia");
    expect(e.html).not.toContain("<script>");
  });
});

describe("mensagem SMTP", () => {
  it("assunto com acento em palavras codificadas de até 75 caracteres", () => {
    const c = cabecalhoUtf8("Fiscaliza: a semana de 30/11 a 06/12 de quem você monitora");
    for (const p of c.split("\r\n ")) expect(p.length).toBeLessThanOrEqual(75);
    const volta = c.split("\r\n ").map((p) => Buffer.from(p.slice(10, -2), "base64").toString("utf8")).join("");
    expect(volta).toBe("Fiscaliza: a semana de 30/11 a 06/12 de quem você monitora");
  });
  it("linhas curtas, termina com o ponto e não tem linha começando com ponto", () => {
    const m = montarMensagem({ nome: "Fiscaliza", email: "x@gmail.com" }, { para: "y@example.com", assunto: "Olá", texto: ".começa com ponto\n".repeat(50), html: "<p>ç</p>" });
    expect(m.endsWith("\r\n.\r\n")).toBe(true);
    const linhas = m.slice(0, -5).split("\r\n");
    expect(linhas.every((l) => l.length <= 998 && !/^\.[^.]/.test(l))).toBe(true);
  });
});
