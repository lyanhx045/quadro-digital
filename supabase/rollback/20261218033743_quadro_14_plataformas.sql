SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- só os valores originais ainda podem ser recriados pela versão anterior.
lock table public.salas in share row exclusive mode;
lock table public.plataformas in access exclusive mode;
do $verificar$
begin
  if exists (
    with originais as (
      select s.id as sala_id, p.*
      from public.salas s cross join (values
        ('portal-1', 'Portal SESI Educação', 'Acesse o portal oficial',
         'https://www.sesieducacao.com.br/publico/index.php', 'INTEGRADO', null::text, null::text[]),
        ('portal-2', 'Portal do Estudante', 'Ver detalhes acadêmicos',
         'https://sesigoias.com.br/portal-aluno/', 'EXTRA', null, array['#006ECD','#064896','#042D64'])
      ) as p(id,nome,descricao,link,area,nome_area,cores_area)
      where s.id > 0
    )
    select from originais o full join public.plataformas p using (sala_id, id)
    where (p.nome, p.descricao, p.link, p.area, p.nome_area, p.cores_area)
       is distinct from (o.nome, o.descricao, o.link, o.area, o.nome_area, o.cores_area)
  ) then
    raise exception 'há plataformas personalizadas. mantenha a tabela e os dados da sala.';
  end if;
  if exists (select from information_schema.columns where table_schema='public'
             and table_name='plataformas' and column_name='arquivado') then
    raise exception 'reverta o arquivamento antes de reverter as plataformas.';
  end if;
end;
$verificar$;
drop trigger plataformas_iniciais on public.salas;
drop function quadro_interno.plataformas_da_nova_sala();
drop function quadro_interno.iniciar_plataformas(bigint);
drop table public.plataformas;
