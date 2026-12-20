/**
 * Caminho da matéria até virar lei (avisos por e-mail, E23zc; pedido de 2026-12-20): as etapas que já aconteceram e as que
 * faltam, pela regra da Constituição para cada tipo (arts. 59 a 69), com a Casa de origem e a situação oficial trazidas pelo
 * cron (lib/camara.ts#getSituacaoProposicao, lib/senado.ts#getSituacaoProcesso). Sem origem conhecida, não há caminho
 * (nunca inventar a ordem das Casas). Só regras fixas, sem rede.
 */
export type Casa = "camara" | "senado";
export type EstadoPasso = "feito" | "agora" | "proximo" | "falta" | "talvez" | "parou";
export interface Passo { titulo: string; detalhe: string | null; estado: EstadoPasso }

export interface Tramitacao {
  /** A matéria do caminho ("PEC 26/2026"), que pode ser outra que a da votação quando o texto votado foi o de uma apensada. */
  materia: string;
  origem: Casa | null;
  /** Câmara: apreciação conclusiva pelas comissões (o Plenário só vota com recurso). */
  conclusiva: boolean;
  regime: string | null;
  /** Norma gerada, quando já virou ("Emenda Constitucional nº 143 de 11/12/2026"). */
  norma: string | null;
  /** A Casa revisora mudou o texto e devolveu à de origem. */
  voltou: boolean;
}

export type Evento =
  | { casa: Casa; tipo: "pauta"; data: string }
  | { casa: Casa; tipo: "votacao"; data: string; resultado: "aprovada" | "rejeitada" | null; principal: boolean; turno: 1 | 2 | null };

const NOME: Record<Casa, string> = { camara: "Câmara", senado: "Senado" };
const A: Record<Casa, string> = { camara: "à Câmara", senado: "ao Senado" };
const ART: Record<Casa, string> = { camara: "a Câmara", senado: "o Senado" };
const PELA: Record<Casa, string> = { camara: "pela Câmara", senado: "pelo Senado" };
const DA: Record<Casa, string> = { camara: "da Câmara", senado: "do Senado" };
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const outra = (c: Casa): Casa => (c === "camara" ? "senado" : "camara");

/** Tipo da matéria ("PEC 26/2026" → "PEC"). */
export const tipoDaMateria = (m: string) => m.split(" ")[0]!.toUpperCase();

interface Base { casa?: Casa; titulo: string; detalhe?: string; talvez?: boolean; volta?: boolean }

function etapas(tipo: string, origem: Casa, t: Tramitacao): Base[] | null {
  const R = outra(origem);
  const conclusiva = origem === "camara" && t.conclusiva;
  const primeira = conclusiva ? `${NOME[origem]}: comissões (decidem sem ir ao Plenário, salvo recurso)` : `${NOME[origem]}: comissões e Plenário`;
  const revisao = `${NOME[R]}: revisão, em comissões e no Plenário`;
  const volta: Base = { titulo: `Se ${ART[R]} mudar o texto, as mudanças voltam ${A[origem]}`, talvez: true, volta: true };
  switch (tipo) {
    case "PL": case "PLP":
      return [
        { casa: origem, titulo: primeira, detalhe: tipo === "PLP" ? "Precisa da maioria absoluta da Casa votando Sim." : undefined },
        { casa: R, titulo: revisao }, volta,
        { titulo: "Presidente da República: sanciona ou veta, em até 15 dias úteis", detalhe: "Se vetar, o Congresso decide se mantém o veto (art. 66)." },
        { titulo: "Vira lei, publicada no Diário Oficial" },
      ];
    case "PEC":
      return [
        { casa: origem, titulo: `${NOME[origem]}: dois turnos no Plenário, 3/5 dos votos em cada` },
        { casa: R, titulo: `${NOME[R]}: dois turnos no Plenário, 3/5 dos votos em cada` },
        { ...volta, titulo: `Se ${ART[R]} mudar o texto, a parte mudada volta ${A[origem]}` },
        { titulo: "Promulgação pelas Mesas da Câmara e do Senado, sem sanção do Presidente (art. 60)" },
        { titulo: "Vira emenda à Constituição" },
      ];
    case "PDL":
      return [{ casa: origem, titulo: primeira }, { casa: R, titulo: revisao }, volta, { titulo: "Promulgação pelo Congresso, sem sanção do Presidente (art. 49)" }];
    case "MPV":
      return [
        { titulo: "Publicada pelo Presidente: já vale como lei, por até 120 dias (art. 62)" },
        { titulo: "Comissão mista de deputados e senadores" },
        { casa: "camara", titulo: "Câmara: Plenário" },
        { casa: "senado", titulo: "Senado: Plenário" },
        { titulo: "Se o texto mudou, vai à sanção do Presidente; se não, é promulgada e vira lei", talvez: true },
      ];
    case "PRC": case "PRS":
      return [{ casa: origem, titulo: `${NOME[origem]}: comissões e Plenário` }, { titulo: "Promulgação pela Mesa da Casa, sem sanção (assunto interno)" }];
    default:
      return null;
  }
}

/** O caminho, ou null quando o tipo não tem caminho fixo ou a Casa de origem é desconhecida. */
export function caminho(t: Tramitacao, e: Evento): Passo[] | null {
  const tipo = tipoDaMateria(t.materia);
  const origem = tipo === "MPV" ? "camara" : tipo === "PRC" ? "camara" : tipo === "PRS" ? "senado" : t.origem;
  if (!origem) return null;
  const base = etapas(tipo, origem, t);
  if (!base) return null;

  // Já virou norma: tudo feito, e a última etapa diz qual.
  if (t.norma) {
    const feitas = base.filter((b) => !b.talvez);
    return feitas.map((b, i) => ({ titulo: b.titulo, detalhe: i === feitas.length - 1 ? t.norma : null, estado: "feito" }));
  }

  // Onde a matéria está: a etapa da Casa do evento (ou a da volta, quando a revisora devolveu à origem).
  let atual = t.voltou && e.casa === origem ? base.findIndex((b) => b.volta) : base.findIndex((b) => b.casa === e.casa);
  if (atual < 0) return null;
  const passos: Passo[] = base.map((b, i) => ({
    titulo: b.titulo, detalhe: b.detalhe ?? null,
    estado: i < atual ? (b.talvez ? "talvez" : "feito") : b.talvez ? "talvez" : "falta",
  }));
  // A volta que já está acontecendo deixa de ser condicional; e uma volta que não aconteceu não aparece antes da etapa atual.
  const semVoltaPassada = (ps: Passo[]) => ps.filter((p, i) => !(base[i]!.talvez && i < atual));

  const urgencia = t.regime && /urg[êe]ncia/i.test(t.regime) ? ", em regime de urgência" : "";
  const p = passos[atual]!;
  if (e.tipo === "pauta") {
    p.estado = "agora";
    p.detalhe = `Na pauta do Plenário de ${ddmm(e.data)}${urgencia}.`;
  } else if (!e.principal || !e.resultado) {
    p.estado = "agora";
    p.detalhe = `Em votação no Plenário (${ddmm(e.data)}).`;
  } else if (e.resultado === "rejeitada") {
    p.estado = "parou";
    p.detalhe = `Rejeitada no Plenário em ${ddmm(e.data)}: a matéria vai ao arquivo.`;
    return semVoltaPassada(passos.slice(0, atual + 1));
  } else if (tipo === "PEC" && e.turno === 1) {
    p.estado = "agora";
    p.detalhe = `1º turno aprovado em ${ddmm(e.data)}; falta o 2º turno.`;
  } else {
    p.estado = "feito";
    p.detalhe = `Aprovada no Plenário em ${ddmm(e.data)}.`;
    if (base[atual]!.volta) p.titulo = `${NOME[origem]}: votou as mudanças ${DA[outra(origem)]}`;
    // O próximo passo certo é o primeiro que não depende de condição (a volta só acontece se o texto mudar).
    const prox = passos.findIndex((x, i) => i > atual && x.estado === "falta");
    if (prox >= 0) passos[prox]!.estado = "proximo";
  }
  if (base[atual]!.volta && p.estado !== "feito") p.titulo = `${NOME[origem]}: vota as mudanças feitas ${PELA[outra(origem)]}`;
  return semVoltaPassada(passos);
}

/**
 * A matéria cujo texto foi votado, quando a descrição oficial nomeia outra (a Câmara vota a apensada sob o número da
 * principal: em 11/12/2026, "PEC 287/2016" aprovou "a Proposta de Emenda à Constituição nº 26, de 2026", do Senado).
 */
const SIGLAS: [RegExp, string][] = [
  [/Proposta de Emenda à Constituição/i, "PEC"], [/Projeto de Lei Complementar/i, "PLP"], [/Projeto de Decreto Legislativo/i, "PDL"],
  [/Medida Provisória/i, "MPV"], [/Projeto de Lei(?! Complementar)/i, "PL"],
];
export function materiaVotada(descricao: string, proposicao: string): string {
  const m = /(Proposta de Emenda à Constituição|Projeto de Lei Complementar|Projeto de Decreto Legislativo|Medida Provisória|Projeto de Lei)\s+n[ºo°.]*\s*([\d.]+)\s*,?\s*de\s+(\d{4})/i.exec(descricao);
  if (!m) return proposicao;
  const sigla = SIGLAS.find(([r]) => r.test(m[1]!))![1];
  const achada = `${sigla} ${m[2]!.replace(/\./g, "")}/${m[3]}`;
  return tipoDaMateria(proposicao) === sigla ? achada : proposicao;
}
