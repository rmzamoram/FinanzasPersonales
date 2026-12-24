-- Finanzas Personales · 02_permisos.sql · Permisos y políticas RLS
-- Requiere 01_esquema.sql. Corre en una transacción.
-- Cada usuario accede solo a sus filas. El rol anon no accede a ninguna tabla.
-- Nadie tiene permiso para borrar: los movimientos se anulan y lo demás se desactiva.

begin;

-- Se quitan los permisos por defecto de Supabase y se otorgan solo los que usa la app.
revoke all on public.categorias, public.gastos_fijos, public.movimientos, public.presupuestos
  from public, anon, authenticated;

grant select, insert, update on public.categorias, public.gastos_fijos,
                                public.movimientos, public.presupuestos
  to authenticated;

create policy categorias_select on public.categorias
  for select to authenticated using (user_id = (select auth.uid()));
create policy categorias_insert on public.categorias
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy categorias_update on public.categorias
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy gastos_fijos_select on public.gastos_fijos
  for select to authenticated using (user_id = (select auth.uid()));
create policy gastos_fijos_insert on public.gastos_fijos
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy gastos_fijos_update on public.gastos_fijos
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy movimientos_select on public.movimientos
  for select to authenticated using (user_id = (select auth.uid()));
create policy movimientos_insert on public.movimientos
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy movimientos_update on public.movimientos
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy presupuestos_select on public.presupuestos
  for select to authenticated using (user_id = (select auth.uid()));
create policy presupuestos_insert on public.presupuestos
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy presupuestos_update on public.presupuestos
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Para /api/health y la tarea que evita la pausa. No lee tablas: es lo único que puede llamar anon.
create function public.ping()
returns boolean language sql stable security invoker set search_path = '' as $$
  select true;
$$;
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

commit;

-- Control: 12 políticas, 0 permisos de anon y 0 permisos de borrado.
select (select count(*) from pg_policies
         where schemaname = 'public'
           and tablename in ('categorias', 'gastos_fijos', 'movimientos', 'presupuestos')) as politicas,
       (select count(*) from information_schema.role_table_grants
         where table_schema = 'public' and grantee = 'anon'
           and table_name in ('categorias', 'gastos_fijos', 'movimientos', 'presupuestos')) as permisos_anon,
       (select count(*) from information_schema.role_table_grants
         where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'DELETE'
           and table_name in ('categorias', 'gastos_fijos', 'movimientos', 'presupuestos')) as permisos_borrado;
