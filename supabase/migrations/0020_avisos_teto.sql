-- Conserto da 0019 (2026-12-20): a política de insert contava as linhas de `avisos` com uma consulta à própria tabela, e o
-- Postgres recusa política que consulta a tabela dela ("infinite recursion detected in policy"): todo "Avisar" falhava. O
-- teto de 50 por conta passa para uma função security definer, que conta só as linhas de quem chama (auth.uid()).
create or replace function public.avisos_da_conta() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.avisos where usuario = auth.uid();
$$;

revoke all on function public.avisos_da_conta() from public;
grant execute on function public.avisos_da_conta() to authenticated;

drop policy if exists "a pessoa marca um aviso" on public.avisos;
create policy "a pessoa marca um aviso" on public.avisos
  for insert to authenticated with check (
    usuario = (select auth.uid())
    -- Teto por conta: o Gmail do projeto manda ~500 e-mails por dia.
    and public.avisos_da_conta() < 50
  );

-- A API (PostgREST) relê as tabelas na hora.
notify pgrst, 'reload schema';
