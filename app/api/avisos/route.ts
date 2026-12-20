import { NextResponse, type NextRequest } from "next/server";
import { acessoAtual, apagarSessao, avisosDaPessoa, gravarSessao, mudarAviso } from "@/lib/conta";

// Avisos por e-mail (E23zc; botão ReceberAvisos). GET: as matérias marcadas ("camara|PEC 287/2016"). POST e DELETE com
// { casa, materia }. Com o token da pessoa: o RLS só deixa as linhas dela.
export const dynamic = "force-dynamic";

const MATERIA = /^[A-Z]{2,6} \d{1,5}\/\d{4}$/;

export async function GET(req: NextRequest) {
  const a = await acessoAtual(req);
  if (!a) { const res = NextResponse.json({ erro: "sem sessão" }, { status: 401 }); apagarSessao(res); return res; }
  const marcados = await avisosDaPessoa(a.acesso);
  const res = NextResponse.json(marcados ? { marcados } : { erro: "falhou" }, { status: marcados ? 200 : 502, headers: { "Cache-Control": "no-store" } });
  if (a.renovada) gravarSessao(req, res, a.renovada);
  return res;
}

async function mudar(req: NextRequest, quer: boolean) {
  const a = await acessoAtual(req);
  if (!a) { const res = NextResponse.json({ erro: "sem sessão" }, { status: 401 }); apagarSessao(res); return res; }
  const b = (await req.json().catch(() => null)) as { casa?: unknown; materia?: unknown } | null;
  if (!b || (b.casa !== "camara" && b.casa !== "senado") || typeof b.materia !== "string" || !MATERIA.test(b.materia)) {
    return NextResponse.json({ erro: "pedido inválido" }, { status: 400 });
  }
  const r = await mudarAviso(a.acesso, b.casa, b.materia, quer);
  const res = NextResponse.json(r === "ok" ? { ok: true } : { erro: r }, { status: r === "ok" ? 200 : r === "cheio" ? 409 : 502 });
  if (a.renovada) gravarSessao(req, res, a.renovada);
  return res;
}

export const POST = (req: NextRequest) => mudar(req, true);
export const DELETE = (req: NextRequest) => mudar(req, false);
