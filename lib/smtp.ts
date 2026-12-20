/**
 * Cliente SMTP mínimo, só com `node:tls` (CLAUDE.md: sem dependência nova), para o resumo semanal sair pelo Gmail
 * (smtp.gmail.com:465, TLS direto, AUTH LOGIN com senha de app). Uma conexão por execução, mensagens em sequência.
 * Corpo em base64 (texto e HTML, multipart/alternative): nenhuma linha começa com ponto nem passa de 76 caracteres.
 * Quando o envio passar para o Resend (domínio próprio), este arquivo sai: a API do Resend é um `fetch`.
 * Só roda no cron (scripts/resumo/enviar.ts), nunca numa página.
 */
import { randomBytes } from "node:crypto";
import tls from "node:tls";

export interface Mensagem {
  para: string;
  assunto: string;
  texto: string;
  html: string;
  /** Cabeçalhos a mais, só ASCII (List-Unsubscribe). */
  cabecalhos?: Record<string, string>;
}

interface Resposta { codigo: number; texto: string }

/** "=?UTF-8?B?...?=" em pedaços (cada palavra codificada com até 75 caracteres), sem partir um caractere ao meio. */
export function cabecalhoUtf8(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const partes: string[] = [];
  let atual = "";
  for (const ch of Array.from(s)) {
    if (Buffer.byteLength(atual + ch, "utf8") > 42) { partes.push(atual); atual = ""; }
    atual += ch;
  }
  if (atual) partes.push(atual);
  return partes.map((p) => `=?UTF-8?B?${Buffer.from(p, "utf8").toString("base64")}?=`).join("\r\n ");
}

const base64Linhas = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");

/** A mensagem pronta para o DATA (RFC 5322 + MIME), com o ponto final da transação. */
export function montarMensagem(de: { nome: string; email: string }, m: Mensagem, agora = new Date()): string {
  const fronteira = `fz-${randomBytes(12).toString("hex")}`;
  const dominio = de.email.split("@")[1] ?? "fiscaliza";
  const cab: Record<string, string> = {
    From: `${cabecalhoUtf8(de.nome)} <${de.email}>`,
    To: `<${m.para}>`,
    Subject: cabecalhoUtf8(m.assunto),
    Date: agora.toUTCString().replace("GMT", "+0000"),
    "Message-ID": `<${randomBytes(16).toString("hex")}@${dominio}>`,
    "MIME-Version": "1.0",
    ...m.cabecalhos,
    "Content-Type": `multipart/alternative; boundary="${fronteira}"`,
  };
  const linhas = [
    ...Object.entries(cab).map(([k, v]) => `${k}: ${v}`),
    "",
    `--${fronteira}`, "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", base64Linhas(m.texto),
    `--${fronteira}`, "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "", base64Linhas(m.html),
    `--${fronteira}--`,
  ];
  // Ponto no começo de linha seria lido como fim da mensagem (RFC 5321, 4.5.2): dobrar, por garantia.
  return `${linhas.join("\r\n").replace(/\r\n\./g, "\r\n..")}\r\n.\r\n`;
}

export class Smtp {
  private buffer = "";
  private linhas: string[] = [];
  private prontas: Resposta[] = [];
  private esperando: ((r: Resposta) => void)[] = [];
  private constructor(private socket: tls.TLSSocket, private de: { nome: string; email: string }) {
    socket.setEncoding("utf8");
    socket.on("data", (d: string) => {
      this.buffer += d;
      let i: number;
      while ((i = this.buffer.indexOf("\r\n")) >= 0) {
        const l = this.buffer.slice(0, i);
        this.buffer = this.buffer.slice(i + 2);
        this.linhas.push(l);
        if (/^\d{3}(?: |$)/.test(l)) {
          const r = { codigo: Number(l.slice(0, 3)), texto: this.linhas.join(" | ") };
          this.linhas = [];
          const w = this.esperando.shift();
          if (w) w(r); else this.prontas.push(r);
        }
      }
    });
  }

  private resposta(): Promise<Resposta> {
    const r = this.prontas.shift();
    if (r) return Promise.resolve(r);
    return new Promise((ok, falha) => {
      const t = setTimeout(() => falha(new Error("SMTP: sem resposta em 30 s")), 30_000);
      this.esperando.push((x) => { clearTimeout(t); ok(x); });
    });
  }

  /** Manda uma linha e confere o código. `rotulo` aparece no erro no lugar da linha (nunca a senha). */
  private async comando(linha: string, esperado: number[], rotulo = linha.split(" ")[0]!): Promise<Resposta> {
    this.socket.write(`${linha}\r\n`);
    const r = await this.resposta();
    if (!esperado.includes(r.codigo)) throw new Error(`SMTP ${rotulo}: ${r.texto}`);
    return r;
  }

  static async conectar(o: { host: string; porta: number; usuario: string; senha: string; nome: string }): Promise<Smtp> {
    const socket = tls.connect({ host: o.host, port: o.porta, servername: o.host });
    const s = new Smtp(socket, { nome: o.nome, email: o.usuario });
    await new Promise<void>((ok, falha) => { socket.once("secureConnect", ok); socket.once("error", falha); });
    const saudacao = await s.resposta();
    if (saudacao.codigo !== 220) throw new Error(`SMTP saudação: ${saudacao.texto}`);
    await s.comando("EHLO fiscaliza", [250]);
    await s.comando("AUTH LOGIN", [334]);
    await s.comando(Buffer.from(o.usuario).toString("base64"), [334], "AUTH usuário");
    await s.comando(Buffer.from(o.senha).toString("base64"), [235], "AUTH senha");
    return s;
  }

  async enviar(m: Mensagem): Promise<void> {
    await this.comando(`MAIL FROM:<${this.de.email}>`, [250]);
    await this.comando(`RCPT TO:<${m.para}>`, [250, 251], "RCPT");
    await this.comando("DATA", [354]);
    this.socket.write(montarMensagem(this.de, m));
    const r = await this.resposta();
    if (r.codigo !== 250) throw new Error(`SMTP mensagem: ${r.texto}`);
  }

  async sair(): Promise<void> {
    await this.comando("QUIT", [221]).catch(() => {});
    this.socket.end();
  }
}
