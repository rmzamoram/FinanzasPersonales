import type { DatosImportacion } from '../importar/revision.ts'
import type {
  Categoria,
  Datos,
  DatosMovimiento,
  MovimientoImportado,
  Presupuesto,
  ReglaImportacion,
} from '../tipos.ts'

/** Lo único que las pantallas conocen de la base. Hay dos versiones: Supabase y ejemplo. */
export interface Repositorio {
  readonly esEjemplo: boolean
  haySesion(): Promise<boolean>
  iniciarSesion(correo: string, clave: string): Promise<void>
  cerrarSesion(): Promise<void>
  leerDatos(): Promise<Datos>
  editarMovimiento(movimiento: DatosMovimiento): Promise<void>
  /** true anula; false recupera. No existe el borrado. */
  anularMovimiento(id: string, anulado: boolean): Promise<void>
  /** Crea la fila o la reemplaza si el id ya existe. */
  guardarCategoria(categoria: Categoria): Promise<void>
  guardarPresupuesto(presupuesto: Presupuesto): Promise<void>
  leerImportacion(): Promise<DatosImportacion>
  /** Guarda todos los movimientos o ninguno. Omite los que ya estaban, así que se puede reintentar. */
  importar(movimientos: MovimientoImportado[], reglas: ReglaImportacion[]): Promise<void>
}

/** Error cuyo mensaje se le puede mostrar a la persona tal cual. */
export class ErrorDatos extends Error {}

export const mensajeDe = (error: unknown): string =>
  error instanceof ErrorDatos ? error.message : 'Algo falló. Revisá tu conexión e intentá de nuevo.'
