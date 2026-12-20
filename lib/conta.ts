/**
 * Conta opcional (E23z, princípio 3 revisto em 2026-12-05): entrar com o Google pelo Supabase Auth, só com `fetch`
 * (CLAUDE.md: preferir a plataforma a biblioteca). Fluxo PKCE, todo no servidor:
 *   /auth/entrar  → guarda o verificador num cookie e manda para `/auth/v1/authorize?provider=google`
 *   Google → Supabase → /auth/retorno?code=… → `/auth/v1/token?grant_type=pkce` → cookies de sessão
 * Os tokens ficam em cookies httpOnly (o JavaScript da página não os lê). O cookie `fz_conta` só guarda o e-mail, para o
 * topo mostrar que a pessoa entrou sem pedir nada ao servidor. Só roda no servidor (route handlers e /entrar).
 *
 * O Supabase sempre pede ao Google `email profile` (código do supabase/auth, provider/google.go, conferido em
 * 2026-12-05): nome e foto ficam guardados com a conta, mas o site não os mostra nem usa.
 */
import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { cliente } from "./supabase";

/** true enquanto o app OAuth do Google está no modo "Teste" (só os e-mails cadastrados lá entram). Publicado em 2026-12-05: aberto a todos. */
export const LOGIN_EM_TESTE = false;

export const COOKIE = {
  verificador: "fz_verificador",
  volta: "fz_volta",
  acesso: "fz_acesso",
  renovar: "fz_renovar",
  conta: "fz_conta",
} as const;

/** A sessão dura até a pessoa sair (ou 60 dias sem visita): o refresh token renova o acesso. */
export const DURACAO_SESSAO = 60 * 24 * 3600;

const base64url = (b: Buffer) => b.toString("base64url");
export const novoVerificador = () => base64url(randomBytes(32));
export const desafio = (verificador: string) => base64url(createHash("sha256").update(verificador).digest());

/** Para onde voltar depois de entrar: só caminhos deste site ("/monitorando"), nunca outro domínio ("//x.com"). */
export function voltaSegura(v: string | null | undefined): string {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") && !v.startsWith("/auth/") ? v : "/";
}

export function urlAutorizar(retorno: string, verificador: string): string {
  const { url } = cliente("publicavel");
  const q = new URLSearchParams({ provider: "google", redirect_to: retorno, code_challenge: desafio(verificador), code_challenge_method: "s256" });
  return `${url}/auth/v1/authorize?${q}`;
}

export interface Sessao { acesso: string; renovar: string; expiraEm: number; email: string }

interface RespostaToken { access_token: string; refresh_token: string; expires_in: number; user?: { email?: string } }

async function token(grant: "pkce" | "refresh_token", corpo: object): Promise<Sessao | null> {
  const { url, chave } = cliente("publicavel");
  const r = await fetch(`${url}/auth/v1/token?grant_type=${grant}`, {
    method: "POST",
    headers: { apikey: chave, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) return null;
  const t = (await r.json()) as RespostaToken;
  return { acesso: t.access_token, renovar: t.refresh_token, expiraEm: t.expires_in, email: t.user?.email ?? "" };
}

export const trocarCodigo = (codigo: string, verificador: string) => token("pkce", { auth_code: codigo, code_verifier: verificador });
export const renovarSessao = (renovar: string) => token("refresh_token", { refresh_token: renovar });

/** Cabeçalhos de um pedido feito em nome da pessoa (o token dela no Authorization; a chave publicável no apikey). */
function comoPessoa(acesso: string) {
  const { url, chave } = cliente("publicavel");
  return { url, headers: { apikey: chave, Authorization: `Bearer ${acesso}`, "Content-Type": "application/json" } };
}

/** Encerra a sessão no Supabase (só neste aparelho); falha silenciosa: os cookies saem de qualquer jeito. */
export async function encerrar(acesso: string): Promise<void> {
  const { url, headers } = comoPessoa(acesso);
  await fetch(`${url}/auth/v1/logout?scope=local`, { method: "POST", headers, signal: AbortSignal.timeout(15_000) }).catch(() => {});
}

/** Apaga a conta da própria pessoa (função `excluir_minha_conta`, migração 0016). */
export async function excluirConta(acesso: string): Promise<boolean> {
  const { url, headers } = comoPessoa(acesso);
  const r = await fetch(`${url}/rest/v1/rpc/excluir_minha_conta`, { method: "POST", headers, body: "{}", signal: AbortSignal.timeout(15_000) });
  return r.ok;
}

// ---------- Cookies (route handlers) ----------


const opcoes = (req: NextRequest, maxAge: number, httpOnly = true) =>
  ({ httpOnly, secure: req.nextUrl.protocol === "https:", sameSite: "lax" as const, path: "/", maxAge });

/** Grava a sessão: os tokens só para o servidor, o e-mail também para o topo (sem token, só exibição). */
export function gravarSessao(req: NextRequest, res: NextResponse, s: Sessao): void {
  res.cookies.set(COOKIE.acesso, s.acesso, opcoes(req, Math.max(60, s.expiraEm - 60)));
  res.cookies.set(COOKIE.renovar, s.renovar, opcoes(req, DURACAO_SESSAO));
  if (s.email) res.cookies.set(COOKIE.conta, encodeURIComponent(s.email), opcoes(req, DURACAO_SESSAO, false));
}

export function apagarSessao(res: NextResponse): void {
  for (const c of [COOKIE.acesso, COOKIE.renovar, COOKIE.conta, COOKIE.verificador, COOKIE.volta]) res.cookies.delete(c);
}

/** Token de acesso válido: o do cookie ou, se expirou, um novo pelo refresh token (null = sem sessão). */
export async function acessoAtual(req: NextRequest): Promise<{ acesso: string; renovada: Sessao | null } | null> {
  const acesso = req.cookies.get(COOKIE.acesso)?.value;
  if (acesso) return { acesso, renovada: null };
  const renovar = req.cookies.get(COOKIE.renovar)?.value;
  const s = renovar ? await renovarSessao(renovar) : null;
  return s ? { acesso: s.acesso, renovada: s } : null;
}

// ---------- Escolhas na conta (login, parte 2; tabela escolhas_conta, migração 0017) ----------

/** Id da pessoa (`sub`) no token. Sem conferir a assinatura: quem confere é o Supabase, e o RLS só deixa a própria linha. */
export function usuarioDoToken(acesso: string): string | null {
  try {
    const sub = (JSON.parse(Buffer.from(acesso.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown }).sub;
    return typeof sub === "string" && /^[0-9a-f-]{36}$/i.test(sub) ? sub : null;
  } catch { return null; }
}

/** A linha da pessoa: `undefined` = ainda não existe; null = falhou. */
export async function lerEscolhas(acesso: string): Promise<{ monitorando: unknown; quem_votei: unknown } | undefined | null> {
  const id = usuarioDoToken(acesso);
  if (!id) return null;
  const { url, headers } = comoPessoa(acesso);
  const r = await fetch(`${url}/rest/v1/escolhas_conta?select=monitorando,quem_votei&usuario=eq.${id}`, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!r.ok) return null;
  const linhas = (await r.json()) as { monitorando: unknown; quem_votei: unknown }[];
  return linhas[0];
}

export async function gravarEscolhas(acesso: string, e: { monitorando: unknown; quemVotei: unknown }): Promise<boolean> {
  const id = usuarioDoToken(acesso);
  if (!id) return false;
  const { url, headers } = comoPessoa(acesso);
  const r = await fetch(`${url}/rest/v1/escolhas_conta?on_conflict=usuario`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ usuario: id, monitorando: e.monitorando, quem_votei: e.quemVotei, atualizado_em: new Date().toISOString() }),
    signal: AbortSignal.timeout(15_000),
  });
  return r.ok;
}

// ---------- Resumo semanal por e-mail (inscrição própria; migração 0018) ----------

/** A pessoa está inscrita? null = falhou. */
export async function inscritoNoResumo(acesso: string): Promise<boolean | null> {
  const id = usuarioDoToken(acesso);
  if (!id) return null;
  const { url, headers } = comoPessoa(acesso);
  const r = await fetch(`${url}/rest/v1/inscricoes_resumo?select=usuario&usuario=eq.${id}`, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  return r.ok ? ((await r.json()) as unknown[]).length > 0 : null;
}

export async function mudarInscricao(acesso: string, inscrever: boolean): Promise<boolean> {
  const id = usuarioDoToken(acesso);
  if (!id) return false;
  const { url, headers } = comoPessoa(acesso);
  const r = inscrever
    ? await fetch(`${url}/rest/v1/inscricoes_resumo?on_conflict=usuario`, {
      method: "POST", headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ usuario: id }), signal: AbortSignal.timeout(15_000),
    })
    : await fetch(`${url}/rest/v1/inscricoes_resumo?usuario=eq.${id}`, { method: "DELETE", headers, signal: AbortSignal.timeout(15_000) });
  return r.ok;
}

/** Descadastro pelo link do e-mail, sem login: só apaga a inscrição daquele token. "nao-existe": já cancelada ou conta excluída. */
export async function descadastrarPorToken(token: string): Promise<"feito" | "nao-existe" | "falhou"> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return "nao-existe";
  const { url, chave } = cliente("publicavel");
  const r = await fetch(`${url}/rest/v1/rpc/descadastrar_resumo`, {
    method: "POST", headers: { apikey: chave, "Content-Type": "application/json" }, body: JSON.stringify({ t: token }), signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!r?.ok) return "falhou";
  return (await r.json()) === true ? "feito" : "nao-existe";
}

/** Avisos (E23zc): as matérias que a pessoa marcou, como "camara|PEC 287/2016". null: falhou. */
export async function avisosDaPessoa(acesso: string): Promise<string[] | null> {
  const id = usuarioDoToken(acesso);
  if (!id) return null;
  const { url, headers } = comoPessoa(acesso);
  const r = await fetch(`${url}/rest/v1/avisos?select=casa,materia&usuario=eq.${id}&order=criado_em`, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => null);
  return r?.ok ? ((await r.json()) as { casa: string; materia: string }[]).map((a) => `${a.casa}|${a.materia}`) : null;
}

/** Marca ou desmarca uma matéria. "cheio": já há 50 marcadas (teto da tabela). */
export async function mudarAviso(acesso: string, casa: "camara" | "senado", materia: string, quer: boolean): Promise<"ok" | "cheio" | "falhou"> {
  const id = usuarioDoToken(acesso);
  if (!id) return "falhou";
  const { url, headers } = comoPessoa(acesso);
  const r = quer
    ? await fetch(`${url}/rest/v1/avisos?on_conflict=usuario,casa,materia`, {
      method: "POST", headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ usuario: id, casa, materia }), signal: AbortSignal.timeout(15_000),
    }).catch(() => null)
    : await fetch(`${url}/rest/v1/avisos?usuario=eq.${id}&casa=eq.${casa}&materia=eq.${encodeURIComponent(materia)}`, { method: "DELETE", headers, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (r?.ok) return "ok";
  // Só o código e a mensagem do banco (nada da pessoa), para o log da Vercel.
  console.error(`avisos ${quer ? "insert" : "delete"}: ${r ? `HTTP ${r.status} ${(await r.text().catch(() => "")).slice(0, 300)}` : "sem resposta"}`);
  // O teto de 50 está na política de insert: o PostgREST responde 403 (violação de RLS).
  return quer && r?.status === 403 ? "cheio" : "falhou";
}

/** "Parar este aviso" pelo link do e-mail, sem login: apaga só o aviso daquele token. */
export async function pararAvisoPorToken(token: string): Promise<"feito" | "nao-existe" | "falhou"> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return "nao-existe";
  const { url, chave } = cliente("publicavel");
  const r = await fetch(`${url}/rest/v1/rpc/parar_aviso`, {
    method: "POST", headers: { apikey: chave, "Content-Type": "application/json" }, body: JSON.stringify({ t: token }), signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!r?.ok) return "falhou";
  return (await r.json()) === true ? "feito" : "nao-existe";
}
