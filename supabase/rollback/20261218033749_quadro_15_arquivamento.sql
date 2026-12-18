SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- reverter só quando nenhum material estiver arquivado.
lock table public.drives, public.plataformas in access exclusive mode;
do $verificar$
begin
  if exists (select from public.drives where arquivado)
     or exists (select from public.plataformas where arquivado) then
    raise exception 'há materiais arquivados. mantenha o estado de arquivamento.';
  end if;
end;
$verificar$;
alter table public.drives drop column arquivado;
alter table public.plataformas drop column arquivado;
