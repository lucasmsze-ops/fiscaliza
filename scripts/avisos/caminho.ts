/**
 * Caminho da matéria para os avisos (E23zc), só no cron: pergunta à Câmara (situação, regime, autor) e ao Senado (Casa
 * iniciadora ou revisora, situação, norma gerada) pelo número, que desde 2019 é o mesmo nas duas Casas. Fonte fora do ar ou
 * matéria sem origem conhecida: o e-mail sai sem o caminho (nunca com uma ordem de Casas inventada).
 */
import { getSituacaoProposicao } from "../../lib/camara";
import { caminho, materiaVotada, type Casa, type Evento } from "../../lib/caminho";
import type { CaminhoAviso } from "../../lib/avisos-email";
import { getSituacaoProcesso } from "../../lib/senado";

const ddmmaaaa = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const cache = new Map<string, Promise<CaminhoAviso | null>>();

/** `materiaDoEvento`: a da pauta ou da votação; `descricao`: a da votação, que pode nomear o texto de uma apensada. */
export function caminhoDaMateria(materiaDoEvento: string, casa: Casa, evento: Evento, descricao?: string): Promise<CaminhoAviso | null> {
  const chave = JSON.stringify([materiaDoEvento, casa, evento, descricao ?? null]);
  let p = cache.get(chave);
  if (!p) { p = montar(materiaDoEvento, casa, evento, descricao).catch(() => null); cache.set(chave, p); }
  return p;
}

async function montar(materiaDoEvento: string, casa: Casa, evento: Evento, descricao?: string): Promise<CaminhoAviso | null> {
  const materia = descricao ? materiaVotada(descricao, materiaDoEvento) : materiaDoEvento;
  const m = /^([A-Z]+) (\d+)\/(\d{4})$/.exec(materia);
  if (!m) return null;
  const [sigla, numero, ano] = [m[1]!, Number(m[2]), Number(m[3])];
  const [cam, sen] = await Promise.all([
    getSituacaoProposicao(sigla, numero, ano).catch(() => null),
    getSituacaoProcesso(sigla, numero, ano).catch(() => null),
  ]);
  const origem: Casa | null = sen?.objetivo === "Iniciadora" ? "senado" : sen?.objetivo === "Revisora" ? "camara" : cam?.origem ?? null;
  const norma = sen?.norma ?? (cam?.situacao && /Transformad[oa] em Norma/i.test(cam.situacao) ? "Transformada em norma jurídica" : null);
  const voltou = (origem === "camara" && sen?.objetivo === "Revisora" && /REMETIDA À CÂMARA/i.test(sen.situacao ?? ""))
    || (origem === "senado" && /Remetid[ao] ao Senado/i.test(cam?.situacao ?? ""));
  const passos = caminho({ materia, origem, conclusiva: cam?.conclusiva ?? false, regime: cam?.regime ?? null, norma, voltou }, evento);
  if (!passos) return null;
  const oficial = casa === "camara"
    ? cam?.situacao && cam.data ? `Situação oficial na Câmara em ${ddmmaaaa(cam.data)}: ${cam.situacao}.` : null
    : sen?.situacao && sen.data ? `Situação oficial no Senado em ${ddmmaaaa(sen.data)}: ${sen.situacao.charAt(0)}${sen.situacao.slice(1).toLowerCase()}.` : null;
  const nota = materia !== materiaDoEvento
    ? `O texto votado foi o da ${materia}${origem ? `, que começou ${origem === "senado" ? "no Senado" : "na Câmara"}` : ""}, e tramita junto com a ${materiaDoEvento}.`
    : null;
  return { passos, situacao: norma ? null : oficial, nota };
}
