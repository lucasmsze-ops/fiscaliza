import { NextResponse, type NextRequest } from "next/server";
import { acessoAtual, apagarSessao, gravarSessao, inscritoNoResumo, mudarInscricao } from "@/lib/conta";

// Inscrição no resumo semanal por e-mail (componente InscricaoResumo, em /entrar). Com o token da pessoa: o RLS só deixa a
// linha dela. Começa desmarcada; só grava quando a pessoa marca.
export const dynamic = "force-dynamic";

function semSessao() {
  const res = NextResponse.json({ erro: "sem sessão" }, { status: 401 });
  apagarSessao(res);
  return res;
}

async function responder(req: NextRequest, f: (acesso: string) => Promise<boolean | null>) {
  const a = await acessoAtual(req);
  if (!a) return semSessao();
  const inscrito = await f(a.acesso);
  const res = NextResponse.json(inscrito === null ? { erro: "falhou" } : { inscrito }, { status: inscrito === null ? 502 : 200, headers: { "Cache-Control": "no-store" } });
  if (a.renovada) gravarSessao(req, res, a.renovada);
  return res;
}

export const GET = (req: NextRequest) => responder(req, inscritoNoResumo);
export const POST = (req: NextRequest) => responder(req, async (t) => ((await mudarInscricao(t, true)) ? true : null));
export const DELETE = (req: NextRequest) => responder(req, async (t) => ((await mudarInscricao(t, false)) ? false : null));
