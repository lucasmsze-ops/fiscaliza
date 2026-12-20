"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { emailDaConta } from "@/lib/sincronizar-conta";

/**
 * "Avisar" de verdade (E23zc, mudança de escopo de 2026-12-20): marca a matéria para avisos por e-mail (véspera, dia e
 * resultado; scripts/avisos/enviar.ts). Só com a conta; sem ela, o popover explica e leva a /entrar. Uma leitura de
 * /api/avisos por página, dividida entre os botões.
 */
const MATERIA = /^[A-Z]{2,6} \d{1,5}\/\d{4}$/;
let leitura: Promise<Set<string> | null> | null = null;
function marcados(): Promise<Set<string> | null> {
  leitura ??= fetch("/api/avisos", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
    .then((j: { marcados?: string[] } | null) => (j?.marcados ? new Set(j.marcados) : null)).catch(() => null);
  return leitura;
}

const SINO = <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />;

export function AvisarMateria({ id, casa, materia }: { id: string; casa: "camara" | "senado"; materia: string }) {
  const chave = `${casa}|${materia}`;
  const caminho = usePathname();
  const alvo = `avisar-${id}`;
  const [conta, setConta] = useState<boolean | null>(null);
  const [marcado, setMarcado] = useState<boolean | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const tem = !!emailDaConta();
    setConta(tem);
    if (tem) void marcados().then((s) => setMarcado(s ? s.has(chave) : false));
  }, [chave]);

  if (!MATERIA.test(materia)) return <span />;

  async function mudar() {
    setErro(null);
    const quer = !marcado;
    setMarcado(quer);
    const r = await fetch("/api/avisos", { method: quer ? "POST" : "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ casa, materia }) }).catch(() => null);
    if (r?.ok) { void marcados().then((s) => { if (quer) s?.add(chave); else s?.delete(chave); }); return; }
    setMarcado(!quer);
    if (r?.status === 401) { setConta(false); return; }
    setErro(r?.status === 409 ? "Você já marcou 50 matérias: desmarque uma para marcar outra." : "Não deu para salvar agora. Tente de novo em alguns minutos.");
  }

  const classe = "vidro inline-flex h-10 shrink-0 items-center gap-1.5 justify-self-start rounded-full px-3.5 text-sm font-semibold hover:bg-preench-forte";
  if (conta === false) {
    return (
      <>
        <button type="button" popoverTarget={alvo} className={`${classe} text-texto`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{SINO}</svg>
          Avisar
        </button>
        <div id={alvo} popover="auto"
          className="m-auto max-w-[min(22rem,calc(100vw-2rem))] rounded-[22px] vidro-forte bg-[rgba(44,45,52,0.94)] p-4 text-left text-sm leading-relaxed text-texto backdrop:bg-black/40">
          <p className="font-semibold">Avisos por e-mail de {materia}</p>
          <p className="mt-1">Com a conta, você recebe um e-mail na véspera e no dia em que a matéria estiver na pauta e outro com o resultado e o voto de quem você monitora.</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <Link href={`/entrar?volta=${encodeURIComponent(caminho)}`} className="text-[15px] font-semibold text-link">Entrar com o Google</Link>
            <button type="button" popoverTarget={alvo} popoverTargetAction="hide" className="text-[13px] font-semibold text-suave">Fechar</button>
          </div>
        </div>
      </>
    );
  }
  return (
    <span className="grid gap-1">
      <button type="button" onClick={mudar} disabled={marcado === null} aria-pressed={marcado === true}
        className={`${classe} ${marcado ? "text-link" : "text-texto"} disabled:opacity-60`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill={marcado ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{SINO}</svg>
        {marcado ? "Avisando" : "Avisar"}
      </button>
      {marcado && !erro && <span role="status" className="text-[12px] leading-4 text-suave">E-mail na véspera, no dia e com o resultado.</span>}
      {erro && <span role="status" className="text-[12px] leading-4 text-[#FF7A70]">{erro}</span>}
    </span>
  );
}
