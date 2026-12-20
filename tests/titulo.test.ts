import { describe, expect, it } from "vitest";
import { ementaLimpa, manchete } from "../lib/titulo";

// Ementas reais (Câmara e Senado, 2023–2026).
describe("manchete (títulos curtos, 2026-11-20)", () => {
  it("lei conhecida pelo nome, sem data nem aposto, com o objetivo", () => {
    expect(manchete("Altera a Lei nº 7.565, de 19 de dezembro de 1986, que dispõe sobre o Código Brasileiro de Aeronáutica, para permitir a cabotagem aérea a empresas sul-americanas na Amazônia Legal."))
      .toBe("Código Brasileiro de Aeronáutica: permitir a cabotagem aérea a empresas sul-americanas na Amazônia Legal");
    expect(manchete("Altera a Lei nº 8.078, de 11 de setembro de 1990, que “dispõe sobre a proteção do consumidor e dá outras providências”, para regulamentar a cobrança da taxa de conveniência em sites de vendas de ingressos on-line."))
      .toBe("Código de Defesa do Consumidor: regulamentar a cobrança da taxa de conveniência em sites de vendas de ingressos on-line");
  });
  it("artigo e inciso somem do alvo; 'para dispor sobre' vira dois-pontos sem artigo", () => {
    expect(manchete("Inclui o art. 14-B ao texto da Lei Complementar nº 101, de 4 de maio de 2000, para condicionar a concessão de incentivos à geração de empregos."))
      .toBe("Lei de Responsabilidade Fiscal: condicionar a concessão de incentivos à geração de empregos");
    expect(manchete("Altera a Lei Complementar nº 179, de 24 de fevereiro de 2021, para dispor sobre a nomeação e exoneração do presidente do Banco Central."))
      .toBe("Lei Complementar 179/2021: nomeação e exoneração do presidente do Banco Central");
  });
  it("lista de artigos inteira sai do alvo, inclusive com ', e' e 'todos do' (2026-12-20)", () => {
    expect(manchete("Altera os arts. 37, 40, 109, 149, 167, 195, 201 e 203 da Constituição, para dispor sobre a seguridade social, estabelece regras de transição e dá outras providências"))
      .toBe("Constituição: seguridade social, estabelece regras de transição");
    expect(manchete("Altera o artigo 121, 146, 147-A, 150, 157, 158, e 351 do Decreto Lei nº 2.848, de 07 de dezembro de 1940, para prever o aumento das penas no caso de crime cometido com emprego de arma de fogo furtada ou roubada de agente de segurança pública e dá outras providências."))
      .toMatch(/^Decreto Lei 2\.848\/1940: prever o aumento das penas/);
    expect(manchete("Altera os artigos 34, 50, 57 e 63, todos do Regimento Interno da Câmara dos Deputados para conferir maior agilidade e produtividade aos trabalhos legislativos nas Comissões."))
      .toBe("Regimento Interno da Câmara dos Deputados: conferir maior agilidade e produtividade aos trabalhos legislativos nas Comissões");
  });
  it("'Dispõe sobre' sai; 'e dá outras providências' sai; o resto do texto oficial não muda", () => {
    expect(manchete("Dispõe sobre a criação das Áreas Especiais para Desenvolvimento Turístico – AEDT, e dá outras providências."))
      .toBe("Criação das Áreas Especiais para Desenvolvimento Turístico – AEDT");
    expect(manchete("Estabelece diretrizes para a priorização de recursos federais em saúde mental nos estados com baixa cobertura."))
      .toBe("Estabelece diretrizes para a priorização de recursos federais em saúde mental nos estados com baixa cobertura");
  });
  it("lei sem nome conhecido fica pelo número e ano; o artigo acompanha o gênero do nome", () => {
    expect(ementaLimpa("Susta os efeitos do Decreto nº 11.995, de 15 de abril de 2024, que dispõe sobre a incorporação de imóveis rurais."))
      .toBe("Susta os efeitos do Decreto 11.995/2024, que dispõe sobre a incorporação de imóveis rurais");
    expect(ementaLimpa("Acrescenta parágrafo ao art. 5º da Lei nº 9.503, de 23 de setembro de 1997, para tratar de faixas."))
      .toBe("Acrescenta parágrafo ao art. 5º do Código de Trânsito, para tratar de faixas");
  });
  it("três leis distintas ou mais no alvo viram \"Várias leis\"; '?' da Câmara no lugar do espaço e do hífen é consertado (2026-11-21)", () => {
    expect(manchete("Altera a Lei Complementar nº?200, de 30 de agosto de 2023, a Lei Complementar nº?176, de 29 de dezembro de 2020, a Lei Complementar nº?235, de 27 de agosto de 2026, a Lei Complementar nº?224, de 26 de dezembro de 2025, a Lei nº?11.540, de 12 de novembro de 2007, e a Lei nº?9.796, de 5 de maio de 1999, para conferir ao Poder Executivo federal novos instrumentos de gestão, com vistas a garantir a estabilidade macroeconômica do País e criar as condições adequadas ao desenvolvimento socioeconômico."))
      .toBe("Várias leis: conferir ao Poder Executivo federal novos instrumentos de gestão, com vistas a garantir a estabilidade macroeconômica do País e criar as condições adequadas ao desenvolvimento socioeconômico");
    expect(manchete("Altera a Lei nº 7.210, de 11 de julho de 1984, Lei de Execução Penal – LEP e o Decreto-Lei 2.848, de 1940, Código Penal, para prever o pagamento do monitoramento eletrônico pelo condenado."))
      .not.toMatch(/^Várias/);
    expect(ementaLimpa("Altera o Decreto?Lei nº?2.848, de 7 de dezembro de 1940, para punir a má?fé.")).toBe("Altera o Código Penal, para punir a má-fé");
  });
  it("pente fino de 2026-11-21: casos reais que saíam errados", () => {
    // Lei já com barra ("nº 6.830/1980") e dispositivo com "ao" antes da lei.
    expect(manchete("Acrescenta § 4º ao art. 16 da Lei nº 6.830/1980, para dispensar a exigência de garantia integral do crédito para o recebimento dos embargos à execução fiscal."))
      .toBe("Lei 6.830/1980: dispensar a exigência de garantia integral do crédito para o recebimento dos embargos à execução fiscal");
    expect(ementaLimpa("Inclui a fibromialgia como deficiência, assegurando os direitos estabelecidos na Lei nº 13.146/2015.")).toBe("Inclui a fibromialgia como deficiência, assegurando os direitos estabelecidos no Estatuto da Pessoa com Deficiência");
    // "Esta Lei altera" entra na regra; ementa toda em maiúsculas vira caixa de frase.
    expect(manchete("Esta Lei altera a Lei nº 7.565, de 19 de dezembro de 1986, para permitir a transferência de titularidade de passagem aérea."))
      .toBe("Código Brasileiro de Aeronáutica: permitir a transferência de titularidade de passagem aérea");
    expect(manchete("DISPÕE SOBRE A CRIAÇÃO DO PROGRAMA NACIONAL DE SOCORRO EMERGENCIAL")).toBe("Criação do programa nacional de socorro emergencial");
    // A aspa que fecha a citação fica; o parêntese da CLT só sai com o par.
    expect(ementaLimpa("Susta os efeitos da Portaria GM/MS n° 13, de 13 de janeiro de 2023, a qual “revoga Portarias que especifica e dá outras providências”."))
      .toBe("Susta os efeitos da Portaria GM/MS n° 13/2023, a qual “revoga Portarias que especifica”");
    expect(ementaLimpa("Altera o art. 10-A (Consolidação das Leis do Trabalho – CLT), incluído pela Lei nº 13.467, de 2017.")).toBe("Altera o art. 10-A (CLT), incluído pela Lei 13.467/2017");
    // "nos" é preposição, não "nºs": "nos 3 (três) meses" fica.
    expect(ementaLimpa("Permite a doação de bens nos 3 (três) meses anteriores ao pleito.")).toBe("Permite a doação de bens nos 3 (três) meses anteriores ao pleito");
    // A descrição da lei alterada ("..., que estabelece ... voltadas para ... e dá outras providências") não engole o objetivo.
    expect(manchete("Altera a Lei Complementar nº 101, de 4 de maio de 2000, que estabelece normas de finanças públicas voltadas para a responsabilidade na gestão fiscal e dá outras providências, para definir com maior rigor os casos de renúncia de receita."))
      .toBe("Lei de Responsabilidade Fiscal: definir com maior rigor os casos de renúncia de receita");
    // Manchete longa corta na primeira oração (as outras, depois de ";", são outras mudanças).
    const longa = manchete(`Institui o Programa ${"de apoio ".repeat(12)}aos municípios; altera a Lei nº 8.080, de 19 de setembro de 1990; e revoga dispositivos.`);
    expect(longa).toBe(`Institui o Programa ${"de apoio ".repeat(12)}aos municípios`);
  });
  it("vazio continua vazio", () => { expect(manchete(null)).toBe(""); });
});

import { materiasCitadas } from "../lib/noticias";
describe("materiasCitadas (notícias das agências)", () => {
  it("lê os dois jeitos de escrever, com ano de 2 ou 4 dígitos e número com ponto", () => {
    expect(materiasCitadas("O Projeto de Lei 928/26 e o Projeto de Lei Complementar 186/26 foram aprovados.")).toEqual(["PL 928/2026", "PLP 186/2026"]);
    expect(materiasCitadas("O PLP 299/2026 segue para sanção; a Medida Provisória 1.300/25 perdeu a validade.")).toEqual(["MPV 1300/2025", "PLP 299/2026"]);
    expect(materiasCitadas("A Proposta de Emenda à Constituição 24/2026 e o PLN 7/2026.")).toEqual(["PEC 24/2026", "PLN 7/2026"]);
  });
  it("sem matéria, vazio", () => { expect(materiasCitadas("O Senado homenageou a Embratur.")).toEqual([]); });
});

import { telefoneGabinete } from "../lib/texto";
describe("telefoneGabinete", () => {
  it("põe o DDD de Brasília quando a fonte não traz", () => {
    expect(telefoneGabinete("33032191")).toEqual({ texto: "(61) 3303-2191", tel: "+556133032191" });
    expect(telefoneGabinete("3215-5966")).toEqual({ texto: "(61) 3215-5966", tel: "+556132155966" });
    expect(telefoneGabinete("(61) 3303-6000")).toEqual({ texto: "(61) 3303-6000", tel: "+556133036000" });
    expect(telefoneGabinete("123")).toBeNull();
  });
});
