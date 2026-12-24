import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Categoria, Movimiento, Presupuesto, ReglaImportacion } from '../tipos.ts'
import { ErrorDatos, type Repositorio } from './repositorio.ts'

/** Supabase devuelve como máximo 1.000 filas por consulta. */
const PAGINA = 1000

interface Respuesta {
  error: { message: string; code?: string } | null
  status: number
}

/** Registra el detalle técnico en la consola y devuelve un mensaje para la persona. */
function errorDe(accion: string, { error, status }: Respuesta): ErrorDatos {
  console.error(accion, error)
  if (status === 401) return new ErrorDatos('Tu sesión venció. Cerrá sesión y volvé a entrar.')
  // Columna o tabla inexistente: la importación es lo único que agrega el script 04.
  if (['42703', '42P01', 'PGRST204', 'PGRST205'].includes(error?.code ?? '')) {
    return new ErrorDatos('Falta ejecutar el script 04_importacion.sql en Supabase.')
  }
  return new ErrorDatos(`${accion} Revisá tu conexión e intentá de nuevo.`)
}

export function crearRepositorioSupabase(url: string, clave: string): Repositorio {
  // Se crea al primer uso: Next.js también ejecuta este código al prerenderizar.
  let cliente: SupabaseClient | undefined
  const db = () => (cliente ??= createBrowserClient(url, clave))

  async function leerMovimientos(): Promise<Movimiento[]> {
    const todos: Movimiento[] = []
    for (;;) {
      const respuesta = await db()
        .from('movimientos')
        .select('id, tipo, categoria_id, monto, fecha, detalle, medio_pago, anulado_en')
        .order('fecha', { ascending: false })
        .order('id')
        .range(todos.length, todos.length + PAGINA - 1)
        .overrideTypes<Movimiento[], { merge: false }>()
      if (respuesta.error) throw errorDe('No se pudieron leer los movimientos.', respuesta)
      // Se corta con una página vacía: el máximo del proyecto podría ser menor que PAGINA.
      if (respuesta.data.length === 0) return todos
      todos.push(...respuesta.data)
    }
  }

  /** RLS no da error cuando bloquea una actualización: devuelve cero filas. */
  async function actualizar(id: string, cambios: object, accion: string) {
    const respuesta = await db().from('movimientos').update(cambios).eq('id', id).select('id')
    // Solo al recuperar un gasto fijo confirmado con la versión anterior de la app.
    if (respuesta.error?.message.includes('movimientos_fijo_por_mes')) {
      throw new ErrorDatos('Ese gasto fijo ya está confirmado en este mes.')
    }
    if (respuesta.error) throw errorDe(accion, respuesta)
    if (respuesta.data.length === 0) throw new ErrorDatos('El movimiento no existe o no es tuyo.')
  }

  return {
    esEjemplo: false,

    async haySesion() {
      // Solo decide qué pantalla mostrar. Los datos los protegen las políticas RLS.
      const { data } = await db().auth.getSession()
      return data.session !== null
    },

    async iniciarSesion(correo, contrasena) {
      const { error } = await db().auth.signInWithPassword({ email: correo.trim(), password: contrasena })
      if (!error) return
      if (error.code === 'invalid_credentials') throw new ErrorDatos('El correo o la contraseña no coinciden.')
      if (error.status === 429) throw new ErrorDatos('Hubo demasiados intentos. Esperá unos minutos.')
      throw errorDe('No se pudo iniciar sesión.', { error, status: 0 })
    },

    async cerrarSesion() {
      const { error } = await db().auth.signOut({ scope: 'local' })
      if (error) throw errorDe('No se pudo cerrar la sesión.', { error, status: 0 })
    },

    async leerDatos() {
      const [movimientos, categorias, presupuestos] = await Promise.all([
        leerMovimientos(),
        db()
          .from('categorias')
          .select('id, nombre, tipo, orden, activa')
          .order('orden')
          .order('nombre')
          .overrideTypes<Categoria[], { merge: false }>(),
        // De la más nueva a la más vieja: si se recorta, no se pierde el límite vigente.
        db()
          .from('presupuestos')
          .select('categoria_id, desde_mes, limite')
          .order('desde_mes', { ascending: false })
          .overrideTypes<Presupuesto[], { merge: false }>(),
      ])
      if (categorias.error) throw errorDe('No se pudieron leer las categorías.', categorias)
      if (presupuestos.error) throw errorDe('No se pudieron leer los presupuestos.', presupuestos)
      return {
        movimientos,
        categorias: categorias.data,
        presupuestos: presupuestos.data,
      }
    },

    async editarMovimiento({ id, ...cambios }) {
      await actualizar(id, cambios, 'No se pudieron guardar los cambios.')
    },

    async anularMovimiento(id, anulado) {
      await actualizar(
        id,
        { anulado_en: anulado ? new Date().toISOString() : null },
        anulado ? 'No se pudo anular el movimiento.' : 'No se pudo recuperar el movimiento.',
      )
    },

    async guardarCategoria(categoria) {
      const respuesta = await db().from('categorias').upsert(categoria)
      if (respuesta.error?.message.includes('categorias_nombre_unico')) {
        throw new ErrorDatos('Ya existe una categoría con ese nombre.')
      }
      if (respuesta.error) throw errorDe('No se pudo guardar la categoría.', respuesta)
    },

    async guardarPresupuesto(presupuesto) {
      const respuesta = await db()
        .from('presupuestos')
        .upsert(presupuesto, { onConflict: 'user_id,categoria_id,desde_mes' })
      if (respuesta.error) throw errorDe('No se pudo guardar el límite.', respuesta)
    },

    async leerImportacion() {
      const reglas = await db()
        .from('reglas_importacion')
        .select('tipo, clave, categoria_id')
        .order('updated_at', { ascending: false })
        .overrideTypes<ReglaImportacion[], { merge: false }>()
      if (reglas.error) throw errorDe('No se pudo preparar la importación.', reglas)
      const importados: { id: string; referencia: string }[] = []
      for (;;) {
        const respuesta = await db()
          .from('movimientos')
          .select('id, referencia')
          .not('referencia', 'is', null)
          .order('id')
          .range(importados.length, importados.length + PAGINA - 1)
          .overrideTypes<{ id: string; referencia: string }[], { merge: false }>()
        if (respuesta.error) throw errorDe('No se pudo preparar la importación.', respuesta)
        if (respuesta.data.length === 0) return { importados, reglas: reglas.data }
        importados.push(...respuesta.data)
      }
    },

    async importar(movimientos, reglas) {
      if (movimientos.length > 0) {
        const respuesta = await db()
          .from('movimientos')
          .upsert(movimientos, { onConflict: 'user_id,referencia', ignoreDuplicates: true })
        if (respuesta.error) throw errorDe('No se pudo confirmar la importación.', respuesta)
      }
      if (reglas.length === 0) return
      const respuesta = await db().from('reglas_importacion').upsert(reglas, { onConflict: 'user_id,tipo,clave' })
      if (respuesta.error) throw errorDe('Los movimientos se guardaron, pero no lo elegido para la próxima vez.', respuesta)
    },
  }
}
