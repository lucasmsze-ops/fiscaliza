import { NextResponse, type NextRequest } from "next/server";
import { pararAvisoPorToken } from "@/lib/conta";

// "Parar este aviso" de todo e-mail de aviso (`List-Unsubscribe`), como o descadastro do resumo: POST para (um clique,
// RFC 8058, ou o botão da confirmação); GET só leva à confirmação, porque antivírus abrem links sozinhos.
export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/avisos/parar?t=${encodeURIComponent(t)}`, req.nextUrl.origin));
}

export async function POST(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const r = await pararAvisoPorToken(t);
  if (req.headers.get("content-type")?.includes("application/x-www-form-urlencoded") && (await req.text()).includes("List-Unsubscribe=One-Click")) {
    return new NextResponse(null, { status: r === "falhou" ? 503 : 200 });
  }
  const q = r === "feito" ? "feito=1" : r === "nao-existe" ? "erro=1" : `falhou=1&t=${encodeURIComponent(t)}`;
  return NextResponse.redirect(new URL(`/avisos/parar?${q}`, req.nextUrl.origin), 303);
}
