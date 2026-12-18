-- banco de teste após a migração 15. a transação descarta todos os dados de teste.
begin;
do $teste$
declare
  tabela regclass;
  papel text;
  privilegio text;
  sala bigint;
  usuario uuid;
  token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  foreach tabela in array array['public.sessoes_admin'::regclass, 'public.plataformas'::regclass] loop
    if not (select relrowsecurity from pg_class where oid=tabela) then
      raise exception 'falta proteção por linha em %', tabela;
    end if;
    foreach papel in array array['anon', 'authenticated'] loop
      foreach privilegio in array array['select', 'insert', 'update'] loop
        if has_any_column_privilege(papel, tabela, privilegio) then
          raise exception 'permissão inesperada de % para % em %', privilegio, papel, tabela;
        end if;
      end loop;
      if has_table_privilege(papel, tabela, 'delete') then
        raise exception 'permissão de remoção inesperada para % em %', papel, tabela;
      end if;
    end loop;
  end loop;

  if has_column_privilege('service_role', 'public.sessoes_admin', 'sala_id', 'update')
     or not has_column_privilege('service_role','public.sessoes_admin','expira_em','update') then
    raise exception 'a renovação deve alterar apenas a validade da sessão';
  end if;
  select id, sala_id into strict usuario, sala from public.usuarios where sala_id>0 limit 1;
  insert into public.sessoes_admin(token_hash,usuario_id,sala_id,expira_em)
    values(token,usuario,sala,now()+interval '1 day');
  update public.usuarios set senha_hash='teste isolado' where id=usuario;
  if exists(select from public.sessoes_admin where token_hash=token) then
    raise exception 'a troca de senha deve revogar a sessão';
  end if;

  select coalesce(max(id),0)+1 into sala from public.salas;
  insert into public.salas(id, nome, codigo) overriding system value
    values (sala, 'teste de plataformas', 'teste-' || left(token,12));
  if (select count(*) from public.plataformas where sala_id=sala
      and id in ('portal-1','portal-2') and not arquivado) <> 2 then
    raise exception 'os dois portais devem ser criados ativos em uma sala nova';
  end if;
  update public.plataformas set arquivado=true where sala_id=sala and id='portal-1';
  if (select count(*) from public.plataformas where sala_id=sala and arquivado) <> 1 then
    raise exception 'somente a plataforma marcada deve ser arquivada';
  end if;
  begin
    update public.plataformas set descricao='   ' where sala_id=sala and id='portal-2';
    raise exception 'a descrição é obrigatória';
  exception when check_violation then null;
  end;
end;
$teste$;
rollback;
