/**
 * Avisos por e-mail (E23zc): `npm run avisos`. Roda no fim do cron diário (.github/workflows/cron.yml), depois da coleta da
 * pauta e das votações. Para cada matéria marcada (`avisos`, migração 0019):
 * - véspera: está na pauta (última coleta) de amanhã;
 * - dia: está na pauta de hoje;
 * - resultado: houve votação nominal dela nesta Casa desde que foi marcada (a do texto principal, se houver; senão a
 *   última do dia), com o placar e o voto de quem a pessoa monitora (resumos_votacao).
 * Todos levam o caminho da matéria até virar lei (scripts/avisos/caminho.ts: Câmara e Senado consultados aqui, no cron).
 * Cada envio é anotado em `enviados` ("vespera:2026-12-11"), para nunca repetir.
 * Opções: --sem-enviar (grava as prévias numa pasta temporária), --hoje=AAAA-MM-DD, --so=email e, só com --so, --desde=AAAA-MM-DD
 * (finge a matéria marcada nesse dia, para testar o resultado com uma votação já feita; não anota em `enviados`).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avisoPauta, avisoResultado, type ItemPautaAviso, type MonitoradoNaCasa, type ResultadoAviso } from "../../lib/avisos-email";
import { emailsDasContas, semEmails } from "../../lib/contas-admin";
import { caminhoDaMateria } from "./caminho";
import { hojeBrasil, somaDias } from "../../lib/datas";
import { nomeLegivel } from "../../lib/resumo-semanal";
import { Smtp } from "../../lib/smtp";
import { cliente, selecionar, type Cliente } from "../../lib/supabase";
import { hrefVotacao, objetoVotado, rotuloVotado, votosNecessarios } from "../../lib/votacao";
import type { TipoVoto } from "../../lib/types";

const args = process.argv.slice(2);
const opcao = (nome: string) => args.find((a) => a.startsWith(`--${nome}=`))?.split("=").slice(1).join("=");
const SEM_ENVIAR = args.includes("--sem-enviar");
const SO = opcao("so")?.toLowerCase() ?? null;
const HOJE = opcao("hoje") ?? hojeBrasil();
const DESDE = SO ? opcao("desde") ?? null : null;
const AMANHA = somaDias(HOJE, 1);
const SITE = (process.env.SITE_URL || "https://fiscaliza-rho.vercel.app").replace(/\/$/, "");
/** Folga para o limite diário do Gmail (~500); o resumo semanal sai na segunda. */
const MAXIMO_POR_DIA = 400;
const lista = (xs: Iterable<string>) => encodeURIComponent(`(${[...xs].map((x) => `"${x.replace(/"/g, "")}"`).join(",")})`);

type Casa = "camara" | "senado";
interface Aviso { usuario: string; casa: Casa; materia: string; token: string; criado_em: string; enviados: string[] }
interface LinhaPauta { id: string; casa: Casa; data: string; hora: string | null; sessao: string | null; materia: string; ementa: string | null; relacionada: string | null; ementa_relacionada: string | null; url_oficial: string }
interface LinhaVotacao { id: string; casa: Casa; data: string; proposicao: string; ementa: string | null; descricao: string; resultado: "aprovada" | "rejeitada" | null; url_oficial: string }
interface PaginaVotacao { contagem: ResultadoAviso["contagem"]; partidos: { partido: string; membros: { i: string | null; n: string; u: string; v: TipoVoto }[] }[] }
interface Pessoa { id: string; nome: string; partido: string | null; foto: string | null; cadeira: { casa: Casa; uf: string } | null }

const chave = (casa: string, materia: string) => `${casa}|${materia}`;
/** Data de Brasília de um timestamptz. */
const diaBrasil = (ts: string) => new Date(new Date(ts).getTime() - 3 * 3600_000).toISOString().slice(0, 10);

async function anotar(c: Cliente, a: Aviso, enviado: string) {
  const jwt = c.chave.startsWith("eyJ");
  a.enviados = [...a.enviados, enviado];
  const r = await fetch(`${c.url}/rest/v1/avisos?token=eq.${a.token}`, {
    method: "PATCH",
    headers: { apikey: c.chave, ...(jwt ? { Authorization: `Bearer ${c.chave}` } : {}), "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ enviados: a.enviados }),
  });
  if (!r.ok) throw new Error(`enviados: HTTP ${r.status}`);
}

/** O item da pauta de um dia para a matéria: a própria matéria antes de um pedido sobre ela; a sessão mais cedo. */
function itemDaPauta(pauta: LinhaPauta[], casa: Casa, materia: string, data: string): LinhaPauta | null {
  const doDia = pauta.filter((x) => x.casa === casa && x.data === data && (x.materia === materia || x.relacionada === materia));
  doDia.sort((a, b) => Number(a.materia !== materia) - Number(b.materia !== materia) || (a.hora ?? "").localeCompare(b.hora ?? ""));
  return doDia[0] ?? null;
}

async function main() {
  const c = cliente("secreta");
  console.log(`Avisos de ${HOJE}${SEM_ENVIAR ? " (prévia, sem enviar)" : ""}`);
  const avisos = await selecionar<Aviso>(c, "avisos", "select=usuario,casa,materia,token,criado_em,enviados&order=usuario,casa,materia");
  if (!avisos.length) { console.log("Nenhuma matéria marcada."); return; }
  const materias = new Set(avisos.map((a) => a.materia));

  // Pauta: só a última coleta (como o site), de hoje e amanhã.
  const [ultima] = await selecionar<{ coletado_em: string }>(c, "pauta", "select=coletado_em&order=coletado_em.desc&limit=1");
  const pauta = ultima ? (await Promise.all([
    selecionar<LinhaPauta>(c, "pauta", `select=id,casa,data,hora,sessao,materia,ementa,relacionada,ementa_relacionada,url_oficial&coletado_em=eq.${ultima.coletado_em}&data=in.(${HOJE},${AMANHA})&materia=in.${lista(materias)}&order=id`),
    selecionar<LinhaPauta>(c, "pauta", `select=id,casa,data,hora,sessao,materia,ementa,relacionada,ementa_relacionada,url_oficial&coletado_em=eq.${ultima.coletado_em}&data=in.(${HOJE},${AMANHA})&relacionada=in.${lista(materias)}&order=id`),
  ])).flat() : [];

  // Votações nominais das matérias marcadas desde a mais antiga marcação (no máximo 30 dias).
  const maisAntiga = DESDE ?? avisos.map((a) => diaBrasil(a.criado_em)).sort()[0]!;
  const desde = maisAntiga > somaDias(HOJE, -30) ? maisAntiga : somaDias(HOJE, -30);
  const votacoes = await selecionar<LinhaVotacao>(c, "votacoes", `select=id,casa,data,proposicao,ementa,descricao,resultado,url_oficial&proposicao=in.${lista(materias)}&data=gte.${desde}&data=lte.${HOJE}&order=data,id`);

  // Quem cada conta monitora, com a cadeira de hoje (para a véspera e o dia: quem vota naquela Casa).
  const escolhas = await selecionar<{ usuario: string; monitorando: { pessoas?: { id: string }[] } }>(
    c, "escolhas_conta", `select=usuario,monitorando&usuario=in.${lista(new Set(avisos.map((a) => a.usuario)))}&order=usuario`);
  const monitora = new Map(escolhas.map((e) => [e.usuario, (e.monitorando.pessoas ?? []).map((p) => p.id)]));
  const ids = new Set([...monitora.values()].flat());
  const pessoas = new Map<string, Pessoa>();
  if (ids.size) {
    const [ps, ms] = await Promise.all([
      selecionar<{ id: string; nome_urna: string; partido: string | null; foto_url: string | null }>(c, "politicos", `select=id,nome_urna,partido,foto_url&id=in.${lista(ids)}&order=id`),
      selecionar<{ politico_id: string; cargo: string; uf: string }>(c, "mandatos", `select=politico_id,cargo,uf&politico_id=in.${lista(ids)}&fim=is.null&order=politico_id`),
    ]);
    for (const p of ps) {
      const m = ms.find((x) => x.politico_id === p.id && (x.cargo === "deputado_federal" || x.cargo === "senador"));
      pessoas.set(p.id, { id: p.id, nome: nomeLegivel(p.nome_urna), partido: p.partido, foto: p.foto_url, cadeira: m ? { casa: m.cargo === "senador" ? "senado" : "camara", uf: m.uf } : null });
    }
  }
  const naCasa = (usuario: string, casa: Casa): MonitoradoNaCasa[] => (monitora.get(usuario) ?? []).flatMap((id) => {
    const p = pessoas.get(id);
    return p?.cadeira?.casa === casa ? [{ nome: p.nome, partidoUf: [p.partido, p.cadeira.uf].filter(Boolean).join("-"), foto: p.foto, href: `/p/${p.id}` }] : [];
  });

  // Páginas prontas das votações (placar e voto de cada um); sem página ainda, o resultado fica para a próxima execução.
  const paginas = new Map<string, PaginaVotacao>();
  if (votacoes.length) {
    for (const x of await selecionar<{ votacao_id: string; pagina: PaginaVotacao }>(c, "resumos_votacao", `select=votacao_id,pagina&votacao_id=in.${lista(votacoes.map((v) => v.id))}&order=votacao_id`)) paginas.set(x.votacao_id, x.pagina);
  }

  const mapaEmails = await emailsDasContas(c);
  const pasta = join(tmpdir(), `fiscaliza-avisos-${HOJE}`);
  if (SEM_ENVIAR) mkdirSync(pasta, { recursive: true });
  let smtp: Smtp | null = null;
  const conta = { vespera: 0, dia: 0, resultado: 0, falhas: 0, adiados: 0 };
  let n = 0;

  try {
    for (const a of avisos) {
      const email = mapaEmails.get(a.usuario);
      if (!email || (SO && email.toLowerCase() !== SO)) continue;
      const linkParar = `${SITE}/api/avisos/parar?t=${a.token}`;
      const marcadoEm = DESDE ?? diaBrasil(a.criado_em);
      const fila: { enviado: string; tipo: keyof typeof conta; e: ReturnType<typeof avisoPauta> }[] = [];

      for (const [quando, data] of [["vespera", AMANHA], ["dia", HOJE]] as const) {
        const enviado = `${quando}:${data}`;
        const x = itemDaPauta(pauta, a.casa, a.materia, data);
        if (!x || a.enviados.includes(enviado)) continue;
        const item: ItemPautaAviso = { casa: x.casa, data: x.data, hora: x.hora, sessao: x.sessao, materia: x.materia, ementa: x.ementa, relacionada: x.relacionada, ementaRelacionada: x.ementa_relacionada, urlOficial: x.url_oficial };
        const rota = await caminhoDaMateria(a.materia, a.casa, { casa: a.casa, tipo: "pauta", data });
        fila.push({ enviado, tipo: quando, e: avisoPauta(quando, item, naCasa(a.usuario, a.casa), SITE, linkParar, rota) });
      }

      const porDia = new Map<string, LinhaVotacao[]>();
      for (const v of votacoes) if (v.casa === a.casa && v.proposicao === a.materia && v.data >= marcadoEm) porDia.set(v.data, [...(porDia.get(v.data) ?? []), v]);
      for (const [data, vs] of porDia) {
        const enviado = `resultado:${data}`;
        if (a.enviados.includes(enviado)) continue;
        const v = vs.filter((x) => objetoVotado(x) === "principal").at(-1) ?? vs.at(-1)!;
        const pg = paginas.get(v.id);
        if (!pg) { conta.adiados++; continue; }
        const meus = new Set(monitora.get(a.usuario) ?? []);
        const monitorados = pg.partidos.flatMap((p) => p.membros.filter((m) => m.i && meus.has(m.i)).map((m) => ({
          nome: pessoas.get(m.i!)?.nome ?? nomeLegivel(m.n), partidoUf: `${p.partido}-${m.u}`, foto: pessoas.get(m.i!)?.foto ?? null, href: `/p/${m.i}`, voto: m.v,
        })));
        const turno = /([12])º turno/.exec(rotuloVotado(v) || "")?.[1];
        const rota = await caminhoDaMateria(a.materia, a.casa, {
          casa: v.casa, tipo: "votacao", data: v.data, resultado: v.resultado, principal: objetoVotado(v) === "principal", turno: turno ? (Number(turno) as 1 | 2) : null,
        }, v.descricao);
        fila.push({
          enviado, tipo: "resultado",
          e: avisoResultado({
            casa: v.casa, data: v.data, proposicao: v.proposicao, ementa: v.ementa, resultado: v.resultado, votado: rotuloVotado(v) || null,
            contagem: pg.contagem, necessarios: votosNecessarios(v), href: hrefVotacao(v.id), urlOficial: v.url_oficial, monitorados, outrasNoDia: vs.length - 1,
          }, SITE, linkParar, rota),
        });
      }

      for (const f of fila) {
        if (n >= MAXIMO_POR_DIA) { conta.adiados++; continue; }
        n++;
        if (SEM_ENVIAR) {
          writeFileSync(join(pasta, `${n}-${f.tipo}.html`), `<!-- ${f.e.assunto} -->\n${f.e.html}`);
          conta[f.tipo]++;
          continue;
        }
        try {
          smtp ??= await Smtp.conectar({ host: "smtp.gmail.com", porta: 465, usuario: process.env.GMAIL_USUARIO!, senha: process.env.GMAIL_SENHA_APP!, nome: "Fiscaliza" });
          await smtp.enviar({
            para: email, assunto: f.e.assunto, texto: f.e.texto, html: f.e.html,
            cabecalhos: { "List-Unsubscribe": `<${linkParar}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
          });
          if (!DESDE) await anotar(c, a, f.enviado);
          conta[f.tipo]++;
          await new Promise((r) => setTimeout(r, 1000));
        } catch (err) {
          conta.falhas++;
          console.error(`aviso ${n}: ${semEmails(String(err instanceof Error ? err.message : err))}`);
        }
      }
    }
  } finally {
    await smtp?.sair();
  }
  console.log(`${SEM_ENVIAR ? "Prévias" : "Enviados"}: véspera ${conta.vespera} · dia ${conta.dia} · resultado ${conta.resultado} · adiados ${conta.adiados} · falhas ${conta.falhas} (${avisos.length} matérias marcadas)`);
  if (SEM_ENVIAR && n) console.log(`Prévias em ${pasta}`);
  if (conta.falhas) process.exitCode = 1;
}

main().catch((e) => { console.error(semEmails(String(e instanceof Error ? e.stack ?? e.message : e))); process.exit(1); });
