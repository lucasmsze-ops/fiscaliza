"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { IconeConta } from "./EmBreve";
import { BOTAO } from "@/lib/estilo";

/** O topo sabe se a pessoa entrou pelo cookie `fz_conta` (só o e-mail, sem token; lib/conta.ts), sem pedir nada ao servidor. */
const entrou = () => /(?:^|;\s*)fz_conta=/.test(document.cookie);
const nunca = () => () => {};

/** A pessoa entrou na conta? (false na renderização do servidor; as páginas são estáticas.) */
export const useComConta = () => useSyncExternalStore(nunca, entrou, () => false);

/**
 * Entrar / Conta do menu e do topo do celular (E23z, no lugar do "Em breve"). Leva a /entrar, que mostra o botão do Google
 * ou a conta. Na renderização do servidor sempre "Entrar" (as páginas são estáticas); troca depois de montar.
 */
export function BotaoConta({ largo = false }: { largo?: boolean }) {
  const caminho = usePathname();
  const comConta = useComConta();
  const href = comConta || caminho === "/entrar" ? "/entrar" : `/entrar?volta=${encodeURIComponent(caminho)}`;
  return (
    <a href={href} className={`${BOTAO} pr-4 pl-3 ${largo ? "w-full" : ""}`}>
      <IconeConta />{comConta ? "Conta" : "Entrar"}
    </a>
  );
}
