import { NextResponse, type NextRequest } from "next/server";
import { descadastrarPorToken } from "@/lib/conta";

// Link de descadastro de todo e-mail do resumo (`List-Unsubscribe`). POST descadastra: é o que o Gmail e outros fazem no
// "cancelar inscrição" de um clique (RFC 8058) e o botão da página de confirmação. GET só leva à página de confirmação,
// porque antivírus e pré-visualizações abrem links sozinhos e não podem descadastrar ninguém.
export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/resumo/descadastrar?t=${encodeURIComponent(t)}`, req.nextUrl.origin));
}

export async function POST(req: NextRequest) {
  const r = await descadastrarPorToken(req.nextUrl.searchParams.get("t") ?? "");
  // Um clique (RFC 8058) espera só o status: inscrição que já não existe também é 200 (o pedido pode se repetir).
  if (req.headers.get("content-type")?.includes("application/x-www-form-urlencoded") && (await req.text()).includes("List-Unsubscribe=One-Click")) {
    return new NextResponse(null, { status: r === "falhou" ? 503 : 200 });
  }
  const q = r === "feito" ? "feito=1" : r === "nao-existe" ? "erro=1" : `falhou=1&t=${encodeURIComponent(req.nextUrl.searchParams.get("t") ?? "")}`;
  return NextResponse.redirect(new URL(`/resumo/descadastrar?${q}`, req.nextUrl.origin), 303);
}
