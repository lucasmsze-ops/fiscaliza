import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, novoVerificador, urlAutorizar, voltaSegura } from "@/lib/conta";

// Começo do "Entrar com o Google" (E23z): guarda o verificador PKCE e a página de volta, e manda para o Supabase Auth.
export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const verificador = novoVerificador();
  const res = NextResponse.redirect(urlAutorizar(`${req.nextUrl.origin}/auth/retorno`, verificador));
  const curto = { httpOnly: true, secure: req.nextUrl.protocol === "https:", sameSite: "lax" as const, path: "/auth", maxAge: 600 };
  res.cookies.set(COOKIE.verificador, verificador, curto);
  res.cookies.set(COOKIE.volta, voltaSegura(req.nextUrl.searchParams.get("volta")), curto);
  return res;
}
