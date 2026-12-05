"use client";

import { useEffect } from "react";
import { iniciarSincronizacao } from "@/lib/sincronizar-conta";

/** Liga a cópia do Monitorando e do "Quem votei" para a conta (lib/sincronizar-conta.ts). Não desenha nada. */
export function SincronizarConta() {
  useEffect(() => iniciarSincronizacao(), []);
  return null;
}
