-- Avisos por e-mail de votação ou projeto marcado (E23zc, mudança de escopo de 2026-12-20). Cada linha é uma matéria
-- ("PEC 287/2016") de uma Casa que a pessoa marcou no botão "Receber avisos". O cron (chave secreta) lê todas, manda
-- véspera, dia e resultado e anota em `enviados` o que já foi ("vespera:2026-12-11", "dia:2026-12-11",
-- "resultado:2026-12-11") para não repetir. A pessoa lê, cria e apaga só as próprias linhas (RLS); o link de todo aviso
-- para aquele aviso sem login (`parar_aviso(token)`). A conta excluída leva os avisos junto.
create table if not exists public.avisos (
  usuario uuid not null references auth.users (id) on delete cascade,
  casa text not null check (casa in ('camara', 'senado')),
  materia text not null check (char_length(materia) between 3 and 40),
  token uuid not null unique default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  enviados text[] not null default '{}',
  primary key (usuario, casa, materia)
);

alter table public.avisos enable row level security;

drop policy if exists "a pessoa vê os próprios avisos" on public.avisos;
drop policy if exists "a pessoa marca um aviso" on public.avisos;
drop policy if exists "a pessoa desmarca um aviso" on public.avisos;
create policy "a pessoa vê os próprios avisos" on public.avisos
  for select to authenticated using (usuario = (select auth.uid()));
create policy "a pessoa marca um aviso" on public.avisos
  for insert to authenticated with check (
    usuario = (select auth.uid())
    -- Teto por conta (~500 e-mails/dia no Gmail). ERRO: consulta à própria tabela; o Postgres recusa ("infinite
    -- recursion detected in policy"). Consertado na 0020 (função avisos_da_conta).
    and (select count(*) from public.avisos a where a.usuario = (select auth.uid())) < 50
  );
create policy "a pessoa desmarca um aviso" on public.avisos
  for delete to authenticated using (usuario = (select auth.uid()));

revoke all on public.avisos from anon;
grant select, insert, delete on public.avisos to authenticated;
-- A pessoa só escolhe a matéria: token, datas e o que já foi enviado são do banco e do cron.
revoke insert on public.avisos from authenticated;
grant insert (usuario, casa, materia) on public.avisos to authenticated;

create or replace function public.parar_aviso(t uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.avisos where token = t;
  return found;
end;
$$;

revoke all on function public.parar_aviso(uuid) from public;
grant execute on function public.parar_aviso(uuid) to anon, authenticated;

-- A API (PostgREST) relê as tabelas na hora.
notify pgrst, 'reload schema';
