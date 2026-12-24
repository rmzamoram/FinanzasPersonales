-- Finanzas Personales · 01_esquema.sql · Tablas, índices y triggers
-- Orden: 01_esquema.sql -> 02_permisos.sql -> 03_categorias.sql
-- Corre en una transacción: si algo falla, no queda nada a medias.
-- Si una tabla ya existe, falla sin modificarla.

begin;

create table public.categorias (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete restrict,
  nombre     text not null check (btrim(nombre) <> '' and char_length(nombre) <= 40),
  tipo       text not null check (tipo in ('ingreso', 'gasto')),
  orden      smallint not null default 100,
  activa     boolean not null default true,
  created_at timestamptz not null default now(),
  -- Destino de las claves foráneas: obliga a que el dueño y el tipo coincidan.
  constraint categorias_dueno_tipo unique (id, user_id, tipo)
);
create unique index categorias_nombre_unico on public.categorias (user_id, tipo, lower(btrim(nombre)));

create table public.gastos_fijos (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete restrict,
  tipo           text not null default 'gasto' check (tipo = 'gasto'),
  categoria_id   uuid not null,
  detalle        text not null check (btrim(detalle) <> '' and char_length(detalle) <= 200),
  monto_estimado numeric(14, 2) not null check (monto_estimado > 0),
  dia            smallint not null check (dia between 1 and 31),
  activo         boolean not null default true,
  created_at     timestamptz not null default now(),
  constraint gastos_fijos_dueno unique (id, user_id),
  constraint gastos_fijos_categoria foreign key (categoria_id, user_id, tipo)
    references public.categorias (id, user_id, tipo) on delete restrict
);
create index gastos_fijos_categoria_idx on public.gastos_fijos (categoria_id);
comment on column public.gastos_fijos.dia is
  'Día del mes. En meses más cortos, la app usa el último día.';

create table public.movimientos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete restrict,
  tipo          text not null check (tipo in ('ingreso', 'gasto')),
  categoria_id  uuid not null,
  monto         numeric(14, 2) not null check (monto > 0),
  fecha         date not null check (fecha between date '2000-01-01' and date '2100-12-31'),
  detalle       text check (char_length(detalle) <= 200),
  medio_pago    text check (medio_pago in
                  ('Efectivo', 'Tarjeta de débito', 'Tarjeta de crédito', 'SINPE Móvil', 'Transferencia')),
  gasto_fijo_id uuid,
  mes_fijo      date check (extract(day from mes_fijo) = 1),
  anulado_en    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint movimientos_categoria foreign key (categoria_id, user_id, tipo)
    references public.categorias (id, user_id, tipo) on delete restrict,
  constraint movimientos_gasto_fijo foreign key (gasto_fijo_id, user_id)
    references public.gastos_fijos (id, user_id) on delete restrict,
  constraint movimientos_fijo_con_mes check ((gasto_fijo_id is null) = (mes_fijo is null))
);
create index movimientos_fecha_idx on public.movimientos (user_id, fecha desc, id);
create index movimientos_categoria_idx on public.movimientos (categoria_id);
-- Un gasto fijo se confirma una sola vez por mes. Si se anula, se puede confirmar de nuevo.
create unique index movimientos_fijo_por_mes on public.movimientos (gasto_fijo_id, mes_fijo)
  where anulado_en is null;

comment on column public.movimientos.monto is
  'Siempre positivo. El tipo indica si suma o resta.';
comment on column public.movimientos.anulado_en is
  'NULL = vigente. Los movimientos no se borran: se anulan y se pueden recuperar.';
comment on column public.movimientos.mes_fijo is
  'Primer día del mes que cubre el gasto fijo confirmado.';

create table public.presupuestos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete restrict,
  tipo         text not null default 'gasto' check (tipo = 'gasto'),
  categoria_id uuid not null,
  desde_mes    date not null check (extract(day from desde_mes) = 1),
  limite       numeric(14, 2) check (limite > 0),
  constraint presupuestos_categoria foreign key (categoria_id, user_id, tipo)
    references public.categorias (id, user_id, tipo) on delete restrict,
  constraint presupuestos_mes_unico unique (user_id, categoria_id, desde_mes)
);
create index presupuestos_categoria_idx on public.presupuestos (categoria_id);
comment on table public.presupuestos is
  'Cada fila rige desde su mes hasta la siguiente fila de la misma categoría. limite NULL = sin límite desde ese mes.';

create function public.marcar_actualizacion()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.marcar_actualizacion() from public, anon, authenticated;

create trigger movimientos_actualizacion
  before update on public.movimientos
  for each row execute function public.marcar_actualizacion();

-- Sin políticas todavía: con RLS activa, nadie lee ni escribe hasta correr el 02.
alter table public.categorias   enable row level security;
alter table public.gastos_fijos enable row level security;
alter table public.movimientos  enable row level security;
alter table public.presupuestos enable row level security;

commit;

-- Control: deben salir 4 tablas con rls = true.
select relname as tabla, relrowsecurity as rls
  from pg_class
 where relnamespace = 'public'::regnamespace
   and relname in ('categorias', 'gastos_fijos', 'movimientos', 'presupuestos')
 order by relname;
