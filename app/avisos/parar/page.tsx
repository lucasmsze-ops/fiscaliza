import type { Metadata } from "next";
import Link from "next/link";
import { BarraVoltar } from "@/components/BarraVoltar";
import { BOTAO_PRINCIPAL, TITULO_PAGINA } from "@/lib/estilo";

// Confirmação do "Parar este aviso" (link de todo e-mail de aviso; E23zc). Sem login: o token do link identifica o aviso.
export const metadata: Metadata = { title: "Parar um aviso · Fiscaliza", robots: { index: false } };

export default async function PararAviso({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const token = q.t && /^[0-9a-f-]{36}$/i.test(q.t) ? q.t : null;
  return (
    <>
    <BarraVoltar volta="/" rotulo="Início" />
    <main className="mx-auto grid max-w-xl gap-4 pb-4 lg:pb-8">
      <h1 className={`${TITULO_PAGINA} px-1`}>Avisos por e-mail</h1>
      <section className="vidro grid gap-4 rounded-card p-4 text-[15px] leading-[21px] text-texto/85">
        {q.feito ? (
          <p>Pronto: você não vai mais receber avisos desta matéria. Para voltar, toque em "Avisar" no cartão dela em <Link href="/votacoes" className="underline underline-offset-2">Votações</Link>.</p>
        ) : q.erro || !token ? (
          <p>Este link não vale mais (o aviso já foi parado ou a conta foi excluída). Você pode conferir em <Link href="/entrar" className="underline underline-offset-2">Sua conta</Link>.</p>
        ) : (
          <>
            {q.falhou && <p role="status" className="text-[#FF7A70]">Não deu para parar agora. Tente de novo em alguns minutos.</p>}
            <p>Parar os avisos por e-mail desta matéria? Os outros avisos, o resumo semanal e a conta continuam como estão.</p>
            <form action={`/api/avisos/parar?t=${token}`} method="post">
              <button type="submit" className={`${BOTAO_PRINCIPAL} w-full`}>Parar este aviso</button>
            </form>
          </>
        )}
      </section>
    </main>
    </>
  );
}
