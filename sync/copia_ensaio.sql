-- Só para o ensaio de reposição num Postgres vazio: o que no Supabase já existe antes do docs/supabase_esquema.sql.
create role anon; create role authenticated;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to authenticated; grant execute on function auth.uid() to authenticated;
create publication supabase_realtime;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
