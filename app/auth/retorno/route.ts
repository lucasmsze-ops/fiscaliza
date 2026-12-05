import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, gravarSessao, trocarCodigo, voltaSegura } from "@/lib/conta";

// Volta do Google (E23z): troca o código pela sessão, com o verificador guardado em /auth/entrar.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const codigo = req.nextUrl.searchParams.get("code");
  const verificador = req.cookies.get(COOKIE.verificador)?.value;
  const volta = voltaSegura(req.cookies.get(COOKIE.volta)?.value);
  const sessao = codigo && verificador ? await trocarCodigo(codigo, verificador) : null;

  const res = NextResponse.redirect(new URL(sessao ? volta : "/entrar?erro=entrar", req.nextUrl.origin));
  res.cookies.delete({ name: COOKIE.verificador, path: "/auth" });
  res.cookies.delete({ name: COOKIE.volta, path: "/auth" });
  if (sessao) gravarSessao(req, res, sessao);
  return res;
}
