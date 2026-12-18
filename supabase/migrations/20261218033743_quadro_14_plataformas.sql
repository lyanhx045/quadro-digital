SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- o id público se mantém estável em links e menções mesmo após uma edição.
create table public.plataformas (
  sala_id bigint not null references public.salas(id) on delete cascade check (sala_id > 0),
  id text not null default 'portal-' || gen_random_uuid()::text,
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  descricao text not null check (descricao ~ '[^[:space:]]' and char_length(descricao) <= 100),
  link text not null check (link ~* '^https?://[^[:space:]]+$' and char_length(link) <= 2048),
  area text not null references public.areas_conhecimento(codigo),
  nome_area text,
  cores_area text[],
  criado_em timestamptz not null default now(),
  primary key (sala_id, id),
  check (quadro_interno.area_valida(area, cores_area))
);
alter table public.plataformas enable row level security;
revoke all on public.plataformas from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.plataformas to service_role;

-- os dois atalhos originais entram uma vez por sala e podem ser editados ou removidos.
create function quadro_interno.iniciar_plataformas(sala bigint)
returns void language sql security invoker set search_path = pg_catalog as $$
  insert into public.plataformas (sala_id, id, nome, descricao, link, area, nome_area, cores_area)
  values (sala, 'portal-1', 'Portal SESI Educação', 'Acesse o portal oficial',
          'https://www.sesieducacao.com.br/publico/index.php', 'INTEGRADO', null, null),
         (sala, 'portal-2', 'Portal do Estudante', 'Ver detalhes acadêmicos',
          'https://sesigoias.com.br/portal-aluno/', 'EXTRA', null, array['#006ECD','#064896','#042D64'])
$$;
revoke all on function quadro_interno.iniciar_plataformas(bigint) from public, anon, authenticated;
grant execute on function quadro_interno.iniciar_plataformas(bigint) to service_role;

select quadro_interno.iniciar_plataformas(id) from public.salas where id > 0;

create function quadro_interno.plataformas_da_nova_sala()
returns trigger language plpgsql security invoker set search_path = pg_catalog as $$
begin
  perform quadro_interno.iniciar_plataformas(new.id);
  return new;
end;
$$;
revoke all on function quadro_interno.plataformas_da_nova_sala() from public, anon, authenticated;
create trigger plataformas_iniciais after insert on public.salas
  for each row when (new.id > 0) execute function quadro_interno.plataformas_da_nova_sala();
