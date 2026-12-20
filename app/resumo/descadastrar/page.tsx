import type { Metadata } from "next";
import Link from "next/link";
import { BarraVoltar } from "@/components/BarraVoltar";
import { BOTAO_PRINCIPAL, TITULO_PAGINA } from "@/lib/estilo";

// Confirmação do descadastro do resumo semanal (link de todo e-mail). Sem login: o token do link identifica a inscrição.
export const metadata: Metadata = { title: "Cancelar o resumo semanal · Fiscaliza", robots: { index: false } };

export default async function Descadastrar({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const token = q.t && /^[0-9a-f-]{36}$/i.test(q.t) ? q.t : null;
  return (
    <>
    <BarraVoltar volta="/" rotulo="Início" />
    <main className="mx-auto grid max-w-xl gap-4 pb-4 lg:pb-8">
      <h1 className={`${TITULO_PAGINA} px-1`}>Resumo semanal</h1>
      <section className="vidro grid gap-4 rounded-card p-4 text-[15px] leading-[21px] text-texto/85">
        {q.feito ? (
          <p>Pronto: você não vai mais receber o resumo semanal. Para voltar a receber, marque a opção em <Link href="/entrar" className="underline underline-offset-2">Sua conta</Link>.</p>
        ) : q.erro || !token ? (
          <p>Este link não vale mais (a inscrição já foi cancelada ou a conta foi excluída). Você pode conferir em <Link href="/entrar" className="underline underline-offset-2">Sua conta</Link>.</p>
        ) : (
          <>
            {q.falhou && <p role="status" className="text-[#FF7A70]">Não deu para cancelar agora. Tente de novo em alguns minutos.</p>}
            <p>Cancelar o resumo semanal por e-mail do Fiscaliza? A conta e quem você monitora continuam como estão.</p>
            <form action={`/api/resumo/descadastrar?t=${token}`} method="post">
              <button type="submit" className={`${BOTAO_PRINCIPAL} w-full`}>Cancelar o resumo</button>
            </form>
          </>
        )}
      </section>
    </main>
    </>
  );
}
