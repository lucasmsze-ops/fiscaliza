/**
 * Avisos por e-mail de votação ou projeto marcado (E23zc; mudança de escopo de 2026-12-20): véspera, dia e resultado.
 * Mesmo visual do resumo semanal (cartões claros, tabelas e estilo inline; lib/resumo-semanal.ts). Só montagem, sem rede.
 * A pauta muda: véspera e dia dizem "está na pauta", nunca "vai ser votado" (CLAUDE.md, "Avisos por e-mail").
 */
import { CINZA, escapar, FONTE, foto, maiuscula, MESES, plural, ROTULO_VOTO, selo, TOM_VOTO, type Email } from "./resumo-semanal";
import type { Passo } from "./caminho";
import { manchete } from "./titulo";
import { textoOficial } from "./texto";
import type { TipoVoto } from "./types";
import { tipoPorExtenso } from "./votacao";

type Casa = "camara" | "senado";

/** O caminho da matéria até virar lei (lib/caminho.ts), com a situação oficial que o cron leu. */
export interface CaminhoAviso {
  passos: Passo[];
  /** "Situação na Câmara em 18/12: Aguardando Deliberação." */
  situacao: string | null;
  /** Quando o texto votado é de outra matéria (apensada): "O texto votado foi o da PEC 26/2026, do Senado, que tramita junto." */
  nota: string | null;
}

/** Um item da pauta (tabela `pauta`) que a pessoa marcou, ou em que entrou o projeto que ela marcou. */
export interface ItemPautaAviso {
  casa: Casa; data: string; hora: string | null; sessao: string | null; materia: string; ementa: string | null;
  /** Pedido sobre a matéria (urgência, recurso): a matéria de verdade é `relacionada`. */
  relacionada?: string | null; ementaRelacionada?: string | null; urlOficial: string;
}

/** Quem a pessoa monitora e tem cadeira na Casa da votação (só para a véspera e o dia). */
export interface MonitoradoNaCasa { nome: string; partidoUf: string; foto?: string | null; href: string }

/** O resultado de uma votação nominal do Plenário, já contado (resumos_votacao.pagina.contagem). */
export interface ResultadoAviso {
  casa: Casa; data: string; proposicao: string | null; ementa: string | null; resultado: "aprovada" | "rejeitada" | null;
  /** O que foi votado: "texto principal, 2º turno" (lib/votacao.ts#rotuloVotado). */
  votado: string | null;
  contagem: { sim: number; nao: number; abstencao: number; obstrucao: number; outros: number; naoVotou: number };
  /** Votos Sim exigidos (PEC e PLP no texto principal; lib/votacao.ts#votosNecessarios). */
  necessarios: number | null;
  href: string; urlOficial: string;
  /** Monitorados que tinham cadeira: votaram ou não. Quem não tinha mandato na Casa não entra. */
  monitorados: (MonitoradoNaCasa & { voto: TipoVoto })[];
  /** Outras votações da mesma matéria no dia (emendas, destaques, requerimentos). */
  outrasNoDia: number;
}

const NOME_CASA: Record<Casa, string> = { camara: "Câmara dos Deputados", senado: "Senado Federal" };
const CADEIRAS: Record<Casa, number> = { camara: 513, senado: 81 };
const NA: Record<Casa, string> = { camara: "na Câmara", senado: "no Senado" };
const DA: Record<Casa, string> = { camara: "da Câmara", senado: "do Senado" };
const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

/** "quinta-feira, 11 de dezembro". */
export function diaPorExtenso(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${SEMANA[d.getUTCDay()]}, ${iso.slice(8, 10)} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;
}
const hora = (h: string | null) => (h ? h.replace(":", "h").replace(/h00$/, "h") : null);
const tituloDe = (ementa: string | null, reserva: string) => manchete(ementa ? textoOficial(ementa) : null) || reserva;
const tipo = (materia: string | null) => (materia ? tipoPorExtenso(materia) : null);

/** O que precisa para passar, em uma linha (a regra inteira, com o artigo, fica na página da votação). */
export function regraCurta(materia: string | null, casa: Casa): string {
  const t = materia?.split(" ")[0];
  if (t === "PEC") return casa === "camara" ? "Precisa de 308 votos Sim (3/5 dos deputados), em dois turnos." : "Precisa de 49 votos Sim (3/5 dos senadores), em dois turnos.";
  if (t === "PLP") return casa === "camara" ? "Precisa de 257 votos Sim (maioria absoluta dos deputados)." : "Precisa de 41 votos Sim (maioria absoluta dos senadores).";
  return "Aprovada pela maioria dos votos, com a maioria absoluta da Casa presente.";
}

const botao = (href: string, texto: string) =>
  `<a href="${escapar(href)}" style="display:inline-block;background:#0A84FF;color:#FFFFFF;font-size:15px;font-weight:600;line-height:20px;padding:11px 22px;border-radius:22px;text-decoration:none">${escapar(texto)}</a>`;
const linkSecundario = (href: string, texto: string) =>
  `<a href="${escapar(href)}" style="font-size:14px;color:#0A63C9;text-decoration:none">${escapar(texto)}</a>`;
const rotulo = (texto: string) =>
  `<div style="font-size:12px;line-height:16px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:${CINZA};padding:0 0 8px">${escapar(texto)}</div>`;

const ICONE: Record<Passo["estado"], { fundo: string; borda: string; cor: string; marca: string }> = {
  feito: { fundo: "#639922", borda: "#639922", cor: "#FFFFFF", marca: "&#10003;" },
  agora: { fundo: "#0A84FF", borda: "#0A84FF", cor: "#FFFFFF", marca: "&#9679;" },
  proximo: { fundo: "#FFFFFF", borda: "#0A84FF", cor: "#0A84FF", marca: "&#8250;" },
  falta: { fundo: "#FFFFFF", borda: "#C7C7CC", cor: "#C7C7CC", marca: "" },
  talvez: { fundo: "#FFFFFF", borda: "#D1D1D6", cor: "#AEAEB2", marca: "?" },
  parou: { fundo: "#E24B4A", borda: "#E24B4A", cor: "#FFFFFF", marca: "&#10005;" },
};
const ROTULO_ESTADO: Partial<Record<Passo["estado"], string>> = { agora: "Agora", proximo: "Próximo passo", talvez: "Só se acontecer", parou: "Parou aqui" };

/** Linha do tempo vertical em tabela (Gmail e Outlook não desenham linhas por CSS posicionado). */
function cartaoCaminho(c: CaminhoAviso): string {
  const linhas = c.passos.map((p, i) => {
    const ic = ICONE[p.estado];
    const forte = p.estado === "agora" || p.estado === "proximo" || p.estado === "parou";
    const corTitulo = p.estado === "falta" || p.estado === "talvez" ? "#8E8E93" : "#1C1C1E";
    const rot = ROTULO_ESTADO[p.estado];
    const ligacao = i < c.passos.length - 1
      ? `<tr><td width="24" align="center" style="padding:0"><div style="width:2px;height:14px;background:${p.estado === "feito" ? "#639922" : "#E5E5EA"};font-size:0;line-height:0">&nbsp;</div></td><td></td></tr>` : "";
    return `<tr><td width="24" valign="top" align="center" style="padding:0">
<div style="width:20px;height:20px;border-radius:10px;border:2px solid ${ic.borda};background:${ic.fundo};color:${ic.cor};font-size:12px;line-height:20px;font-weight:700;text-align:center">${ic.marca || "&nbsp;"}</div></td>
<td valign="top" style="padding:1px 0 0 10px">
${rot ? `<div style="font-size:11px;line-height:14px;font-weight:700;letter-spacing:.3px;text-transform:uppercase;color:${p.estado === "parou" ? "#A32D2D" : p.estado === "talvez" ? "#8E8E93" : "#0A63C9"}">${rot}</div>` : ""}
<div style="font-size:15px;line-height:20px;font-weight:${forte ? 700 : 500};color:${corTitulo}${p.estado === "talvez" ? ";font-style:italic" : ""}">${escapar(p.titulo)}</div>
${p.detalhe ? `<div style="font-size:13px;line-height:18px;color:${CINZA};margin-top:2px">${escapar(p.detalhe)}</div>` : ""}
</td></tr>${ligacao}`;
  }).join("\n");
  return cartao(`${rotulo("Caminho até virar lei")}
${c.nota ? `<div style="font-size:13px;line-height:18px;color:#3A3A3C;margin:0 0 12px">${escapar(c.nota)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas}</table>
${c.situacao ? `<div style="font-size:12px;line-height:17px;color:#8E8E93;margin-top:12px">${escapar(c.situacao)}</div>` : ""}`);
}

const SIMBOLO: Record<Passo["estado"], string> = { feito: "[feito]", agora: "[agora]", proximo: "[próximo]", falta: "[falta]", talvez: "[só se acontecer]", parou: "[parou]" };
function textoCaminho(c: CaminhoAviso | null | undefined): string[] {
  if (!c) return [];
  return ["", "Caminho até virar lei:", ...(c.nota ? [c.nota] : []), ...c.passos.map((p) => `${SIMBOLO[p.estado]} ${p.titulo}${p.detalhe ? `: ${p.detalhe}` : ""}`), ...(c.situacao ? [c.situacao] : [])];
}

function cartao(conteudo: string): string {
  return `<tr><td style="padding:12px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:16px;border:1px solid #E5E5EA"><tr><td style="padding:18px">${conteudo}</td></tr></table>
</td></tr>`;
}

function pessoa(m: MonitoradoNaCasa, absoluto: (h: string) => string, direita = ""): string {
  return `<tr><td style="padding:8px 0;border-top:1px solid #EDEDF0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="52" style="vertical-align:middle">${foto({ nome: m.nome, foto: m.foto })}</td>
<td style="vertical-align:middle;padding-left:12px"><a href="${escapar(absoluto(m.href))}" style="font-size:16px;line-height:20px;font-weight:600;color:#1C1C1E;text-decoration:none">${escapar(m.nome)}</a>
<div style="font-size:13px;line-height:18px;color:${CINZA}">${escapar(m.partidoUf)}</div></td>
${direita ? `<td align="right" style="vertical-align:middle;padding-left:8px">${direita}</td>` : ""}
</tr></table></td></tr>`;
}

/** O e-mail inteiro: topo escuro, cartões e o rodapé com o descadastro. */
function moldura(o: { previa: string; sobretitulo: string; titulo: string; linhaTopo: string; cartoes: string[]; site: string; linkCancelar: string; motivo: string }): string {
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>Fiscaliza · aviso</title></head>
<body style="margin:0;padding:0;background:#F2F2F7">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F2F2F7">${escapar(o.previa)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F2F7"><tr><td align="center" style="padding:20px 12px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${FONTE};color:#1C1C1E">
<tr><td style="background:#17181D;border-radius:16px;padding:22px 20px">
<div style="font-size:13px;line-height:18px;color:rgba(235,235,245,0.6)">${escapar(o.sobretitulo)}</div>
<div style="font-size:26px;line-height:32px;font-weight:700;color:#FFFFFF;margin-top:4px">${o.titulo}</div>
<div style="font-size:14px;line-height:20px;color:rgba(235,235,245,0.85);margin-top:8px">${escapar(o.linhaTopo)}</div>
</td></tr>
${o.cartoes.join("\n")}
<tr><td style="padding:22px 8px 0;font-size:12px;line-height:17px;color:#8E8E93;text-align:center">
${escapar(o.motivo)}<br><br>
<a href="${escapar(`${o.site}/monitorando`)}" style="color:#0A63C9;text-decoration:none">Quem você monitora</a> &nbsp;·&nbsp; <a href="${escapar(o.linkCancelar)}" style="color:#0A63C9;text-decoration:none">Parar este aviso</a>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const MOTIVO = "Você recebe este aviso porque marcou esta matéria no Fiscaliza. A pauta é do site oficial da Casa e pode mudar.";
const MOTIVO_RESULTADO = "Você recebe este aviso porque marcou esta matéria no Fiscaliza. Placar e votos do site oficial da Casa.";

/** Véspera ("amanhã") ou dia ("hoje"): a matéria está na pauta do Plenário. */
export function avisoPauta(quando: "vespera" | "dia", item: ItemPautaAviso, monitorados: MonitoradoNaCasa[], site: string, linkCancelar: string, caminho?: CaminhoAviso | null): Email {
  const absoluto = (h: string) => (h.startsWith("http") ? h : `${site}${h}`);
  const materia = item.relacionada ?? item.materia;
  const titulo = tituloDe(item.relacionada ? item.ementaRelacionada ?? item.ementa : item.ementa, materia);
  const pedido = item.relacionada ? `Na pauta: ${item.materia}, um pedido sobre esta matéria (urgência, recurso ou requerimento).` : null;
  const quandoTexto = quando === "vespera" ? "Amanhã" : "Hoje";
  const sessao = [item.sessao ?? "Sessão do Plenário", hora(item.hora) && `marcada para ${hora(item.hora)}`].filter(Boolean).join(", ");
  const assunto = `${quandoTexto} na pauta ${DA[item.casa]}: ${materia}`;
  const texto = [
    `${quandoTexto}, ${diaPorExtenso(item.data)}, ${materia} está na pauta do Plenário ${DA[item.casa]}.`,
    titulo, sessao, regraCurta(materia, item.casa), ...(pedido ? [pedido] : []),
    "A pauta pode mudar: a matéria pode sair da pauta ou ser adiada. Se houver votação nominal, você recebe o resultado.",
    ...textoCaminho(caminho),
    ...(monitorados.length ? ["", `Votam nesta Casa, entre os que você monitora: ${monitorados.map((m) => m.nome).join(", ")}.`] : []),
    "", `Pauta oficial: ${item.urlOficial}`, "--", MOTIVO, `Parar este aviso: ${linkCancelar}`,
  ].join("\n");

  const cartoes = [
    cartao(`${rotulo(`${materia}${tipo(materia) ? ` · ${tipo(materia)}` : ""}`)}
<div style="font-size:19px;line-height:25px;font-weight:700;color:#1C1C1E">${escapar(titulo)}</div>
${pedido ? `<div style="margin-top:10px">${selo({ texto: "Na pauta como pedido", tom: "ambar" })}<div style="font-size:13px;line-height:18px;color:${CINZA};margin-top:6px">${escapar(pedido)}</div></div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;background:#F6F6F9;border-radius:12px"><tr><td style="padding:12px 14px;font-size:14px;line-height:20px;color:#3A3A3C">
<b style="color:#1C1C1E">${escapar(maiuscula(sessao))}</b><br>${escapar(regraCurta(materia, item.casa))}
</td></tr></table>
<div style="font-size:13px;line-height:18px;color:${CINZA};margin-top:12px">A pauta pode mudar: a matéria pode sair da pauta ou ser adiada. Se houver votação nominal, você recebe o resultado com o voto de quem você monitora.</div>
<div style="text-align:center;margin-top:16px">${botao(item.urlOficial, quando === "dia" ? "Acompanhar a sessão" : "Ver a pauta oficial")}</div>`),
    ...(caminho ? [cartaoCaminho(caminho)] : []),
    ...(monitorados.length ? [cartao(`${rotulo(`Quem você monitora vota nesta Casa · ${monitorados.length}`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${monitorados.map((m) => pessoa(m, absoluto)).join("")}</table>`)] : []),
  ];
  return {
    assunto, texto,
    html: moldura({
      previa: `${titulo} · ${sessao}`, sobretitulo: `Fiscaliza · aviso de pauta · ${NOME_CASA[item.casa]}`,
      titulo: `${quandoTexto}, ${escapar(diaPorExtenso(item.data))}`, linhaTopo: `${materia} está na pauta do Plenário`,
      cartoes, site, linkCancelar, motivo: MOTIVO,
    }),
  };
}

/** Barras do placar em HTML (sem imagem: aparece em todo leitor). Largura em proporção às cadeiras da Casa. */
function barras(r: ResultadoAviso): string {
  const total = CADEIRAS[r.casa];
  const linhas: [string, number, string][] = [
    ["Sim", r.contagem.sim, "#639922"], ["Não", r.contagem.nao, "#E24B4A"],
    ...(r.contagem.abstencao ? [["Abstenção", r.contagem.abstencao, "#BA7517"] as [string, number, string]] : []),
    ...(r.contagem.obstrucao ? [["Obstrução", r.contagem.obstrucao, "#BA7517"] as [string, number, string]] : []),
    ["Não votaram", r.contagem.naoVotou, "#B3B3B3"],
  ];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas.map(([nome, n, cor]) => {
    const pct = Math.max(1, Math.round((n / total) * 100));
    return `<tr><td width="96" style="padding:5px 8px 5px 0;font-size:14px;line-height:18px;color:#3A3A3C;white-space:nowrap">${nome}</td>
<td style="padding:5px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="${pct}%" style="background:${cor};height:14px;border-radius:7px;font-size:0;line-height:0">&nbsp;</td><td style="font-size:0;line-height:0">&nbsp;</td>
</tr></table></td>
<td width="44" align="right" style="padding:5px 0 5px 8px;font-size:15px;line-height:18px;font-weight:700;color:#1C1C1E">${n}</td></tr>`;
  }).join("")}</table>`;
}

/** Depois: o resultado, o placar em barras e o voto de cada monitorado que tinha cadeira. */
export function avisoResultado(r: ResultadoAviso, site: string, linkCancelar: string, caminho?: CaminhoAviso | null): Email {
  const absoluto = (h: string) => (h.startsWith("http") ? h : `${site}${h}`);
  const materia = r.proposicao ?? "Votação";
  const titulo = tituloDe(r.ementa, materia);
  const res = r.resultado === "aprovada" ? "Aprovada" : r.resultado === "rejeitada" ? "Rejeitada" : "Votada";
  const tom = r.resultado === "aprovada" ? "verde" : r.resultado === "rejeitada" ? "vermelho" : "cinza";
  const exigencia = r.necessarios ? `Precisava de ${r.necessarios} votos Sim; teve ${r.contagem.sim}.` : null;
  const assunto = `${res} ${NA[r.casa]}: ${materia}${r.votado ? ` (${r.votado})` : ""}`;
  const vozes = r.monitorados.map((m) => `${m.nome} (${m.partidoUf}): ${ROTULO_VOTO[m.voto]}`);
  const texto = [
    `${res}: ${materia}${r.votado ? `, ${r.votado}` : ""}, no Plenário ${DA[r.casa]} em ${diaPorExtenso(r.data)}.`,
    titulo, "",
    `Sim ${r.contagem.sim} · Não ${r.contagem.nao}${r.contagem.abstencao ? ` · Abstenção ${r.contagem.abstencao}` : ""}${r.contagem.obstrucao ? ` · Obstrução ${r.contagem.obstrucao}` : ""} · Não votaram ${r.contagem.naoVotou}`,
    ...(exigencia ? [exigencia] : []),
    ...(vozes.length ? ["", "Quem você monitora:", ...vozes.map((v) => `- ${v}`)] : []),
    ...textoCaminho(caminho),
    "", `Como votou cada partido: ${absoluto(r.href)}`, "--", MOTIVO_RESULTADO, `Parar este aviso: ${linkCancelar}`,
  ].join("\n");

  const cartoes = [
    cartao(`${rotulo(`${materia}${r.votado ? ` · ${r.votado}` : ""}`)}
<div style="font-size:19px;line-height:25px;font-weight:700;color:#1C1C1E">${escapar(titulo)}</div>
<div style="margin:12px 0 16px">${selo({ texto: res, tom })}</div>
${barras(r)}
${exigencia ? `<div style="font-size:13px;line-height:18px;color:${CINZA};margin-top:10px">${escapar(exigencia)}</div>` : ""}
${r.outrasNoDia ? `<div style="font-size:13px;line-height:18px;color:${CINZA};margin-top:6px">${escapar(`No mesmo dia, mais ${plural(r.outrasNoDia, "votação", "votações")} desta matéria (emendas, destaques ou requerimentos): estão na página.`)}</div>` : ""}
<div style="text-align:center;margin-top:16px">${botao(absoluto(r.href), "Ver como votou cada partido")}</div>
<div style="text-align:center;margin-top:10px">${linkSecundario(r.urlOficial, `Votação no site ${DA[r.casa]}`)}</div>`),
    ...(r.monitorados.length ? [cartao(`${rotulo(`Como votou quem você monitora · ${r.monitorados.length}`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${r.monitorados.map((m) => pessoa(m, absoluto, selo({ texto: maiuscula(ROTULO_VOTO[m.voto]), tom: TOM_VOTO[m.voto] }))).join("")}</table>`)] : []),
    ...(caminho ? [cartaoCaminho(caminho)] : []),
  ];
  return {
    assunto, texto,
    html: moldura({
      previa: `${titulo} · Sim ${r.contagem.sim}, Não ${r.contagem.nao}${vozes.length ? ` · ${vozes.join("; ")}` : ""}`,
      sobretitulo: `Fiscaliza · resultado · ${NOME_CASA[r.casa]}`,
      titulo: `${res}`, linhaTopo: `${materia}, ${diaPorExtenso(r.data)}`,
      cartoes, site, linkCancelar, motivo: MOTIVO_RESULTADO,
    }),
  };
}

