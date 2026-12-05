import { NextResponse, type NextRequest } from "next/server";
import { acessoAtual, apagarSessao, gravarEscolhas, gravarSessao, lerEscolhas } from "@/lib/conta";
import { LIMITE_BYTES, validar } from "@/lib/escolhas-conta";

// Escolhas salvas na conta (login, parte 2): o navegador lê ao entrar e grava a cada mudança (lib/sincronizar-conta.ts).
// Tudo com o token da própria pessoa: o RLS da tabela só deixa ler e gravar a linha dela.
export const dynamic = "force-dynamic";

const resposta = (req: NextRequest, corpo: unknown, status: number, renovada: Parameters<typeof gravarSessao>[2] | null) => {
  const res = NextResponse.json(corpo, { status, headers: { "Cache-Control": "no-store" } });
  if (renovada) gravarSessao(req, res, renovada);
  return res;
};

/** Sessão vencida ou conta excluída: apaga os cookies, para o site parar de dizer que a pessoa entrou. */
function semSessao() {
  const res = NextResponse.json({ erro: "sem sessão" }, { status: 401 });
  apagarSessao(res);
  return res;
}

export async function GET(req: NextRequest) {
  const a = await acessoAtual(req);
  if (!a) return semSessao();
  const linha = await lerEscolhas(a.acesso);
  if (linha === null) return resposta(req, { erro: "falhou" }, 502, a.renovada);
  return resposta(req, linha ? { monitorando: linha.monitorando, quemVotei: linha.quem_votei } : null, 200, a.renovada);
}

export async function PUT(req: NextRequest) {
  const a = await acessoAtual(req);
  if (!a) return semSessao();
  const bruto = await req.text();
  if (bruto.length > LIMITE_BYTES * 2) return resposta(req, { erro: "grande demais" }, 413, a.renovada);
  let corpo: unknown = null;
  try { corpo = JSON.parse(bruto); } catch { /* recusado abaixo */ }
  const e = validar(corpo);
  if (!e) return resposta(req, { erro: "formato" }, 400, a.renovada);
  const ok = await gravarEscolhas(a.acesso, e);
  return resposta(req, ok ? { ok: true } : { erro: "falhou" }, ok ? 200 : 502, a.renovada);
}
