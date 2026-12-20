/**
 * Resumo semanal por e-mail (inscrição em /entrar; enviado por scripts/resumo/enviar.ts): o que os políticos que a pessoa
 * monitora fizeram na semana anterior, com o link de cada item. Só regra fixa sobre dado oficial, sem adjetivo e sem LLM
 * (CLAUDE.md, princípios 2 e 4). Aqui só a montagem do texto, sem rede, para os testes.
 */
import { manchete } from "./titulo";
import { textoOficial } from "./texto";
import type { TipoVoto } from "./types";

export interface Semana { ini: string; fim: string }

/** A semana anterior a `hoje` (AAAA-MM-DD), de segunda a domingo: na segunda-feira, a semana que acabou ontem. */
export function semanaAnterior(hoje: string): Semana {
  const d = new Date(`${hoje}T12:00:00Z`);
  const desdeSegunda = (d.getUTCDay() + 6) % 7; // segunda = 0
  const fim = new Date(d.getTime() - (desdeSegunda + 1) * 86400_000);
  const ini = new Date(fim.getTime() - 6 * 86400_000);
  return { ini: ini.toISOString().slice(0, 10), fim: fim.toISOString().slice(0, 10) };
}

export interface ItemVoto {
  data: string; materia: string | null; ementa: string | null; descricao: string; voto: TipoVoto; resultado: "aprovada" | "rejeitada" | null; href: string;
  /** O que foi votado naquele momento ("destaque", "texto principal, 1º turno"; lib/votacao.ts#rotuloVotado): a mesma matéria tem várias votações no dia. */
  votado?: string;
}
export interface ItemProposta { data: string; materia: string; ementa: string | null; primeiroAutor: boolean; href: string }
export interface ItemNoticia { data: string; titulo: string; fonte: "camara" | "senado"; href: string }
export interface ItemAto { data: string; materia: string; ementa: string; href: string }

export interface BlocoPessoa {
  nome: string;
  /** "PP-SP", "PT". */
  partidoUf: string;
  /** "Deputado federal", "Senadora", "Presidente eleito" (lib/card.ts#rotuloCargo). */
  cargo?: string;
  /** Foto oficial (Câmara, Senado ou TSE), carregada direto da fonte pelo leitor de e-mail. */
  foto?: string | null;
  href: string;
  votos: ItemVoto[];
  propostas: ItemProposta[];
  noticias: ItemNoticia[];
  /** Só o presidente: leis, decretos e MPs da semana, sem os de rotina. */
  atos: ItemAto[];
}

export const ROTULO_VOTO: Record<TipoVoto, string> = {
  sim: "votou Sim", nao: "votou Não", abstencao: "se absteve", obstrucao: "votou Obstrução", art17: "presidia a sessão",
  nao_informado: "votou (voto não divulgado)", secreto: "votou (votação secreta)", ausente: "não votou",
};

/** Quantas linhas de cada tipo por pessoa (nos votos, matérias); o resto fica no crachá. */
export const MAXIMO_POR_TIPO = 12;
/** Atos do presidente: a semana costuma ter 15 ou mais (decretos de estrutura, créditos); no e-mail, os 5 mais recentes. */
export const MAXIMO_ATOS = 5;

const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const semPlacar = (s: string) => s.replace(/\s*Sim:\s*\d.*$/s, "");
/** Como na busca do site (lib/votacao.ts): ementa que a manchete não encurtou é cortada em 150 caracteres; a inteira fica na página. */
const curta = (s: string) => (s.length > 150 ? `${s.slice(0, 149).trimEnd()}…` : s);
const tituloDe = (ementa: string | null, reserva: string) => curta(manchete(ementa ? textoOficial(ementa) : null) || textoOficial(reserva));
// Sem o título da agência (lib/noticias.ts#tituloDaAgencia): uma linha junta as votações da matéria no dia, e a notícia mais
// próxima costuma ser de outra etapa (em 2026-12-11, "aprova em 1º turno" no voto do 2º turno). A ementa oficial não erra.

const vazio = (b: BlocoPessoa) => !b.votos.length && !b.propostas.length && !b.noticias.length && !b.atos.length;

export const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Uma linha do e-mail. `depois` é o fim da linha no texto puro; `etapa`, `selo`, `resultado` e `nota` são o mesmo no HTML. */
interface Linha {
  data: string; antes: string | null; titulo: string; depois: string | null; href: string;
  etapa?: string; selo?: { texto: string; tom: Tom }; resultado?: ItemVoto["resultado"]; nota?: string;
}
export type Tom = "verde" | "vermelho" | "ambar" | "cinza" | "azul";

const textoVoto = (v: ItemVoto) => `${ROTULO_VOTO[v.voto]}${v.resultado ? ` · ${v.resultado === "aprovada" ? "aprovada" : "rejeitada"}` : ""}`;
const principal = (v: ItemVoto) => !!v.votado && /^(texto principal|redação final)/.test(v.votado);

/**
 * Uma linha por matéria e dia: a mesma matéria tem várias votações no dia (requerimentos, texto principal, emendas, destaques).
 * O voto no texto principal (ou na redação final) aparece por inteiro; os demais viram uma contagem, e o link leva à votação
 * do texto principal, cuja página mostra o caminho inteiro.
 */
function linhasDeVotos(votos: ItemVoto[]): Linha[] {
  const grupos = new Map<string, ItemVoto[]>();
  for (const v of votos) {
    const k = `${v.data}|${v.materia ?? v.href}`;
    grupos.set(k, [...(grupos.get(k) ?? []), v]);
  }
  return [...grupos.values()].map((vs): Linha => {
    const p = vs.filter(principal);
    const outros = vs.length - p.length;
    const partes = [
      ...p.map((v) => `${v.votado}: ${textoVoto(v)}`),
      ...(vs.length === 1 && !p.length ? [`${vs[0]!.votado ? `${vs[0]!.votado}: ` : ""}${textoVoto(vs[0]!)}`] : []),
      ...(outros && (vs.length > 1 || p.length) ? [`${p.length ? "e mais " : ""}${outros} ${outros === 1 ? "votação" : "votações"} de emendas, destaques ou requerimentos`] : []),
    ];
    const v = p[0] ?? vs[0]!;
    const resto = vs.length - 1;
    return {
      data: v.data, antes: v.materia, titulo: tituloDe(v.ementa, semPlacar(v.descricao)), depois: partes.join("; "), href: v.href,
      etapa: v.votado, selo: { texto: maiuscula(ROTULO_VOTO[v.voto]), tom: TOM_VOTO[v.voto] }, resultado: v.resultado,
      nota: resto ? `e mais ${resto} ${resto === 1 ? "votação" : "votações"} da mesma matéria no dia (emendas, destaques ou requerimentos)` : undefined,
    };
  });
}

interface Secao { rotulo: string; total: number; itens: Linha[]; ocultos: number; unidade: string }

function linhas(b: BlocoPessoa): Secao[] {
  const secoes = [
    { rotulo: "Votações no Plenário", total: b.votos.length, unidade: "matérias votadas", itens: linhasDeVotos(b.votos) },
    { rotulo: "Propostas apresentadas", total: b.propostas.length, unidade: "propostas", itens: b.propostas.map((p): Linha => ({
      data: p.data, antes: p.materia, titulo: tituloDe(p.ementa, p.materia), depois: p.primeiroAutor ? "primeiro autor" : "coautor", href: p.href,
      selo: { texto: p.primeiroAutor ? "Primeiro autor" : "Coautor", tom: "azul" },
    })) },
    { rotulo: "Assinou", total: b.atos.length, unidade: "atos", itens: b.atos.map((a): Linha => ({ data: a.data, antes: a.materia, titulo: tituloDe(a.ementa, a.materia), depois: null, href: a.href })) },
    { rotulo: "Notícias das agências oficiais", total: b.noticias.length, unidade: "notícias", itens: b.noticias.map((n): Linha => ({
      data: n.data, antes: n.fonte === "camara" ? "Agência Câmara" : "Agência Senado", titulo: n.titulo, depois: null, href: n.href,
    })) },
  ];
  return secoes.filter((s) => s.total > 0).map((s) => {
    const ordenados = s.itens.sort((x, y) => y.data.localeCompare(x.data));
    const max = s.rotulo === "Assinou" ? MAXIMO_ATOS : MAXIMO_POR_TIPO;
    return { ...s, itens: ordenados.slice(0, max), ocultos: Math.max(0, ordenados.length - max) };
  });
}

export interface Email { assunto: string; texto: string; html: string }

/**
 * O e-mail da semana, ou null quando nenhuma pessoa monitorada tem nada na semana (semana vazia não gera e-mail).
 * Pessoas sem nada aparecem numa linha só, no fim.
 */
export function montarEmail(semana: Semana, todos: BlocoPessoa[], site: string, linkCancelar: string): Email | null {
  const blocos = todos.map((b) => ({ ...b, nome: nomeLegivel(b.nome) }));
  const com = blocos.filter((b) => !vazio(b));
  if (!com.length) return null;
  const sem = blocos.filter(vazio);
  const periodo = `${dia(semana.ini)} a ${dia(semana.fim)}`;
  const assunto = `Fiscaliza: a semana de ${periodo} de quem você monitora`;
  const absoluto = (h: string) => (h.startsWith("http") ? h : `${site}${h}`);

  const t: string[] = [`O que os políticos que você monitora fizeram de ${periodo}, segundo a Câmara, o Senado e as agências oficiais.`, ""];
  const secoesPorPessoa = com.map((b) => ({ b, secoes: linhas(b) }));

  for (const { b, secoes } of secoesPorPessoa) {
    t.push(`== ${b.nome} (${b.partidoUf}) ==`, absoluto(b.href));
    for (const s of secoes) {
      t.push("", `${s.rotulo} (${s.total}):`);
      for (const l of s.itens) {
        const cab = [dia(l.data), l.antes].filter(Boolean).join(" · ");
        t.push(`- ${cab}: ${l.titulo}${l.depois ? ` (${l.depois})` : ""}`, `  ${absoluto(l.href)}`);
      }
      if (s.ocultos) t.push(`  (e mais ${s.ocultos} ${s.unidade} na página de ${b.nome}: ${absoluto(b.href)})`);
    }
    t.push("");
  }
  if (sem.length) t.push(`Sem votações nominais, propostas ou notícias na semana: ${sem.map((b) => b.nome).join(", ")}.`, "");

  const rodape = "Você recebe este e-mail porque marcou “Quero receber o resumo semanal” na sua conta do Fiscaliza. Votações simbólicas e de comissões não entram.";
  t.push("--", rodape, `Quem você monitora: ${site}/monitorando`, `Cancelar o resumo: ${linkCancelar}`);

  const html = htmlEmail({ semana, secoesPorPessoa, sem, absoluto, site, linkCancelar, rodape });
  return { assunto, texto: t.join("\n"), html };
}

// ---------- HTML (layout "cartões claros", escolhido em 2026-12-20) ----------
// Tabelas e estilo inline: é o que o Gmail, o Outlook e o Apple Mail mostram igual. Fundo claro de propósito: e-mail escuro
// sai invertido ou desbotado no modo escuro de alguns leitores.

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const diaMes = (iso: string) => `${iso.slice(8, 10)} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;
/** "07 a 13 de dezembro"; "30 de novembro a 06 de dezembro". */
export function periodoPorExtenso(s: Semana): string {
  return s.ini.slice(5, 7) === s.fim.slice(5, 7) ? `${s.ini.slice(8, 10)} a ${diaMes(s.fim)}` : `${diaMes(s.ini)} a ${diaMes(s.fim)}`;
}
const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
/** "GUILHERME DERRITE" → "Guilherme Derrite"; "LUNA ZARATTINI" → "Luna Zarattini"; nome já em caixa mista fica como está. */
export function nomeLegivel(nome: string): string {
  if (/\p{Ll}/u.test(nome)) return nome;
  return nome.toLocaleLowerCase("pt-BR").split(/(\s+|-)/).map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toLocaleUpperCase("pt-BR") + p.slice(1))).join("");
}
export const maiuscula = (x: string) => x.charAt(0).toLocaleUpperCase("pt-BR") + x.slice(1);
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const TOM_VOTO: Record<TipoVoto, Tom> = {
  sim: "verde", nao: "vermelho", abstencao: "ambar", obstrucao: "ambar", art17: "cinza", nao_informado: "cinza", secreto: "cinza", ausente: "cinza",
};
export const CORES: Record<Tom, { fundo: string; texto: string }> = {
  verde: { fundo: "#EAF3DE", texto: "#27500A" }, vermelho: { fundo: "#FCEBEB", texto: "#791F1F" }, ambar: { fundo: "#FAEEDA", texto: "#633806" },
  cinza: { fundo: "#EFEFF4", texto: "#444448" }, azul: { fundo: "#E6F1FB", texto: "#0C447C" },
};
export const FONTE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const CINZA = "#6E6E73";

export const selo = (x: { texto: string; tom: Tom }) =>
  `<span style="display:inline-block;background:${CORES[x.tom].fundo};color:${CORES[x.tom].texto};font-size:12px;font-weight:600;line-height:16px;padding:3px 9px;border-radius:7px">${escapar(x.texto)}</span>`;

export function foto(b: Pick<BlocoPessoa, "nome" | "foto">): string {
  const iniciais = b.nome.split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÁ-Ú]/.test(p)).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return b.foto
    ? `<img src="${escapar(b.foto)}" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border-radius:26px;object-fit:cover;background:#E5E5EA;border:0">`
    : `<div style="width:52px;height:52px;border-radius:26px;background:#E5E5EA;color:#444448;font-size:17px;font-weight:600;line-height:52px;text-align:center">${escapar(iniciais)}</div>`;
}

/** Nas votações, matérias e votações ("4 matérias, 12 votações"): cada linha junta as votações da matéria no dia. */
const contaSecao = (s: Secao) => {
  const n = s.itens.length + s.ocultos;
  return s.rotulo === "Votações no Plenário" && n !== s.total ? `${plural(n, "matéria", "matérias")}, ${plural(s.total, "votação", "votações")}` : String(s.total);
};

function htmlLinha(l: Linha, absoluto: (h: string) => string): string {
  const meta = [dia(l.data), l.antes, l.etapa].filter(Boolean).join(" · ");
  const resultado = l.resultado
    ? ` <span style="font-size:13px;color:${l.resultado === "aprovada" ? "#3B6D11" : "#A32D2D"}">&nbsp;${l.resultado === "aprovada" ? "aprovada" : "rejeitada"}</span>`
    : "";
  return `<tr><td style="padding:12px 0;border-top:1px solid #EDEDF0">
<div style="font-size:12px;line-height:16px;color:${CINZA}">${escapar(meta)}</div>
<a href="${escapar(absoluto(l.href))}" style="display:block;margin:3px 0 0;font-size:15px;line-height:20px;font-weight:600;color:#1C1C1E;text-decoration:none">${escapar(l.titulo)}</a>
${l.selo ? `<div style="margin-top:7px">${selo(l.selo)}${resultado}</div>` : ""}
${l.nota ? `<div style="margin-top:5px;font-size:12px;line-height:16px;color:${CINZA}">${escapar(l.nota)}</div>` : ""}
</td></tr>`;
}

function htmlEmail(o: {
  semana: Semana; secoesPorPessoa: { b: BlocoPessoa; secoes: Secao[] }[]; sem: BlocoPessoa[];
  absoluto: (h: string) => string; site: string; linkCancelar: string; rodape: string;
}): string {
  const { semana, secoesPorPessoa, sem, absoluto, site, linkCancelar, rodape } = o;
  const soma = (rotulo: string) => secoesPorPessoa.reduce((n, x) => n + (x.secoes.find((s) => s.rotulo === rotulo)?.itens.length ?? 0) + (x.secoes.find((s) => s.rotulo === rotulo)?.ocultos ?? 0), 0);
  const contagem = [
    plural(secoesPorPessoa.length, "político com novidade", "políticos com novidade"),
    soma("Votações no Plenário") && plural(soma("Votações no Plenário"), "matéria votada", "matérias votadas"),
    soma("Propostas apresentadas") && plural(soma("Propostas apresentadas"), "proposta", "propostas"),
    soma("Assinou") && plural(soma("Assinou"), "ato assinado", "atos assinados"),
    soma("Notícias das agências oficiais") && plural(soma("Notícias das agências oficiais"), "notícia", "notícias"),
  ].filter(Boolean).join(" · ");
  // Texto que o Gmail mostra ao lado do assunto, na lista de e-mails.
  const previa = secoesPorPessoa.map(({ b, secoes }) => `${b.nome}: ${secoes.map((s) => `${s.itens.length + s.ocultos} ${s.unidade}`).join(", ")}`).join(" · ");

  const cartoes = secoesPorPessoa.map(({ b, secoes }) => `
<tr><td style="padding:12px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:16px;border:1px solid #E5E5EA">
<tr><td style="padding:18px 18px 6px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle">${foto(b)}</td>
<td style="vertical-align:middle;padding-left:12px">
<a href="${escapar(absoluto(b.href))}" style="font-size:18px;line-height:22px;font-weight:700;color:#1C1C1E;text-decoration:none">${escapar(b.nome)}</a>
<div style="font-size:13px;line-height:18px;color:${CINZA}">${escapar([b.partidoUf, b.cargo].filter(Boolean).join(" · "))}</div>
</td></tr></table>
</td></tr>
${secoes.map((s) => `<tr><td style="padding:14px 18px 0">
<div style="font-size:12px;line-height:16px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:${CINZA};padding-bottom:2px">${escapar(s.rotulo)} · ${escapar(contaSecao(s))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${s.itens.map((l) => htmlLinha(l, absoluto)).join("")}</table>
${s.ocultos ? `<div style="font-size:13px;padding:2px 0 4px"><a href="${escapar(absoluto(b.href))}" style="color:#0A63C9;text-decoration:none">e mais ${s.ocultos} ${escapar(s.unidade)} na página de ${escapar(b.nome)}</a></div>` : ""}
</td></tr>`).join("")}
<tr><td align="center" style="padding:14px 18px 20px">
<a href="${escapar(absoluto(b.href))}" style="display:inline-block;background:#0A84FF;color:#FFFFFF;font-size:15px;font-weight:600;line-height:20px;padding:11px 22px;border-radius:22px;text-decoration:none">Ver a página completa</a>
</td></tr>
</table>
</td></tr>`).join("");

  const semAtividade = sem.length ? `
<tr><td style="padding:12px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:16px;border:1px solid #E5E5EA"><tr><td style="padding:14px 18px;font-size:14px;line-height:20px;color:${CINZA}">
Sem votações nominais, propostas ou notícias na semana: ${sem.map((b) => `<a href="${escapar(absoluto(b.href))}" style="color:#1C1C1E;text-decoration:none;font-weight:600">${escapar(b.nome)}</a>`).join(", ")}.
</td></tr></table>
</td></tr>` : "";

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>Fiscaliza · resumo semanal</title></head>
<body style="margin:0;padding:0;background:#F2F2F7">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F2F2F7">${escapar(previa)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F2F7"><tr><td align="center" style="padding:20px 12px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${FONTE};color:#1C1C1E">
<tr><td style="background:#17181D;border-radius:16px;padding:22px 20px">
<div style="font-size:13px;line-height:18px;color:rgba(235,235,245,0.6)">Fiscaliza · resumo semanal</div>
<div style="font-size:26px;line-height:32px;font-weight:700;color:#FFFFFF;margin-top:4px">${escapar(periodoPorExtenso(semana))}</div>
<div style="font-size:14px;line-height:20px;color:rgba(235,235,245,0.85);margin-top:8px">${escapar(contagem)}</div>
<div style="font-size:13px;line-height:18px;color:rgba(235,235,245,0.6);margin-top:10px">O que fizeram os políticos que você monitora, segundo a Câmara, o Senado e as agências oficiais. Cada item leva à página com o placar e a fonte.</div>
</td></tr>
${cartoes}
${semAtividade}
<tr><td style="padding:22px 8px 0;font-size:12px;line-height:17px;color:#8E8E93;text-align:center">
${escapar(rodape)}<br><br>
<a href="${escapar(`${site}/monitorando`)}" style="color:#0A63C9;text-decoration:none">Quem você monitora</a> &nbsp;·&nbsp; <a href="${escapar(linkCancelar)}" style="color:#0A63C9;text-decoration:none">Cancelar o resumo</a>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}
