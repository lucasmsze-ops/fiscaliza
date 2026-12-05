-- E23z (2026-12-05): conta opcional com o Google (Supabase Auth). A pessoa apaga a própria conta pela página /entrar.
-- Roda com os direitos do dono (security definer) e só apaga a conta de quem chama (auth.uid()); sem sessão, não apaga nada.
create or replace function public.excluir_minha_conta() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;
