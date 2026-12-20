-- Resumo semanal por e-mail (2026-12-05). Inscrição própria, desmarcada por padrão (LGPD): só quem marca "Quero receber"
-- em /entrar tem linha aqui. A pessoa lê, cria e apaga só a própria linha (RLS); o cron (chave secreta) lê todas e grava
-- `ultimo_envio`. O descadastro pelo link do e-mail funciona sem login: `descadastrar_resumo(token)` apaga a linha daquele
-- token e mais nada. A conta excluída leva a inscrição junto.
create table if not exists public.inscricoes_resumo (
  usuario uuid primary key references auth.users (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  inscrito_em timestamptz not null default now(),
  ultimo_envio timestamptz
);

alter table public.inscricoes_resumo enable row level security;

drop policy if exists "a pessoa vê a própria inscrição" on public.inscricoes_resumo;
drop policy if exists "a pessoa se inscreve" on public.inscricoes_resumo;
drop policy if exists "a pessoa cancela a inscrição" on public.inscricoes_resumo;
create policy "a pessoa vê a própria inscrição" on public.inscricoes_resumo
  for select to authenticated using (usuario = (select auth.uid()));
create policy "a pessoa se inscreve" on public.inscricoes_resumo
  for insert to authenticated with check (usuario = (select auth.uid()));
create policy "a pessoa cancela a inscrição" on public.inscricoes_resumo
  for delete to authenticated using (usuario = (select auth.uid()));

revoke all on public.inscricoes_resumo from anon;
grant select, insert, delete on public.inscricoes_resumo to authenticated;
-- A pessoa só escolhe se está inscrita: token e datas são do banco.
revoke insert on public.inscricoes_resumo from authenticated;
grant insert (usuario) on public.inscricoes_resumo to authenticated;

create or replace function public.descadastrar_resumo(t uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.inscricoes_resumo where token = t;
  return found;
end;
$$;

revoke all on function public.descadastrar_resumo(uuid) from public;
grant execute on function public.descadastrar_resumo(uuid) to anon, authenticated;
