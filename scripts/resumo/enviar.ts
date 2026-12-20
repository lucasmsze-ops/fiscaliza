/**
 * Resumo semanal por e-mail (`npm run resumo`; workflow .github/workflows/resumo.yml, toda segunda-feira).
 *
 * Para cada inscrito (`inscricoes_resumo`, migração 0018): quem ele monitora (`escolhas_conta`), o que essas pessoas fizeram
 * na semana anterior (votações nominais do Plenário, propostas apresentadas, notícias das agências e, para o presidente, os
 * atos sem rotina), montado por lib/resumo-semanal.ts e enviado pelo Gmail (lib/smtp.ts). Semana vazia não gera e-mail;
 * quem já recebeu a semana não recebe de novo (`ultimo_envio`). O e-mail de cada pessoa vem da API de admin do Supabase
 * Auth e nunca aparece no log.
 *
 * Opções: --sem-enviar (grava as prévias em HTML numa pasta temporária e não envia), --so=<e-mail> (só essa pessoa),
 * --forcar (envia mesmo para quem já recebeu a semana), --hoje=AAAA-MM-DD (outra semana, para testar),
 * --monitorando=id,id (só grava a prévia em HTML do e-mail de quem monitorasse esses políticos; não lê inscritos nem envia).
 * Variáveis: SUPABASE_URL, SUPABASE_SECRET_KEY; para enviar, GMAIL_USUARIO e GMAIL_SENHA_APP; SITE_URL (opcional).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rotuloCargo } from "../../lib/card";
import { hojeBrasil } from "../../lib/datas";
import { montarEmail, semanaAnterior, type BlocoPessoa, type ItemVoto } from "../../lib/resumo-semanal";
import { Smtp } from "../../lib/smtp";
import { cliente, selecionar, type Cliente } from "../../lib/supabase";
import { hrefVotacao, rotuloVotado } from "../../lib/votacao";
import type { Politico, TipoVoto } from "../../lib/types";

const args = process.argv.slice(2);
const opcao = (nome: string) => args.find((a) => a.startsWith(`--${nome}=`))?.split("=").slice(1).join("=");
const SEM_ENVIAR = args.includes("--sem-enviar");
const FORCAR = args.includes("--forcar");
const SO = opcao("so")?.toLowerCase() ?? null;
const SITE = (process.env.SITE_URL || "https://fiscaliza-rho.vercel.app").replace(/\/$/, "");
const SEMANA = semanaAnterior(opcao("hoje") ?? hojeBrasil());

const semEmails = (s: string) => s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<e-mail>");
/** Lista para `in.(...)` do PostgREST, com aspas (os ids de votação têm dois-pontos). */
const lista = (xs: Iterable<string>) => encodeURIComponent(`(${[...xs].map((x) => `"${x.replace(/"/g, "")}"`).join(",")})`);

interface Inscricao { usuario: string; token: string; ultimo_envio: string | null }
interface Escolhas { usuario: string; monitorando: { pessoas?: { id: string; nome: string }[] } }

async function emails(c: Cliente): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  const jwt = c.chave.startsWith("eyJ");
  for (let pagina = 1; ; pagina++) {
    const r = await fetch(`${c.url}/auth/v1/admin/users?page=${pagina}&per_page=1000`, {
      headers: { apikey: c.chave, ...(jwt ? { Authorization: `Bearer ${c.chave}` } : {}) }, signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`Auth admin: HTTP ${r.status}`);
    const { users } = (await r.json()) as { users: { id: string; email?: string }[] };
    for (const u of users) if (u.email) m.set(u.id, u.email);
    if (users.length < 1000) return m;
  }
}

async function marcarEnviado(c: Cliente, usuario: string) {
  const jwt = c.chave.startsWith("eyJ");
  const r = await fetch(`${c.url}/rest/v1/inscricoes_resumo?usuario=eq.${usuario}`, {
    method: "PATCH",
    headers: { apikey: c.chave, ...(jwt ? { Authorization: `Bearer ${c.chave}` } : {}), "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ ultimo_envio: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`ultimo_envio: HTTP ${r.status}`);
}

/** Tudo o que aconteceu na semana com as pessoas monitoradas, por id do site. */
async function blocosDaSemana(c: Cliente, ids: Set<string>): Promise<Map<string, BlocoPessoa>> {
  const { ini, fim } = SEMANA;
  const blocos = new Map<string, BlocoPessoa>();
  const politicos = [...ids].filter((x) => !x.startsWith("executivo-"));
  const executivos = [...ids].filter((x) => x.startsWith("executivo-"));

  if (politicos.length) {
    const ps = await selecionar<{ id: string; nome_urna: string; partido: string | null; uf: string | null; cargo: Politico["cargo"]; genero: Politico["genero"]; foto_url: string | null; status: Politico["status"] }>(
      c, "politicos", `select=id,nome_urna,partido,uf,cargo,genero,foto_url,status&id=in.${lista(politicos)}&order=id`);
    // Como no crachá (components/Cracha.tsx): a cadeira que a pessoa ocupa hoje; quem foi eleito para outra ganha "senador eleito".
    const emCurso = await selecionar<{ politico_id: string; cargo: Politico["cargo"]; uf: string | null }>(
      c, "mandatos", `select=politico_id,cargo,uf&politico_id=in.${lista(politicos)}&fim=is.null&order=politico_id,inicio`);
    const cadeira = new Map(emCurso.map((m) => [m.politico_id, m]));
    for (const p of ps) {
      const m = cadeira.get(p.id);
      const eleito = p.status === "eleito" || p.status === "reeleito";
      const a = p.genero === "feminino" ? "a" : "o";
      const doCargo = rotuloCargo({ cargo: p.cargo, genero: p.genero } as Politico);
      const cargo = m
        ? [rotuloCargo({ cargo: m.cargo, genero: p.genero } as Politico), eleito && m.cargo !== p.cargo ? `${doCargo.toLowerCase()} eleit${a}` : null].filter(Boolean).join(" · ")
        : eleito ? `${doCargo} eleit${a}` : doCargo;
      blocos.set(p.id, {
        nome: p.nome_urna, partidoUf: [p.partido, m?.uf ?? p.uf].filter(Boolean).join("-"), href: `/p/${p.id}`,
        cargo, foto: p.foto_url, votos: [], propostas: [], noticias: [], atos: [],
      });
    }
  }
  if (executivos.length) {
    const es = await selecionar<{ cargo: string; uf: string | null; nome_urna: string; partido: string; genero: string | null; foto_url: string | null }>(
      c, "executivos", "select=cargo,uf,nome_urna,partido,genero,foto_url&ano=eq.2026&order=id");
    for (const e of es) {
      const id = `executivo-${e.cargo === "presidente" ? "presidente" : (e.uf ?? "").toLowerCase()}`;
      const a = e.genero === "feminino" ? "a" : "o";
      const cargo = e.cargo === "presidente" ? `Presidente eleit${a}` : `Governador${e.genero === "feminino" ? "a" : ""} eleit${a}`;
      if (ids.has(id)) blocos.set(id, { nome: e.nome_urna, partidoUf: e.uf ? `${e.partido}-${e.uf}` : e.partido, href: `/executivos/${id.slice(10)}`, cargo, foto: e.foto_url, votos: [], propostas: [], noticias: [], atos: [] });
    }
  }

  // Votações nominais da semana e o voto de cada monitorado.
  const vs = await selecionar<{ id: string; data: string; proposicao: string | null; ementa: string | null; descricao: string; resultado: ItemVoto["resultado"] }>(
    c, "votacoes", `select=id,data,proposicao,ementa,descricao,resultado&data=gte.${ini}&data=lte.${fim}&order=id`);
  if (vs.length && politicos.length) {
    const porId = new Map(vs.map((v) => [v.id, v]));
    const votos = await selecionar<{ votacao_id: string; politico_id: string; voto: TipoVoto }>(
      c, "votos", `select=votacao_id,politico_id,voto&votacao_id=in.${lista(porId.keys())}&politico_id=in.${lista(politicos)}&order=votacao_id,politico_id`);
    for (const v of votos) {
      const x = porId.get(v.votacao_id)!;
      blocos.get(v.politico_id)?.votos.push({ data: x.data, materia: x.proposicao, ementa: x.ementa, descricao: x.descricao, voto: v.voto, resultado: x.resultado, href: hrefVotacao(x.id), votado: rotuloVotado(x) || undefined });
    }
  }

  // Propostas apresentadas na semana com um monitorado entre os autores.
  const props = await selecionar<{ id: string; tipo: string; numero: number; ano: number; ementa: string | null; apresentacao: string; url_oficial: string }>(
    c, "proposicoes", `select=id,tipo,numero,ano,ementa,apresentacao,url_oficial&apresentacao=gte.${ini}&apresentacao=lte.${fim}&order=id`);
  if (props.length && politicos.length) {
    const porId = new Map(props.map((p) => [p.id, p]));
    const autores = await selecionar<{ proposicao_id: string; politico_id: string; ordem: number }>(
      c, "proposicoes_autores", `select=proposicao_id,politico_id,ordem&proposicao_id=in.${lista(porId.keys())}&politico_id=in.${lista(politicos)}&order=proposicao_id,politico_id`);
    for (const a of autores) {
      const p = porId.get(a.proposicao_id)!;
      blocos.get(a.politico_id)?.propostas.push({ data: p.apresentacao, materia: `${p.tipo} ${p.numero}/${p.ano}`, ementa: p.ementa, primeiroAutor: a.ordem === 1, href: p.url_oficial });
    }
  }

  // Notícias das agências que citam um monitorado.
  if (politicos.length) {
    const ns = await selecionar<{ titulo: string; url: string; data: string; fonte: "camara" | "senado"; politicos: string[] }>(
      c, "noticias", `select=titulo,url,data,fonte,politicos&politicos=ov.${encodeURIComponent(`{${politicos.join(",")}}`)}&data=gte.${ini}&data=lte.${fim}T23:59:59&order=id`);
    for (const n of ns) for (const p of n.politicos) blocos.get(p)?.noticias.push({ data: n.data.slice(0, 10), titulo: n.titulo, fonte: n.fonte, href: n.url });
  }

  // O que o presidente assinou na semana, sem os atos de rotina.
  const pres = blocos.get("executivo-presidente");
  if (pres) {
    const atos = await selecionar<{ tipo: string; numero: string; data: string; ementa: string; url: string }>(
      c, "atos_executivo", `select=tipo,numero,data,ementa,url&data=gte.${ini}&data=lte.${fim}&rotina=is.null&order=id`);
    const nome: Record<string, string> = { LEI: "Lei", LCP: "Lei Complementar", DEC: "Decreto", MPV: "Medida Provisória" };
    for (const a of atos) pres.atos.push({ data: a.data, materia: `${nome[a.tipo] ?? a.tipo} ${a.numero}`, ementa: a.ementa, href: a.url });
  }
  return blocos;
}

async function main() {
  const c = cliente("secreta");
  const MONITORANDO = opcao("monitorando")?.split(",").map((x) => x.trim()).filter(Boolean);
  if (MONITORANDO?.length) {
    const blocos = await blocosDaSemana(c, new Set(MONITORANDO));
    const e = montarEmail(SEMANA, MONITORANDO.map((id) => blocos.get(id)).filter((b): b is BlocoPessoa => !!b), SITE, `${SITE}/resumo/descadastrar`);
    if (!e) { console.log(`Semana de ${SEMANA.ini} a ${SEMANA.fim}: nada para esses políticos.`); return; }
    const arq = join(tmpdir(), `fiscaliza-resumo-previa-${SEMANA.fim}.html`);
    writeFileSync(arq, e.html);
    console.log(`Prévia (${e.assunto}): ${arq}`);
    return;
  }
  console.log(`Semana de ${SEMANA.ini} a ${SEMANA.fim}${SEM_ENVIAR ? " (prévia, sem enviar)" : ""}`);
  const inscricoes = await selecionar<Inscricao>(c, "inscricoes_resumo", "select=usuario,token,ultimo_envio&order=usuario");
  if (!inscricoes.length) { console.log("Nenhum inscrito."); return; }
  const [mapaEmails, escolhas] = await Promise.all([
    emails(c),
    selecionar<Escolhas>(c, "escolhas_conta", `select=usuario,monitorando&usuario=in.${lista(inscricoes.map((i) => i.usuario))}&order=usuario`),
  ]);
  const monitorados = new Map(escolhas.map((e) => [e.usuario, (e.monitorando.pessoas ?? []).map((p) => p.id)]));
  const todos = new Set([...monitorados.values()].flat());
  const blocos = todos.size ? await blocosDaSemana(c, todos) : new Map<string, BlocoPessoa>();

  const pasta = join(tmpdir(), `fiscaliza-resumo-${SEMANA.fim}`);
  if (SEM_ENVIAR) mkdirSync(pasta, { recursive: true });
  let smtp: Smtp | null = null;
  const conta = { enviados: 0, vazios: 0, semMonitorar: 0, jaRecebeu: 0, falhas: 0 };

  try {
    for (const [n, i] of inscricoes.entries()) {
      const email = mapaEmails.get(i.usuario);
      if (!email || (SO && email.toLowerCase() !== SO)) continue;
      if (!FORCAR && i.ultimo_envio && i.ultimo_envio.slice(0, 10) > SEMANA.fim) { conta.jaRecebeu++; continue; }
      const ids = monitorados.get(i.usuario) ?? [];
      if (!ids.length) { conta.semMonitorar++; continue; }
      const linkCancelar = `${SITE}/api/resumo/descadastrar?t=${i.token}`;
      const e = montarEmail(SEMANA, ids.map((id) => blocos.get(id)).filter((b): b is BlocoPessoa => !!b), SITE, linkCancelar);
      if (!e) { conta.vazios++; continue; }
      if (SEM_ENVIAR) {
        writeFileSync(join(pasta, `inscrito-${n + 1}.html`), `<!-- ${e.assunto} -->\n${e.html}`);
        conta.enviados++;
        continue;
      }
      try {
        smtp ??= await Smtp.conectar({ host: "smtp.gmail.com", porta: 465, usuario: process.env.GMAIL_USUARIO!, senha: process.env.GMAIL_SENHA_APP!, nome: "Fiscaliza" });
        await smtp.enviar({
          para: email, assunto: e.assunto, texto: e.texto, html: e.html,
          cabecalhos: { "List-Unsubscribe": `<${linkCancelar}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        });
        await marcarEnviado(c, i.usuario);
        conta.enviados++;
        await new Promise((r) => setTimeout(r, 1000)); // ritmo folgado para o limite diário do Gmail
      } catch (err) {
        conta.falhas++;
        console.error(`inscrito ${n + 1}: ${semEmails(String(err instanceof Error ? err.message : err))}`);
      }
    }
  } finally {
    await smtp?.sair();
  }
  console.log(`${SEM_ENVIAR ? "Prévias" : "Enviados"}: ${conta.enviados} · semana vazia: ${conta.vazios} · sem ninguém monitorado: ${conta.semMonitorar} · já tinham recebido: ${conta.jaRecebeu} · falhas: ${conta.falhas}`);
  if (SEM_ENVIAR && conta.enviados) console.log(`Prévias em ${pasta}`);
  if (conta.falhas) process.exitCode = 1;
}

main().catch((e) => { console.error(semEmails(String(e instanceof Error ? e.stack ?? e.message : e))); process.exit(1); });
