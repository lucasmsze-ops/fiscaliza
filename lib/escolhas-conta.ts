/**
 * Escolhas salvas na conta (login, parte 2; tabela `escolhas_conta`, migração 0017): o Monitorando e o "Quem votei" no
 * mesmo formato do localStorage. Aqui ficam só as regras, sem estado, usadas no navegador (lib/sincronizar-conta.ts) e
 * no servidor (/api/escolhas):
 * - `validar`: o servidor só grava o formato esperado, com limite de tamanho.
 * - `mesclar*`: na primeira vez que a pessoa entra num aparelho, o que estava no navegador soma com o que está na conta
 *   (nada se perde). Depois disso, a conta manda: o navegador passa a ser uma cópia dela.
 */
import type { Acompanhado, EstadoMonitorando } from "./monitorando";
import { CARGOS, type AnoEleicao, type Escolha, type Santinho } from "./quem-votei";

export type EstadoQuemVotei = Partial<Record<AnoEleicao, Santinho>>;
export interface Escolhas { monitorando: EstadoMonitorando; quemVotei: EstadoQuemVotei }

/** Bytes do JSON das duas partes (o banco recusa a partir de 256 KB; o site corta antes). */
export const LIMITE_BYTES = 200_000;

const texto = (v: unknown, max = 300): v is string => typeof v === "string" && v.length <= max;
const textoOuNulo = (v: unknown, max = 300) => v === null || v === undefined || texto(v, max);

function pessoaValida(p: unknown): p is Acompanhado {
  if (!p || typeof p !== "object") return false;
  const x = p as Record<string, unknown>;
  return texto(x.id, 120) && texto(x.nome, 200) && texto(x.desde, 10) && typeof x.base === "boolean";
}

function escolhaValida(e: unknown): e is Escolha {
  if (!e || typeof e !== "object") return false;
  const x = e as Record<string, unknown>;
  return texto(x.id, 120) && texto(x.nome, 200) && (x.tipo === "politico" || x.tipo === "executivo") && typeof x.eleito === "boolean"
    && textoOuNulo(x.fotoUrl, 500) && texto(x.partido, 60) && texto(x.situacao, 120) && textoOuNulo(x.href, 200) && textoOuNulo(x.numero, 10);
}

function santinhoValido(s: unknown): s is Santinho {
  if (!s || typeof s !== "object") return false;
  const x = s as Record<string, unknown>;
  if (!textoOuNulo(x.uf, 2) || !x.escolhas || typeof x.escolhas !== "object") return false;
  const cargos = new Set<string>(CARGOS.map((c) => c.chave));
  return Object.entries(x.escolhas as Record<string, unknown>).every(([k, v]) =>
    cargos.has(k) && Array.isArray(v) && v.length <= 2 && v.every(escolhaValida));
}

/** O corpo que o navegador manda é exatamente o formato esperado? null = recusar. */
export function validar(corpo: unknown): Escolhas | null {
  if (!corpo || typeof corpo !== "object") return null;
  const { monitorando: m, quemVotei: q } = corpo as Record<string, unknown>;
  if (!m || typeof m !== "object" || !q || typeof q !== "object" || Array.isArray(q)) return null;
  const { pessoas, vistos } = m as Record<string, unknown>;
  if (!Array.isArray(pessoas) || pessoas.length > 2000 || !pessoas.every(pessoaValida)) return null;
  if (!Array.isArray(vistos) || vistos.length > 20000 || !vistos.every((v) => texto(v, 200))) return null;
  if (!Object.entries(q).every(([ano, s]) => /^\d{4}$/.test(ano) && santinhoValido(s))) return null;
  const e: Escolhas = { monitorando: { pessoas, vistos }, quemVotei: q as EstadoQuemVotei };
  return new TextEncoder().encode(JSON.stringify(e)).length <= LIMITE_BYTES ? e : null;
}

/** Soma o Monitorando do navegador com o da conta: todas as pessoas (a data mais antiga) e tudo o que já foi visto. */
export function mesclarMonitorando(local: EstadoMonitorando, conta: EstadoMonitorando): EstadoMonitorando {
  const porId = new Map<string, Acompanhado>();
  for (const p of [...conta.pessoas, ...local.pessoas]) {
    const ja = porId.get(p.id);
    porId.set(p.id, ja ? { ...ja, desde: ja.desde < p.desde ? ja.desde : p.desde, base: ja.base || p.base } : p);
  }
  return { pessoas: [...porId.values()], vistos: [...new Set([...conta.vistos, ...local.vistos])] };
}

/** Soma o "Quem votei": por eleição e cargo, vale o que está na conta; o navegador preenche só o que a conta não tem. */
export function mesclarQuemVotei(local: EstadoQuemVotei, conta: EstadoQuemVotei): EstadoQuemVotei {
  const anos = new Set([...Object.keys(local), ...Object.keys(conta)].map(Number) as AnoEleicao[]);
  const r: EstadoQuemVotei = {};
  for (const ano of anos) {
    const l = local[ano], c = conta[ano];
    if (!l || !c) { r[ano] = (c ?? l)!; continue; }
    const escolhas = { ...l.escolhas };
    for (const [k, v] of Object.entries(c.escolhas)) if (v && v.length) escolhas[k as keyof typeof escolhas] = v;
    r[ano] = { uf: c.uf ?? l.uf, escolhas };
  }
  return r;
}
