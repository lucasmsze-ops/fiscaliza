import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { BarraVoltar } from "@/components/BarraVoltar";
import { FormularioExcluir, FormularioSair } from "@/components/FormulariosConta";
import { InscricaoResumo } from "@/components/InscricaoResumo";
import { COOKIE, LOGIN_EM_TESTE, voltaSegura } from "@/lib/conta";
import { hrefSecao } from "@/lib/glossario";
import { BOTAO_PRINCIPAL, TITULO_PAGINA } from "@/lib/estilo";

// Entrar com o Google e a conta da pessoa (E23z). Lê os cookies, então é dinâmica (só esta página e as rotas /auth).
export const metadata: Metadata = {
  title: "Entrar · Fiscaliza",
  description: "Conta opcional do Fiscaliza, com o Google: o que é guardado e como excluir.",
  robots: { index: false },
};

const AVISOS: Record<string, string> = {
  entrar: "Não deu para entrar. Se o Google disse que o acesso está bloqueado, o seu e-mail ainda não está na lista de teste.",
  excluir: "Não deu para excluir a conta agora. Tente de novo; se continuar, saia e entre outra vez antes de excluir.",
};

export default async function Entrar({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const jar = await cookies();
  const email = jar.has(COOKIE.renovar) ? decodeURIComponent(jar.get(COOKIE.conta)?.value ?? "") : null;
  const aviso = q.erro ? AVISOS[q.erro] : q.excluida ? "Conta excluída. O e-mail, o nome e a foto que o Google enviou e as escolhas salvas na conta foram apagados." : q.saiu ? "Você saiu da conta neste aparelho." : null;

  return (
    <>
    <BarraVoltar volta="/" rotulo="Início" />
    <main className="mx-auto grid max-w-xl gap-4 pb-4 lg:pb-8">
      <div className="grid gap-2.5 px-1">
        <h1 className={TITULO_PAGINA}>{email !== null ? "Sua conta" : "Entrar"}</h1>
        {aviso && <p role="status" className="vidro rounded-card p-4 text-[15px] leading-[21px] text-texto/90">{aviso}</p>}
      </div>

      {email !== null ? (
        <section className="vidro grid gap-4 rounded-card p-4">
          <p className="text-[15px] leading-[21px] text-texto/85">Você entrou com o Google{email ? <> como <strong className="text-texto">{email}</strong></> : ""}.</p>
          <p className="text-[13px] leading-[18px] text-suave">
            Quem você monitora e o seu “Quem votei” ficam salvos na conta e aparecem em qualquer aparelho em que você entrar. Ao sair,
            saem deste aparelho e continuam na conta.
          </p>
          <InscricaoResumo />
          <FormularioSair />
          <details className="group border-t border-borda pt-3">
            <summary className="cursor-pointer list-none text-[15px] font-semibold text-[#FF7A70] [&::-webkit-details-marker]:hidden">Excluir minha conta</summary>
            <div className="grid gap-3 pt-3">
              <p className="text-[13px] leading-[18px] text-suave">Apaga a conta e tudo o que ela guarda (e-mail, nome e foto do Google, quem você monitora, o seu “Quem votei” e a inscrição no resumo). O que estiver neste aparelho continua aqui. Não dá para desfazer; você pode criar outra depois.</p>
              <FormularioExcluir />
            </div>
          </details>
        </section>
      ) : (
        <section className="vidro grid gap-4 rounded-card p-4">
          <p className="text-[15px] leading-[21px] text-texto/85">
            A conta é opcional: o site inteiro funciona sem ela. Com a conta, quem você monitora e o seu “Quem votei” ficam salvos e
            aparecem em qualquer aparelho. O que você já marcou neste aparelho vai junto para a conta quando você entrar.
          </p>
          {LOGIN_EM_TESTE && (
            <p className="rounded-xl bg-preench p-3 text-[13px] leading-[18px] text-texto/80">
              Em teste: por enquanto, só os e-mails convidados conseguem entrar. Para os demais, o Google mostra “acesso bloqueado”.
            </p>
          )}
          <a href={`/auth/entrar?volta=${encodeURIComponent(voltaSegura(q.volta))}`} className={`${BOTAO_PRINCIPAL} w-full`}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.8 9.4 6 12 6z" /></svg>
            Continuar com o Google
          </a>
          <p className="text-[13px] leading-[18px] text-suave">
            O que fica guardado: o e-mail, o nome e a foto que o Google envia ao entrar (o site não mostra nem usa nome e foto), quem
            você monitora e o seu “Quem votei”. Nenhum outro dado. Você pode excluir a conta quando quiser. Detalhes em{" "}
            <Link href={hrefSecao("privacidade")} className="underline underline-offset-2">Privacidade</Link>.
          </p>
        </section>
      )}
    </main>
    </>
  );
}
