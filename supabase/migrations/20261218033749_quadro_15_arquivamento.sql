SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

-- o estado pertence ao material da sala. links e menções mantêm o mesmo id.
alter table public.drives add column if not exists arquivado boolean not null default false;
alter table public.plataformas add column if not exists arquivado boolean not null default false;
