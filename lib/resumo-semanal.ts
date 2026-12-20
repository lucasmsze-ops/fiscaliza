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

const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const semPlacar = (s: string) => s.replace(/\s*Sim:\s*\d.*$/s, "");
/** Como na busca do site (lib/votacao.ts): ementa que a manchete não encurtou é cortada em 150 caracteres; a inteira fica na página. */
const curta = (s: string) => (s.length > 150 ? `${s.slice(0, 149).trimEnd()}…` : s);
const tituloDe = (ementa: string | null, reserva: string) => curta(manchete(ementa ? textoOficial(ementa) : null) || textoOficial(reserva));
// Sem o título da agência (lib/noticias.ts#tituloDaAgencia): uma linha junta as votações da matéria no dia, e a notícia mais
// próxima costuma ser de outra etapa (em 2026-12-11, "aprova em 1º turno" no voto do 2º turno). A ementa oficial não erra.

const vazio = (b: BlocoPessoa) => !b.votos.length && !b.propostas.length && !b.noticias.length && !b.atos.length;

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface Linha { data: string; antes: string | null; titulo: string; depois: string | null; href: string }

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
    return { data: v.data, antes: v.materia, titulo: tituloDe(v.ementa, semPlacar(v.descricao)), depois: partes.join("; "), href: v.href };
  });
}

interface Secao { rotulo: string; total: number; itens: Linha[]; ocultos: number; unidade: string }

function linhas(b: BlocoPessoa): Secao[] {
  const secoes = [
    { rotulo: "Votações no Plenário", total: b.votos.length, unidade: "matérias votadas", itens: linhasDeVotos(b.votos) },
    { rotulo: "Propostas apresentadas", total: b.propostas.length, unidade: "propostas", itens: b.propostas.map((p): Linha => ({
      data: p.data, antes: p.materia, titulo: tituloDe(p.ementa, p.materia), depois: p.primeiroAutor ? "primeiro autor" : "coautor", href: p.href,
    })) },
    { rotulo: "Assinou", total: b.atos.length, unidade: "atos", itens: b.atos.map((a): Linha => ({ data: a.data, antes: a.materia, titulo: tituloDe(a.ementa, a.materia), depois: null, href: a.href })) },
    { rotulo: "Notícias das agências oficiais", total: b.noticias.length, unidade: "notícias", itens: b.noticias.map((n): Linha => ({
      data: n.data, antes: null, titulo: n.titulo, depois: n.fonte === "camara" ? "Agência Câmara" : "Agência Senado", href: n.href,
    })) },
  ];
  return secoes.filter((s) => s.total > 0).map((s) => {
    const ordenados = s.itens.sort((x, y) => y.data.localeCompare(x.data));
    return { ...s, itens: ordenados.slice(0, MAXIMO_POR_TIPO), ocultos: Math.max(0, ordenados.length - MAXIMO_POR_TIPO) };
  });
}

export interface Email { assunto: string; texto: string; html: string }

/**
 * O e-mail da semana, ou null quando nenhuma pessoa monitorada tem nada na semana (semana vazia não gera e-mail).
 * Pessoas sem nada aparecem numa linha só, no fim.
 */
export function montarEmail(semana: Semana, blocos: BlocoPessoa[], site: string, linkCancelar: string): Email | null {
  const com = blocos.filter((b) => !vazio(b));
  if (!com.length) return null;
  const sem = blocos.filter(vazio);
  const periodo = `${dia(semana.ini)} a ${dia(semana.fim)}`;
  const assunto = `Fiscaliza: a semana de ${periodo} de quem você monitora`;
  const absoluto = (h: string) => (h.startsWith("http") ? h : `${site}${h}`);

  const t: string[] = [`O que os políticos que você monitora fizeram de ${periodo}, segundo a Câmara, o Senado e as agências oficiais.`, ""];
  const h: string[] = [
    `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:600px;margin:0 auto;color:#1c1c1e;line-height:1.45">`,
    `<p style="font-size:13px;color:#6e6e73;margin:0 0 4px">Fiscaliza · resumo semanal</p>`,
    `<h1 style="font-size:22px;margin:0 0 8px">A semana de ${periodo}</h1>`,
    `<p style="font-size:15px;margin:0 0 20px;color:#3a3a3c">O que os políticos que você monitora fizeram, segundo a Câmara, o Senado e as agências oficiais. Cada item leva à página com a fonte.</p>`,
  ];

  for (const b of com) {
    t.push(`== ${b.nome} (${b.partidoUf}) ==`, absoluto(b.href));
    h.push(`<h2 style="font-size:18px;margin:24px 0 4px"><a href="${escapar(absoluto(b.href))}" style="color:#0a63c9;text-decoration:none">${escapar(b.nome)}</a> <span style="font-size:14px;font-weight:normal;color:#6e6e73">${escapar(b.partidoUf)}</span></h2>`);
    for (const s of linhas(b)) {
      t.push("", `${s.rotulo} (${s.total}):`);
      h.push(`<p style="font-size:13px;font-weight:600;color:#6e6e73;margin:14px 0 6px;text-transform:uppercase;letter-spacing:.3px">${escapar(s.rotulo)} (${s.total})</p><ul style="margin:0;padding-left:18px">`);
      for (const l of s.itens) {
        const cab = [dia(l.data), l.antes].filter(Boolean).join(" · ");
        t.push(`- ${cab}: ${l.titulo}${l.depois ? ` (${l.depois})` : ""}`, `  ${absoluto(l.href)}`);
        h.push(`<li style="margin:0 0 8px;font-size:15px"><span style="color:#6e6e73;font-size:13px">${escapar(cab)}</span><br><a href="${escapar(absoluto(l.href))}" style="color:#1c1c1e">${escapar(l.titulo)}</a>${l.depois ? ` <span style="color:#6e6e73;font-size:13px">· ${escapar(l.depois)}</span>` : ""}</li>`);
      }
      h.push("</ul>");
      if (s.ocultos) {
        const resto = `e mais ${s.ocultos} ${s.unidade} na página de ${b.nome}`;
        t.push(`  (${resto}: ${absoluto(b.href)})`);
        h.push(`<p style="font-size:13px;margin:4px 0 0"><a href="${escapar(absoluto(b.href))}" style="color:#0a63c9">${escapar(resto)}</a></p>`);
      }
    }
    t.push("");
  }

  if (sem.length) {
    const nomes = sem.map((b) => b.nome).join(", ");
    t.push(`Sem votações nominais, propostas ou notícias na semana: ${nomes}.`, "");
    h.push(`<p style="font-size:14px;color:#6e6e73;margin:24px 0 0">Sem votações nominais, propostas ou notícias na semana: ${escapar(nomes)}.</p>`);
  }

  const rodape = "Você recebe este e-mail porque marcou “Quero receber o resumo semanal” na sua conta do Fiscaliza. Votações simbólicas e de comissões não entram.";
  t.push("--", rodape, `Quem você monitora: ${site}/monitorando`, `Cancelar o resumo: ${linkCancelar}`);
  h.push(
    `<hr style="border:none;border-top:1px solid #e5e5ea;margin:28px 0 12px">`,
    `<p style="font-size:12px;color:#8e8e93;margin:0 0 6px">${escapar(rodape)}</p>`,
    `<p style="font-size:12px;margin:0"><a href="${escapar(`${site}/monitorando`)}" style="color:#0a63c9">Quem você monitora</a> · <a href="${escapar(linkCancelar)}" style="color:#0a63c9">Cancelar o resumo</a></p>`,
    "</div>",
  );
  return { assunto, texto: t.join("\n"), html: h.join("\n") };
}
