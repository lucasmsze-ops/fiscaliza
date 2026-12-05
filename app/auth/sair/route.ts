import { NextResponse, type NextRequest } from "next/server";
import { acessoAtual, apagarSessao, encerrar } from "@/lib/conta";

// Sair (E23z): encerra a sessão no Supabase e apaga os cookies. Só POST (formulário em /entrar): com SameSite=Lax, outro
// site não consegue disparar a saída com os cookies da pessoa.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const a = await acessoAtual(req);
  if (a) await encerrar(a.acesso);
  const res = NextResponse.redirect(new URL("/entrar?saiu=1", req.nextUrl.origin), 303);
  apagarSessao(res);
  return res;
}
