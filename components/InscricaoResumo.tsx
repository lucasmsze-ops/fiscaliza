"use client";

import { useEffect, useState } from "react";

/**
 * "Quero receber o resumo semanal" em /entrar (com a conta). Começa desmarcada (LGPD: inscrição própria, nunca automática);
 * lê e grava em /api/resumo. Enquanto não sabe o estado, a caixa fica desabilitada.
 */
export function InscricaoResumo() {
  const [inscrito, setInscrito] = useState<boolean | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    fetch("/api/resumo", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && typeof j.inscrito === "boolean" ? setInscrito(j.inscrito) : setErro(true))).catch(() => setErro(true));
  }, []);
  async function mudar(quer: boolean) {
    setErro(false);
    const antes = inscrito;
    setInscrito(quer);
    const r = await fetch("/api/resumo", { method: quer ? "POST" : "DELETE" }).catch(() => null);
    if (!r?.ok) { setInscrito(antes); setErro(true); }
  }
  return (
    <div className="grid gap-2 border-t border-borda pt-3">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" checked={inscrito === true} disabled={inscrito === null} onChange={(e) => mudar(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-[#0A84FF]" />
        <span className="grid gap-0.5">
          <span className="text-[15px] font-semibold text-texto">Quero receber o resumo semanal por e-mail</span>
          <span className="text-[13px] leading-[18px] text-suave">
            Toda segunda-feira, o que os políticos que você monitora fizeram na semana anterior: votos, propostas e notícias das
            agências oficiais, com o link de cada um. Semana sem nada para contar não tem e-mail. Todo e-mail tem o link para cancelar.
          </span>
        </span>
      </label>
      {erro && <p role="status" className="text-[13px] text-[#FF7A70]">Não deu para ler ou salvar agora. Tente de novo em alguns minutos.</p>}
    </div>
  );
}
