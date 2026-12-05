"use client";

/**
 * Monitorando e "Quem votei" na conta (login, parte 2). O navegador continua sendo onde o site lê (localStorage); com a
 * conta, este módulo:
 * - ao abrir o site (uma vez por aba), lê a conta em /api/escolhas. Na primeira vez neste navegador, soma o que estava
 *   aqui com o que está na conta (lib/escolhas-conta.ts) e grava a soma; depois disso, a conta manda.
 * - a cada mudança, grava o estado inteiro na conta (1,5 s depois da última, para juntar cliques seguidos).
 * - ao sair, grava o que faltava e limpa o navegador (a cópia fica na conta).
 * Sem conta, nada aqui roda.
 */
import { mesclarMonitorando, mesclarQuemVotei, type Escolhas } from "./escolhas-conta";
import { EVENTO_MONITORANDO, estadoMonitorando, limpar as limparMonitorando, substituirMonitorando } from "./monitorando";
import { EVENTO_QUEM_VOTEI, estadoQuemVotei, limparQuemVotei, substituirQuemVotei } from "./quem-votei-estado";

/** localStorage: o e-mail da conta já somada a este navegador. sessionStorage: a conta já foi lida nesta aba. */
const SOMADA = "fiscaliza:conta:somada";
const LIDA = "fiscaliza:conta:lida";

/** E-mail da conta (cookie `fz_conta`, só exibição; lib/conta.ts), ou null sem conta. */
export function emailDaConta(): string | null {
  const m = /(?:^|;\s*)fz_conta=([^;]*)/.exec(document.cookie);
  return m ? decodeURIComponent(m[1]!) : null;
}

const guardar = (onde: Storage, k: string, v: string | null) => { try { if (v === null) onde.removeItem(k); else onde.setItem(k, v); } catch { /* sem armazenamento */ } };
const pegar = (onde: Storage, k: string) => { try { return onde.getItem(k); } catch { return null; } };

let pronta = false;
let aplicando = false;
let espera: ReturnType<typeof setTimeout> | null = null;

const local = (): Escolhas => ({ monitorando: estadoMonitorando(), quemVotei: estadoQuemVotei() });

function aplicar(e: Escolhas) {
  aplicando = true;
  try { substituirMonitorando(e.monitorando); substituirQuemVotei(e.quemVotei); } finally { aplicando = false; }
}

/** Grava já o estado inteiro na conta (keepalive: termina mesmo se a página fechar). */
export async function salvarAgora(): Promise<void> {
  if (espera) { clearTimeout(espera); espera = null; }
  if (!pronta || !emailDaConta()) return;
  await fetch("/api/escolhas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(local()), keepalive: true }).catch(() => {});
}

async function carregar(email: string): Promise<void> {
  const r = await fetch("/api/escolhas", { cache: "no-store" }).catch(() => null);
  if (r?.status === 401) { esquecerConta(); return; } // sessão vencida: o servidor já apagou os cookies
  if (!r?.ok) return; // falha: o navegador segue como está, e nada é gravado por cima da conta
  const conta = (await r.json()) as Escolhas | null;
  const somada = pegar(localStorage, SOMADA) === email;
  const final = !conta ? local()
    : somada ? conta
    : { monitorando: mesclarMonitorando(local().monitorando, conta.monitorando), quemVotei: mesclarQuemVotei(local().quemVotei, conta.quemVotei) };
  aplicar(final);
  guardar(localStorage, SOMADA, email);
  guardar(sessionStorage, LIDA, email);
  pronta = true;
  if (!conta || !somada) await salvarAgora();
}

/** Liga a sincronização (Moldura, uma vez por página). Devolve a função que desliga. */
export function iniciarSincronizacao(): () => void {
  const email = emailDaConta();
  if (!email) return () => {};
  if (pegar(sessionStorage, LIDA) === email) pronta = true;
  else void carregar(email);
  const mudou = () => {
    if (aplicando || !pronta) return;
    if (espera) clearTimeout(espera);
    espera = setTimeout(() => void salvarAgora(), 1500);
  };
  window.addEventListener(EVENTO_MONITORANDO, mudou);
  window.addEventListener(EVENTO_QUEM_VOTEI, mudou);
  return () => { window.removeEventListener(EVENTO_MONITORANDO, mudou); window.removeEventListener(EVENTO_QUEM_VOTEI, mudou); };
}

/** Antes de sair: grava o que faltava, limpa o navegador (a cópia fica na conta) e esquece a soma. */
export async function prepararSaida(): Promise<void> {
  await salvarAgora();
  aplicando = true;
  try { limparMonitorando(); limparQuemVotei(); } finally { aplicando = false; }
  esquecerConta();
}

/** Depois de excluir a conta (ou sair): este navegador volta a não ter conta somada. */
export function esquecerConta() {
  pronta = false;
  guardar(localStorage, SOMADA, null);
  guardar(sessionStorage, LIDA, null);
}
