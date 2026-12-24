import { crearRepositorioEjemplo } from './ejemplo.ts'
import type { Repositorio } from './repositorio.ts'
import { crearRepositorioSupabase } from './supabase.ts'

let repositorio: Repositorio | undefined

/** Usa Supabase si las dos variables están configuradas; si no, los datos de ejemplo. */
export function obtenerRepositorio(): Repositorio {
  // Next.js reemplaza estas variables al compilar: tienen que aparecer con el nombre completo.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  repositorio ??= url && clave ? crearRepositorioSupabase(url, clave) : crearRepositorioEjemplo()
  return repositorio
}
