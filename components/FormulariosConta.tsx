"use client";

import { esquecerConta, prepararSaida } from "@/lib/sincronizar-conta";
import { BOTAO } from "@/lib/estilo";

/**
 * Sair e Excluir de /entrar. Antes de mandar o formulário: Sair grava o que faltava na conta e limpa este navegador;
 * Excluir esquece a conta somada (o que está no navegador fica, como antes de entrar).
 */
export function FormularioSair() {
  return (
    <form action="/auth/sair" method="post" onSubmit={async (ev) => {
      ev.preventDefault();
      const f = ev.currentTarget;
      await prepararSaida();
      f.submit();
    }}>
      <button type="submit" className={`${BOTAO} w-full`}>Sair</button>
    </form>
  );
}

export function FormularioExcluir() {
  return (
    <form action="/auth/excluir" method="post" onSubmit={() => esquecerConta()}>
      <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[rgba(255,69,58,0.22)] text-[15px] font-semibold text-[#FF7A70] hover:bg-[rgba(255,69,58,0.32)]">Excluir de vez</button>
    </form>
  );
}
