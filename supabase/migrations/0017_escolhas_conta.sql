-- Login, parte 2 (2026-12-05): o Monitorando e o "Quem votei" salvos na conta, uma linha por pessoa, no mesmo formato
-- do localStorage (lib/monitorando.ts e lib/quem-votei-estado.ts). Só a própria pessoa lê e grava a linha dela (RLS);
-- a conta excluída leva a linha junto (on delete cascade). Limite de tamanho para ninguém usar o banco como depósito.
create table if not exists public.escolhas_conta (
  usuario uuid primary key references auth.users (id) on delete cascade,
  monitorando jsonb not null default '{"pessoas": [], "vistos": []}',
  quem_votei jsonb not null default '{}',
  atualizado_em timestamptz not null default now(),
  constraint escolhas_conta_tamanho check (octet_length(monitorando::text) + octet_length(quem_votei::text) < 262144)
);

alter table public.escolhas_conta enable row level security;

drop policy if exists "a pessoa lê as próprias escolhas" on public.escolhas_conta;
drop policy if exists "a pessoa cria as próprias escolhas" on public.escolhas_conta;
drop policy if exists "a pessoa muda as próprias escolhas" on public.escolhas_conta;
create policy "a pessoa lê as próprias escolhas" on public.escolhas_conta
  for select to authenticated using (usuario = (select auth.uid()));
create policy "a pessoa cria as próprias escolhas" on public.escolhas_conta
  for insert to authenticated with check (usuario = (select auth.uid()));
create policy "a pessoa muda as próprias escolhas" on public.escolhas_conta
  for update to authenticated using (usuario = (select auth.uid())) with check (usuario = (select auth.uid()));

revoke all on public.escolhas_conta from anon;
grant select, insert, update on public.escolhas_conta to authenticated;
