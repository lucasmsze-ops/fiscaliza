# Entrar com o Google: configuração (E23z)

O código está em `lib/conta.ts`, `app/auth/*` e `app/entrar/page.tsx` (PKCE pelo Supabase Auth, sem biblioteca). Estes
passos são feitos à mão, nas contas do projeto. A ordem importa: Google, depois Supabase, depois a migração, depois o push.

## 1. Google Cloud (cliente OAuth, modo Teste)

1. Em <https://console.cloud.google.com>, criar um projeto (ex.: "Fiscaliza").
2. Menu **Google Auth Platform** (antes, "Tela de consentimento OAuth"):
   - **Branding:** nome do app "Fiscaliza", e-mail de suporte e e-mail de contato do desenvolvedor.
   - **Público-alvo (Audience):** tipo **Externo**, status **Teste**. Em **Usuários de teste**, adicionar os e-mails de quem vai
     testar (até 100). Só esses conseguem entrar; os demais veem "acesso bloqueado".
   - **Acesso a dados (Data access):** só os escopos básicos (`openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`).
     Não adicionar nenhum outro.
3. **Clientes → Criar cliente**, tipo **Aplicativo da Web**:
   - **URIs de redirecionamento autorizados:** a "Callback URL" que o Supabase mostra no passo 2.1
     (`https://<projeto>.supabase.co/auth/v1/callback`).
   - Copiar o **ID do cliente** e a **chave secreta do cliente**.

## 2. Supabase (painel do projeto)

1. **Authentication → Sign In / Providers → Google:** ligar, colar o ID do cliente e a chave secreta, salvar. A "Callback URL
   (for OAuth)" que aparece ali é a do passo 1.3.
2. **Authentication → Sign In / Providers → Email:** desligar. O site só usa o Google; com o e-mail ligado, qualquer pessoa
   poderia criar conta com e-mail e senha pela API pública.
3. **Authentication → URL Configuration:**
   - **Site URL:** `https://fiscaliza-rho.vercel.app`
   - **Redirect URLs:** `https://fiscaliza-rho.vercel.app/auth/retorno`, `http://localhost:3111/auth/retorno` e
     `http://localhost:3109/auth/retorno`. Endereço fora desta lista volta para a Site URL e o login falha.

## 3. Migração

Rodar `supabase/migrations/0016_conta.sql` no SQL Editor (função `excluir_minha_conta`, usada por "Excluir minha conta") e,
para as escolhas na conta (E23za), `0017_escolhas_conta.sql`.

## 4. Publicar e testar

Push na `main`. Com um e-mail da lista de teste: `/entrar` → "Continuar com o Google" → volta ao site com "Conta" no topo;
"Sair" volta para "Entrar"; "Excluir minha conta" apaga a linha em **Authentication → Users**.

## Abrir para todos

No Google Cloud, **Público-alvo → Publicar app** (status "Em produção"), e `LOGIN_EM_TESTE = false` em `lib/conta.ts` (tira o
aviso de teste em `/entrar`). Com só os escopos básicos, o Google não costuma pedir a verificação demorada. A tela do Google
mostra "continuar para <projeto>.supabase.co": trocar por um domínio próprio exige o domínio personalizado do Supabase, que é pago.
