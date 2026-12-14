-- AppRocha: esquema da base de dados no Supabase.
-- Colar tudo no Supabase: SQL Editor > New query > Run. Pode correr-se mais de uma vez sem estragar nada.

-- Uma só tabela com os mesmos documentos da app (coleção + id + dados em JSON).
create table if not exists public.docs (
  colecao     text        not null,
  id          text        not null,
  dados       jsonb       not null,
  versao      integer     not null default 1,
  atualizado  timestamptz not null default now(),
  dono        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (colecao, id)
);

-- Índice para a regra de acesso (só o dono vê e grava).
create index if not exists docs_dono_idx on public.docs (dono);

-- Segurança: só o utilizador dono lê e grava os seus documentos.
alter table public.docs enable row level security;
alter table public.docs force row level security;
drop policy if exists "só o dono" on public.docs;
create policy "só o dono" on public.docs
  for all
  to authenticated
  using ((select auth.uid()) = dono)
  with check ((select auth.uid()) = dono);

-- Quem não tem sessão iniciada não tem acesso nenhum.
revoke all on public.docs from anon;
grant select, insert, update, delete on public.docs to authenticated;

-- Versão e data de atualização mantidas pela própria base de dados.
create or replace function public.docs_versao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.versao := old.versao + 1;
  end if;
  new.atualizado := now();
  return new;
end
$$;
drop trigger if exists docs_versao on public.docs;
create trigger docs_versao
  before insert or update on public.docs
  for each row execute function public.docs_versao();

-- Atualização em tempo real na app (quando as tarefas gravam, o ecrã muda sozinho).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'docs'
  ) then
    alter publication supabase_realtime add table public.docs;
  end if;
end
$$;
