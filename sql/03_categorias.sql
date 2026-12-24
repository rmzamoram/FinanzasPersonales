-- Finanzas Personales · 03_categorias.sql · Categorías iniciales, editables desde la app
-- Requiere 01, 02 y tu usuario ya creado en Supabase Auth.
-- Si el usuario ya tiene categorías, falla y no cambia nada.

begin;

do $$
declare
  v_email    text := null;  -- completar solo si hay más de un usuario en Auth
  v_user_id  uuid;
  v_usuarios int;
begin
  select count(*) into v_usuarios
    from auth.users u where v_email is null or lower(u.email) = lower(v_email);
  if v_usuarios <> 1 then
    raise exception 'Se esperaba 1 usuario en Auth y hay %. Creá el usuario o completá v_email.', v_usuarios;
  end if;
  select u.id into v_user_id
    from auth.users u where v_email is null or lower(u.email) = lower(v_email);

  if exists (select 1 from public.categorias where user_id = v_user_id) then
    raise exception 'El usuario ya tiene categorías. No se cargó nada.';
  end if;

  insert into public.categorias (user_id, nombre, tipo, orden) values
    (v_user_id, 'Vivienda', 'gasto', 1),
    (v_user_id, 'Supermercado', 'gasto', 2),
    (v_user_id, 'Servicios públicos', 'gasto', 3),
    (v_user_id, 'Internet y teléfono', 'gasto', 4),
    (v_user_id, 'Transporte', 'gasto', 5),
    (v_user_id, 'Salud', 'gasto', 6),
    (v_user_id, 'Comidas fuera', 'gasto', 7),
    (v_user_id, 'Entretenimiento', 'gasto', 8),
    (v_user_id, 'Ropa', 'gasto', 9),
    (v_user_id, 'Educación', 'gasto', 10),
    (v_user_id, 'Deudas', 'gasto', 11),
    (v_user_id, 'Otros gastos', 'gasto', 12),
    (v_user_id, 'Salario', 'ingreso', 1),
    (v_user_id, 'Ingresos extra', 'ingreso', 2),
    (v_user_id, 'Otros ingresos', 'ingreso', 3);
end;
$$;

commit;

-- Control: gasto = 12, ingreso = 3.
select tipo, count(*) as categorias from public.categorias group by tipo order by tipo;
