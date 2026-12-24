-- Finanzas Personales · 04_importacion.sql · Importar estados de cuenta
-- Requiere 01, 02 y 03. Corre en una transacción: si algo falla, no cambia nada.
-- Solo agrega una columna y una tabla. No modifica ni borra datos.

begin;

-- Identifica la línea del banco. Impide cargar dos veces la misma, aunque se haya anulado.
alter table public.movimientos
  add column referencia text check (char_length(referencia) between 1 and 120),
  add constraint movimientos_referencia_unica unique (user_id, referencia);

comment on column public.movimientos.referencia is
  'Banco, fecha, documento, tipo y monto de la línea importada. NULL = registrado a mano.';

create table public.reglas_importacion (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete restrict,
  tipo         text not null check (tipo in ('ingreso', 'gasto')),
  clave        text not null check (btrim(clave) <> '' and char_length(clave) <= 200),
  categoria_id uuid,
  updated_at   timestamptz not null default now(),
  constraint reglas_importacion_clave_unica unique (user_id, tipo, clave),
  constraint reglas_importacion_categoria foreign key (categoria_id, user_id, tipo)
    references public.categorias (id, user_id, tipo) on delete restrict
);
create index reglas_importacion_categoria_idx on public.reglas_importacion (categoria_id);

comment on table public.reglas_importacion is
  'Lo elegido en importaciones anteriores para cada descripción. categoria_id NULL = traspaso entre cuentas propias.';

create trigger reglas_importacion_actualizacion
  before update on public.reglas_importacion
  for each row execute function public.marcar_actualizacion();

alter table public.reglas_importacion enable row level security;
revoke all on public.reglas_importacion from public, anon, authenticated;
grant select, insert, update on public.reglas_importacion to authenticated;

create policy reglas_importacion_select on public.reglas_importacion
  for select to authenticated using (user_id = (select auth.uid()));
create policy reglas_importacion_insert on public.reglas_importacion
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy reglas_importacion_update on public.reglas_importacion
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

commit;

-- Control: columna_nueva = 1, politicas = 3, rls = true, permisos_anon = 0.
select (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'movimientos' and column_name = 'referencia') as columna_nueva,
       (select count(*) from pg_policies
         where schemaname = 'public' and tablename = 'reglas_importacion') as politicas,
       (select relrowsecurity from pg_class where oid = 'public.reglas_importacion'::regclass) as rls,
       (select count(*) from information_schema.role_table_grants
         where table_schema = 'public' and table_name = 'reglas_importacion' and grantee = 'anon') as permisos_anon;
