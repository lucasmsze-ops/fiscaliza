import { NextResponse, type NextRequest } from "next/server";
import { acessoAtual, apagarSessao, excluirConta, gravarSessao } from "@/lib/conta";

// Excluir minha conta (E23z): apaga a conta no Supabase (função `excluir_minha_conta`, migração 0016) e os cookies.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const a = await acessoAtual(req);
  const ok = a ? await excluirConta(a.acesso) : false;
  const res = NextResponse.redirect(new URL(ok ? "/entrar?excluida=1" : "/entrar?erro=excluir", req.nextUrl.origin), 303);
  if (ok) apagarSessao(res);
  else if (a?.renovada) gravarSessao(req, res, a.renovada);
  return res;
}
