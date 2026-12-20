/**
 * Prévia dos três avisos (E23zc) com dado real do banco, sem enviar: `npx tsx --env-file=.env.local scripts/avisos/previa.ts`
 * Opções: --votacao=camara:2119881-454 (o resultado), --pauta-vespera=<id da pauta>, --pauta-dia=<id da pauta>,
 * --monitorando=id,id (políticos do site), --materia="PL 2338/2023" (só para a véspera e o dia: um item da pauta pela matéria). Grava os HTML numa pasta temporária e imprime o caminho.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avisoPauta, avisoResultado, type ItemPautaAviso, type MonitoradoNaCasa } from "../../lib/avisos-email";
import { nomeLegivel } from "../../lib/resumo-semanal";
import { objetoVotado } from "../../lib/votacao";
import { caminhoDaMateria } from "./caminho";
import { cliente, selecionar } from "../../lib/supabase";
import { hrefVotacao, rotuloVotado, votosNecessarios } from "../../lib/votacao";
import type { TipoVoto } from "../../lib/types";

const args = process.argv.slice(2);
const opcao = (nome: string, padrao: string) => args.find((a) => a.startsWith(`--${nome}=`))?.split("=").slice(1).join("=") ?? padrao;
const SITE = (process.env.SITE_URL || "https://fiscaliza-rho.vercel.app").replace(/\/$/, "");
const CANCELAR = `${SITE}/resumo/descadastrar`;
const lista = (xs: string[]) => encodeURIComponent(`(${xs.map((x) => `"${x}"`).join(",")})`);

async function main() {
  const c = cliente("secreta");
  const votacaoId = opcao("votacao", "camara:2119881-454");
  const ids = opcao("monitorando", "guilherme-derrite-sp,luna-zarattini-sp").split(",");
  const pasta = join(tmpdir(), "fiscaliza-avisos-previa");
  mkdirSync(pasta, { recursive: true });

  const ps = await selecionar<{ id: string; nome_urna: string; partido: string | null; foto_url: string | null }>(
    c, "politicos", `select=id,nome_urna,partido,foto_url&id=in.${lista(ids)}&order=id`);
  const mandatos = await selecionar<{ politico_id: string; cargo: string; uf: string }>(
    c, "mandatos", `select=politico_id,cargo,uf&politico_id=in.${lista(ids)}&fim=is.null&order=politico_id`);
  const naCasa = (casa: string): MonitoradoNaCasa[] => ps.flatMap((p) => {
    const m = mandatos.find((x) => x.politico_id === p.id && (casa === "camara" ? x.cargo === "deputado_federal" : x.cargo === "senador"));
    return m ? [{ nome: nomeLegivel(p.nome_urna), partidoUf: `${p.partido}-${m.uf}`, foto: p.foto_url, href: `/p/${p.id}` }] : [];
  });

  const materiaPauta = opcao("materia", "");
  for (const [quando, padrao] of [["vespera", "camara:85725:29:2119881"], ["dia", "camara:85725:29:2119881"]] as const) {
    const filtro = materiaPauta ? `materia=eq.${encodeURIComponent(materiaPauta)}&order=coletado_em.desc,id&limit=1` : `id=eq.${encodeURIComponent(opcao(`pauta-${quando}`, padrao))}&order=id`;
    const [x] = await selecionar<{ casa: "camara" | "senado"; data: string; hora: string | null; sessao: string | null; materia: string; ementa: string | null; relacionada: string | null; ementa_relacionada: string | null; url_oficial: string }>(
      c, "pauta", `select=casa,data,hora,sessao,materia,ementa,relacionada,ementa_relacionada,url_oficial&${filtro}`);
    if (!x) throw new Error(`pauta ${quando}: não achei`);
    // A véspera sai no dia anterior ao da pauta, com o mesmo item; o dia, na manhã da sessão.
    const item: ItemPautaAviso = { casa: x.casa, data: x.data, hora: x.hora, sessao: x.sessao, materia: x.materia, ementa: x.ementa, relacionada: x.relacionada, ementaRelacionada: x.ementa_relacionada, urlOficial: x.url_oficial };
    const rota = await caminhoDaMateria(x.relacionada ?? x.materia, x.casa, { casa: x.casa, tipo: "pauta", data: x.data });
    const e = avisoPauta(quando, item, naCasa(x.casa), SITE, CANCELAR, rota);
    writeFileSync(join(pasta, `${quando}.html`), e.html);
    console.log(`${quando}: ${e.assunto}`);
  }

  const [v] = await selecionar<{ id: string; casa: "camara" | "senado"; data: string; proposicao: string | null; ementa: string | null; descricao: string; resultado: "aprovada" | "rejeitada" | null; url_oficial: string }>(
    c, "votacoes", `select=id,casa,data,proposicao,ementa,descricao,resultado,url_oficial&id=eq.${encodeURIComponent(votacaoId)}&order=id`);
  const [pg] = await selecionar<{ pagina: { contagem: { sim: number; nao: number; abstencao: number; obstrucao: number; outros: number; naoVotou: number }; partidos: { partido: string; membros: { i: string | null; n: string; u: string; v: TipoVoto }[] }[] } }>(
    c, "resumos_votacao", `select=pagina&votacao_id=eq.${encodeURIComponent(votacaoId)}&order=votacao_id`);
  if (!v || !pg) throw new Error("votação não achada");
  const mesmoDia = await selecionar<{ id: string }>(c, "votacoes", `select=id&proposicao=eq.${encodeURIComponent(v.proposicao ?? "")}&data=eq.${v.data}&order=id`);
  // Quem a pessoa monitora e tinha cadeira (votou ou não); na prévia, mais um deputado que de fato não votou, para mostrar o caso.
  const extra = opcao("ausente-exemplo", "delegada-ione-mg");
  const fotos = await selecionar<{ id: string; foto_url: string | null }>(c, "politicos", `select=id,foto_url&id=in.${lista([...ids, extra])}&order=id`);
  const monitorados = pg.pagina.partidos.flatMap((p) => p.membros.filter((m) => m.i && [...ids, extra].includes(m.i)).map((m) => ({
    nome: nomeLegivel(m.n), partidoUf: `${p.partido}-${m.u}`, foto: fotos.find((f) => f.id === m.i)?.foto_url ?? null, href: `/p/${m.i}`, voto: m.v,
  })));
  const turno = /([12])º turno/.exec(rotuloVotado(v) || "")?.[1];
  const rota = await caminhoDaMateria(v.proposicao ?? "", v.casa, {
    casa: v.casa, tipo: "votacao", data: v.data, resultado: v.resultado, principal: objetoVotado(v) === "principal", turno: turno ? (Number(turno) as 1 | 2) : null,
  }, v.descricao);
  const e = avisoResultado({
    casa: v.casa, data: v.data, proposicao: v.proposicao, ementa: v.ementa, resultado: v.resultado, votado: rotuloVotado(v) || null,
    contagem: pg.pagina.contagem, necessarios: votosNecessarios(v), href: hrefVotacao(v.id), urlOficial: v.url_oficial,
    monitorados, outrasNoDia: mesmoDia.length - 1,
  }, SITE, CANCELAR, rota);
  writeFileSync(join(pasta, "resultado.html"), e.html);
  console.log(`resultado: ${e.assunto}`);
  console.log(`Prévias em ${pasta}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
