/**
 * Só no cron (chave secreta): o e-mail de cada conta, pela API de admin do Supabase Auth. Usado pelos envios do resumo
 * semanal e dos avisos; nunca sai em log (`semEmails`).
 */
import type { Cliente } from "./supabase";

export async function emailsDasContas(c: Cliente): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  const jwt = c.chave.startsWith("eyJ");
  for (let pagina = 1; ; pagina++) {
    const r = await fetch(`${c.url}/auth/v1/admin/users?page=${pagina}&per_page=1000`, {
      headers: { apikey: c.chave, ...(jwt ? { Authorization: `Bearer ${c.chave}` } : {}) }, signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`Auth admin: HTTP ${r.status}`);
    const { users } = (await r.json()) as { users: { id: string; email?: string }[] };
    for (const u of users) if (u.email) m.set(u.id, u.email);
    if (users.length < 1000) return m;
  }
}

/** Tira e-mails de mensagens de erro antes do log. */
export const semEmails = (s: string) => s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<e-mail>");
