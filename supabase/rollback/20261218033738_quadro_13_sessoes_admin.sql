SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- reverter só depois de voltar o servidor e expirar as sessões ativas.
lock table public.sessoes_admin in access exclusive mode;
do $verificar$
begin
  if exists (select from public.sessoes_admin where expira_em > now()) then
    raise exception 'há sessões ativas. aguarde a expiração antes de reverter.';
  end if;
end;
$verificar$;
drop trigger revogar_sessoes_admin on public.usuarios;
drop trigger limpar_sessoes_expiradas on public.sessoes_admin;
drop function quadro_interno.revogar_sessoes_admin();
drop function quadro_interno.limpar_sessoes_expiradas();
drop table public.sessoes_admin;
